import React, { useState, useEffect, useRef } from 'react'
import {
  Plus,
  Search,
  Folder,
  FolderOpen,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  Ellipsis,
  Download,
  Upload,
  Trash2,
  Pencil,
  Copy,
  ArrowRightLeft,
  FilePlus2,
  FileText,
  Layers,
  SquareTerminal,
  PanelLeftClose,
  Users,
  GitCompare,
} from 'lucide-react'
import { methods, draft } from '../../shared/request'
import { api, useForge, useStored, Icon, Method, download } from './common'
import { readCollection, exportPostman } from './transfer'
import { trail } from './tree'

export function Sidebar({ width }) {
  const {
    panel,
    setCollapsed,
    ws,
    popup,
    canEdit,
    tree,
    ask,
    fail,
    notify,
    importCurl,
    setEnvForm,
    setModal,
  } = useForge()
  const file = useRef()
  const { filter: query, setFilter: setQuery } = useForge()
  const collections = panel === 'Collections'
  async function add(kind, parent) {
    const values = await ask({
      title: 'New ' + kind,
      fields: [{ label: 'Name', name: 'name' }],
      submit: 'Create',
    })
    if (values) await tree({ action: 'add', kind, parent, ...values })
  }
  async function upload(e) {
    const input = e.target
    try {
      const f = input.files[0]
      if (!f) return
      const entries = await readCollection(f)
      if (await tree({ action: 'import', entries })) notify('Imported ' + entries.length + ' items')
    } catch (err) {
      fail(err)
    } finally {
      input.value = ''
    }
  }
  return (
    <aside className="sidebar flex flex-col" style={{ width }}>
      <div className="side-title flex items-center">
        <h2>{panel}</h2>
        <span className="ml-auto" />
        {collections && (
          <>
            <input type="file" hidden accept=".json" ref={file} onChange={upload} />
            <Icon
              icon={Upload}
              label="Import"
              onClick={(e) =>
                popup(e, [
                  canEdit && ['Postman collection v2.1', () => file.current.click(), Upload],
                  ['Import cURL', importCurl, SquareTerminal],
                ])
              }
            />
            {canEdit && (
              <Icon icon={Plus} size={18} label="New collection" onClick={() => add('collection')} />
            )}
          </>
        )}
        {panel === 'Environments' && canEdit && (
          <Icon icon={Plus} label="New environment" onClick={() => setEnvForm({})} />
        )}
        <Icon icon={PanelLeftClose} label="Collapse sidebar" onClick={() => setCollapsed(true)} />
      </div>
      <label className="filter flex items-center">
        <Search size={14} />
        <input
          id="filter-tree"
          aria-label={'Search ' + panel}
          placeholder={collections ? 'Search collections…' : 'Search…'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="flex-1 min-h-0 overflow-auto side-scroll">
        {collections || panel === 'Documentation' ? (
          <Tree {...{ query, add }} />
        ) : panel === 'Environments' ? (
          <Envs query={query} />
        ) : panel === 'Team members' ? (
          <>
            <button className="side-item" onClick={() => setModal('members')}>
              <Users size={16} />
              Manage members
            </button>
            {ws.members
              .filter((m) => m.name.toLowerCase().includes(query.toLowerCase()))
              .map((m) => (
                <div className="side-item" key={m.id}>
                  {m.name}
                  <small className="ml-auto">{m.role}</small>
                </div>
              ))}
          </>
        ) : (
          <Records key={panel} query={query} />
        )}
      </div>
      {collections && canEdit && (
        <button className="side-add flex items-center gap-2" onClick={() => add('collection')}>
          <Plus size={15} />
          New collection
        </button>
      )}
    </aside>
  )
}
function Tree({ query, add }) {
  const {
    ws,
    tab,
    panel,
    doc,
    setDoc,
    docDirty,
    setDocDirty,
    discard,
    tree,
    canEdit,
    popup,
    ask,
    openTab,
    online,
    setCollapsed,
  } = useForge()
  const docs = panel === 'Documentation'
  const [expanded, setExpanded] = useStored(
    'expanded:' + ws.id,
    ws.nodes.filter((n) => ['JSONPlaceholder', 'Users'].includes(n.name)).map((n) => n.id),
  )
  const toggle = (id) => setExpanded((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  const matches = new Set()
  for (const n of ws.nodes) {
    const parts = trail(ws, n)
    if (parts.some((x) => (x.name + ' ' + (x.config?.url || '')).toLowerCase().includes(query.toLowerCase())))
      parts.forEach((x) => matches.add(x.id))
  }
  async function request(parent) {
    const data = await ask({
      title: 'New request',
      fields: [
        { name: 'name', label: 'Request name' },
        { name: 'method', label: 'Method', options: methods },
      ],
      submit: 'Create',
    })
    if (!data) return
    const result = await tree({
      action: 'add',
      kind: 'request',
      parent,
      name: data.name,
      config: draft(data),
    })
    if (result) {
      if (!expanded.includes(parent)) toggle(parent)
      openTab(result.workspace.nodes.find((n) => n.id === result.target))
    }
  }
  async function action(n, action) {
    let data = {}
    if (action === 'remove')
      data = await ask({
        title: 'Delete ' + n.name + '?',
        text: 'This removes the item and all its contents from the workspace.',
        submit: 'Delete',
        danger: true,
      })
    if (action === 'rename')
      data = await ask({
        title: 'Rename ' + n.kind,
        fields: [{ name: 'name', label: 'Name', defaultValue: n.name }],
      })
    if (action === 'move')
      data = await ask({
        title: 'Move ' + n.name,
        fields: [
          {
            name: 'parent',
            label: 'Destination',
            options: ws.nodes
              .filter((x) => !x.config && !trail(ws, x).includes(n))
              .map((x) => ({
                id: x.id,
                name: trail(ws, x)
                  .map((p) => p.name)
                  .join(' / '),
              })),
          },
        ],
      })
    if (data) await tree({ action, id: n.id, ...data })
  }
  function context(e, n) {
    const items = [
      !n.config && canEdit && ['Add request', () => request(n.id), FilePlus2],
      !n.config && canEdit && ['Add folder', () => add('folder', n.id), FolderPlus],
      canEdit && ['Rename', () => action(n, 'rename'), Pencil],
      canEdit && ['Duplicate', () => action(n, 'duplicate'), Copy],
      canEdit && n.parent && ['Move to…', () => action(n, 'move'), ArrowRightLeft],
      n.kind === 'collection' && [
        'Export JSON',
        () => download(n.name + '.json', JSON.stringify(exportPostman(ws, n), null, 2), 'application/json'),
        Download,
      ],
      n.config && ['Documentation', () => openDoc(n), FileText],
      canEdit && ['Delete', () => action(n, 'remove'), Trash2],
    ]
    if (items.some(Boolean)) popup(e, items)
  }
  const openDoc = (n) =>
    discard(() => {
      setDoc(n.id)
      setDocDirty(false)
      if (innerWidth < 800) setCollapsed(true)
    }, docDirty)
  function render(parent, level) {
    return ws.nodes
      .filter((n) => n.parent === parent && matches.has(n.id))
      .map((n) => {
        const open = query || expanded.includes(n.id)
        const active = n.id === (doc || tab.id)
        const FolderIcon = open ? FolderOpen : Folder
        return (
          <React.Fragment key={n.id}>
            <div
              className={'tree-row flex items-center ' + (active ? 'selected ' : '') + n.kind}
              style={{ paddingLeft: 8 + level * 15 + 'px' }}
              onContextMenu={(e) => context(e, n)}
              draggable={canEdit && !!n.parent}
              onDragStart={(e) => e.dataTransfer.setData('application/x-forge', n.id)}
              onDragOver={(e) => {
                if (!n.config) e.preventDefault()
              }}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('application/x-forge')
                if (id && !n.config) tree({ id, parent: n.id, action: 'move' })
              }}
            >
              <button
                className="flex gap-2 items-center h-full flex-1 min-w-0"
                onClick={() => (n.config ? (docs ? openDoc(n) : openTab(n)) : toggle(n.id))}
              >
                {n.config ? (
                  <Method value={n.config.method} />
                ) : (
                  <>
                    {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    <FolderIcon size={16} />
                  </>
                )}
                <span className="truncate">{n.name}</span>
                {online.some((o) => o.editing === n.id) && <Pencil size={11} />}
              </button>
              <Icon
                icon={Ellipsis}
                label={'Actions for ' + n.name}
                size={15}
                onClick={(e) => context(e, n)}
              />
            </div>
            {open && !n.config && <div className="branch">{render(n.id, level + 1)}</div>}
          </React.Fragment>
        )
      })
  }
  return matches.size ? (
    render(null, 0)
  ) : (
    <p className="empty-small">{query ? 'No matching items' : 'Create a collection to organize requests.'}</p>
  )
}
function Envs({ query }) {
  const { ws, env, setEnvForm, setEnvironment } = useForge()
  return ws.environments.length ? (
    ws.environments
      .filter((e) => e.name.toLowerCase().includes(query.toLowerCase()))
      .map((e) => (
        <div key={e.id} className="side-item">
          <button className="flex gap-2 items-center min-w-0" onClick={() => setEnvForm(e)}>
            <Layers size={15} />
            <span className="truncate">{e.name}</span>
          </button>
          <button className="ml-auto muted" onClick={() => setEnvironment(e.id)}>
            {env?.id === e.id ? 'Active' : 'Select'}
          </button>
        </div>
      ))
  ) : (
    <p className="empty-small">Add an environment to reuse variables.</p>
  )
}
function Records({ query }) {
  const { path, panel, refresh, setRefresh, openTab, ask, fail, popup, notify } = useForge()
  const [records, setRecords] = useState([])
  const [method, setMethod] = useState('All')
  const [status, setStatus] = useState('')
  const [date, setDate] = useState('')
  const [pending, setPending] = useState(true)
  const [loadError, setLoadError] = useState('')
  const saved = panel === 'Saved responses'
  const url = path + (saved ? '/saved' : '/history')
  useEffect(() => {
    const task = new AbortController()
    setPending(true)
    setLoadError('')
    const timer = setTimeout(
      () => {
        const params = saved ? {} : { method: method === 'All' ? undefined : method, status, q: query }
        if (date && !saved) {
          const start = new Date(date + 'T00:00:00')
          params.from = start.toISOString()
          start.setDate(start.getDate() + 1)
          params.until = start.toISOString()
        }
        api
          .get(url, { params, signal: task.signal })
          .then(({ data }) => setRecords(data))
          .catch((err) => {
            if (!task.signal.aborted) setLoadError(err.response?.data?.error || 'Unable to load records.')
          })
          .finally(() => {
            if (!task.signal.aborted) setPending(false)
          })
      },
      query ? 180 : 0,
    )
    return () => {
      clearTimeout(timer)
      task.abort()
    }
  }, [url, refresh, method, status, date, query, saved])
  async function modify(r, rename = false) {
    const result = await ask(
      rename
        ? { title: 'Rename response', fields: [{ name: 'name', label: 'Name', defaultValue: r.name }] }
        : {
            title: r ? 'Delete record?' : 'Clear request history?',
            text: r
              ? 'This permanently removes the selected record.'
              : 'This removes all your history in this workspace, including entries hidden by the current filters.',
            submit: r ? 'Delete' : 'Clear history',
            danger: true,
          },
    )
    if (!result) return
    try {
      if (rename) await api.patch(url + '/' + r._id, result)
      else await api.delete(url + (r ? '/' + r._id : ''))
      setRefresh((i) => i + 1)
    } catch (err) {
      fail(err)
    }
  }
  async function open(r, compare = false) {
    if (!saved) return openTab(null, r.request)
    try {
      const { data } = await api.get(url + '/' + r._id)
      if (compare) {
        const options = records.filter((x) => x !== r).map((x) => ({ id: x._id, name: x.name }))
        if (!options.length) return notify('Save another response to compare.')
        const answer = await ask({
          title: 'Compare with ' + r.name,
          fields: [{ label: 'Saved response', name: 'other', options }],
        })
        if (!answer) return
        const other = (await api.get(url + '/' + answer.other)).data.response
        data.response.compare = other
      }
      openTab(null, data.request, data.response)
    } catch (err) {
      fail(err)
    }
  }
  const filtered = !saved
    ? records
    : records.filter(
        (r) =>
          (method === 'All' || r.method === method) &&
          String(r.status).startsWith(status) &&
          [r.name, r.url].join(' ').toLowerCase().includes(query.toLowerCase()),
      )
  return (
    <>
      <div className="flex items-center gap-2 p-2">
        <select aria-label="Method filter" value={method} onChange={(e) => setMethod(e.target.value)}>
          {['All', ...methods].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input
          className="min-w-0 w-full"
          placeholder="Status"
          aria-label="Status filter"
          value={status}
          inputMode="numeric"
          maxLength={3}
          onChange={(e) => setStatus(e.target.value.replace(/\D/g, ''))}
        />
        {!saved && <Icon icon={Trash2} label="Clear history" onClick={() => modify()} />}
      </div>
      {!saved && (
        <div className="px-2 pb-2 flex items-center gap-2">
          <input
            type="date"
            aria-label="Execution date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full"
          />
          {date && <button onClick={() => setDate('')}>Reset</button>}
        </div>
      )}
      {pending ? (
        <p className="empty-small">Loading…</p>
      ) : loadError ? (
        <button className="empty-small" onClick={() => setRefresh((i) => i + 1)}>
          {loadError} Retry
        </button>
      ) : (
        filtered.map((r) => (
          <div className="record flex items-center" key={r._id}>
            <button className="flex-1 min-w-0 text-left" onClick={() => open(r)}>
              <div className="flex gap-2 items-center">
                <Method value={r.method} />
                <span className="truncate">{r.name || r.url}</span>
              </div>
              <small>
                {r.status} · {saved ? '' : r.duration + ' ms · '}
                {new Date(r.createdAt).toLocaleString()}
              </small>
            </button>
            <Icon
              icon={Ellipsis}
              label="Record actions"
              onClick={(e) =>
                popup(e, [
                  saved && ['Compare', () => open(r, true), GitCompare],
                  saved && ['Rename', () => modify(r, true), Pencil],
                  ['Delete', () => modify(r), Trash2],
                ])
              }
            />
          </div>
        ))
      )}
      {!pending && !loadError && !filtered.length && (
        <p className="empty-small">{saved ? 'No saved responses.' : 'No requests found.'}</p>
      )}
    </>
  )
}
