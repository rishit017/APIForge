import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { useNavigate } from 'react-router-dom'
import {
  Boxes,
  History,
  Layers,
  Bookmark,
  BookOpen,
  Users,
  Settings,
  Sun,
  Moon,
  ChevronDown,
  Search,
  Plus,
  LogOut,
  User,
  PanelLeft,
  X,
  Keyboard,
  FolderOpen,
  Cloud,
  Braces,
  SquareTerminal,
} from 'lucide-react'
import { draft, missingVars } from '../../shared/request'
import {
  api,
  Forge,
  Icon,
  Loading,
  Menu,
  Modal,
  Prompt,
  Toast,
  Brand,
  Resize,
  initials,
  keyHint,
  message,
  useForge,
  useStored,
  Method,
} from './common'
import { Sidebar } from './Sidebar'
import { Builder } from './Builder'
import { Assistant, Documentation, Environment, Members, Preferences } from './Panels'
import { parseCurl } from './transfer'
import { trail } from './tree'

const activity = [
  ['Collections', Boxes],
  ['History', History],
  ['Environments', Layers],
  ['Saved responses', Bookmark],
  ['Documentation', BookOpen],
  ['Team members', Users],
]
const tabFor = (node, request = draft(), response = null) => ({
  key: crypto.randomUUID(),
  id: node?.id,
  revision: node?.revision,
  request: node?.config || request,
  dirty: !node && !!request.url,
  response,
  section: 'Params',
  view: 'Body',
})
const field = (label, defaultValue = '') => ({ name: 'name', label, defaultValue })
export function Workspace({ user, setUser, theme, setTheme }) {
  const [list, setList] = useState([])
  const [current, setCurrent] = useStored('workspace:' + user.id, null)
  const [ws, setWs] = useState(null)
  const [ready, setReady] = useState(false)
  const [issue, setIssue] = useState('')
  const [notice, setNotice] = useState()
  const [prompt, setPrompt] = useState()
  const [menu, setMenu] = useState()
  const [modal, setModal] = useState('')
  const toastTimer = useRef()
  const notify = (text, error = false) => {
    setNotice({ text, error })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setNotice(null), 3400)
  }
  const fail = (err) => notify(message(err), true)
  const ask = (spec) => new Promise((resolve) => setPrompt({ ...spec, resolve }))
  const popup = (e, items) => {
    e.preventDefault()
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    setMenu({
      x: e.type === 'contextmenu' ? e.clientX : rect.left,
      y: e.type === 'contextmenu' ? e.clientY : rect.bottom + 5,
      items,
    })
  }
  async function loadList(preferred = current) {
    try {
      const { data } = await api.get('/workspaces')
      setList(data)
      const id = data.find((w) => w.id === preferred)?.id || data[0]?.id
      if (id !== current || !id) setWs(null)
      setCurrent(id || null)
      setReady(true)
    } catch (err) {
      setIssue(message(err))
    }
  }
  useEffect(() => {
    loadList()
  }, [])
  useEffect(() => {
    if (!ready || !current) return
    let active = true
    api
      .get('/workspaces/' + current)
      .then((r) => {
        if (active) setWs(r.data)
      })
      .catch((err) => {
        if (active) setIssue(message(err))
      })
    return () => {
      active = false
    }
  }, [ready, current])
  async function create() {
    const data = await ask({
      title: 'New workspace',
      fields: [field('Workspace name'), { label: 'Type', name: 'type', options: ['Personal', 'Team'] }],
      submit: 'Create',
    })
    if (!data) return
    try {
      const res = await api.post('/workspaces', { ...data, team: data.type === 'Team' })
      await loadList(res.data.id)
    } catch (err) {
      fail(err)
    }
  }
  const logout = async () => {
    try {
      await api.post('/auth/logout')
      localStorage.signedOut = '1'
      setUser(null)
    } catch (err) {
      fail(err)
    }
  }
  const common = {
    user,
    setUser,
    theme,
    setTheme,
    ws,
    setWs,
    list,
    loadList,
    create,
    ask,
    notify,
    fail,
    popup,
    modal,
    setModal,
    logout,
  }
  return (
    <>
      {issue ? (
        <main className="login">
          <div>
            <p>{issue}</p>
            <button className="btn" onClick={() => location.reload()}>
              Retry
            </button>
          </div>
        </main>
      ) : ready && !current ? (
        <main className="login">
          <div>
            <Brand />
            <h2>No workspaces yet</h2>
            <button className="btn primary" onClick={create}>
              Create workspace
            </button>
            <button className="btn" onClick={logout}>
              Sign out
            </button>
          </div>
        </main>
      ) : !ws || ws.id !== current ? (
        <Loading />
      ) : (
        <Desktop key={ws.id} {...common} />
      )}
      {menu && <Menu menu={menu} close={() => setMenu(null)} />}
      {prompt && (
        <Prompt
          spec={prompt}
          close={(answer) => {
            prompt.resolve(answer)
            setPrompt(null)
          }}
        />
      )}
      <Toast notice={notice} />
    </>
  )
}
function Desktop(props) {
  const { user, ws, setWs, loadList, fail, notify, ask, modal, setModal } = props
  const path = '/workspaces/' + ws.id
  const canEdit = ws.role !== 'Viewer'
  const [panel, setPanel] = useState('Collections')
  const [filter, setFilter] = useState('')
  const [desktopCollapsed, setDesktopCollapsed] = useStored('collapsed:desktop', false)
  const [mobileCollapsed, setMobileCollapsed] = useState(true)
  const [narrow, setNarrow] = useState(innerWidth < 800)
  useEffect(() => {
    const resized = () => setNarrow(innerWidth < 800)
    window.addEventListener('resize', resized)
    return () => window.removeEventListener('resize', resized)
  }, [])
  const collapsed = narrow ? mobileCollapsed : desktopCollapsed
  const setCollapsed = narrow ? setMobileCollapsed : setDesktopCollapsed
  const [width, setWidth] = useStored('treeWidth', 272)
  const [ai, setAi] = useState(false)
  const [doc, setDoc] = useState(null)
  const [docDirty, setDocDirty] = useState(false)
  const [docDraft, setDocDraft] = useState(null)
  const [environment, setEnvironment] = useStored('env:' + ws.id, ws.environments[0]?.id || '')
  const [envForm, setEnvForm] = useState(null)
  const [tabs, setTabs] = useState(() => {
    const requests = ws.nodes.filter((n) => n.kind === 'request')
    const saved = JSON.parse(localStorage.getItem('open:' + ws.id) || 'null')
    const nodes = saved
      ? saved.map((id) => requests.find((n) => n.id === id)).filter(Boolean)
      : requests.length && requests[0].name === 'List users'
        ? [requests[0], requests[2], requests.find((n) => n.name === 'Public repositories')].filter(Boolean)
        : requests.slice(0, 1)
    return nodes.length ? nodes.map((n) => tabFor(n)) : [tabFor()]
  })
  const [active, setActive] = useState(tabs[0].key)
  const [online, setOnline] = useState([])
  const [connected, setConnected] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const socket = useRef()
  const navigate = useNavigate()
  const tab = tabs.find((t) => t.key === active) || tabs[0]
  const request = tab.request
  const env = ws.environments.find((e) => e.id === environment)
  const missing = missingVars(request, env)
  const update = (data, key = tab.key) =>
    setTabs((ts) => ts.map((t) => (t.key === key ? { ...t, ...data } : t)))
  const edit = (data) => update({ request: { ...request, ...data }, dirty: true })
  const dirty = tabs.some((t) => t.dirty) || docDirty
  function apply(next) {
    setWs((current) => (current?.id === next.id && next.revision >= current.revision ? next : current))
  }
  async function reload() {
    try {
      apply((await api.get(path)).data)
    } catch (err) {
      if (err.response?.status === 404) loadList(null)
      else fail(err)
    }
  }
  useEffect(() => {
    setTabs((ts) =>
      ts.map((t) => {
        if (!t.id) return t
        const n = ws.nodes.find((n) => n.id === t.id)
        if (!n) return { ...t, id: null, dirty: true }
        if (!t.dirty && t.revision !== n.revision) return { ...t, request: n.config, revision: n.revision }
        return t
      }),
    )
  }, [ws])
  useEffect(() => {
    localStorage.setItem('open:' + ws.id, JSON.stringify(tabs.filter((t) => t.id).map((t) => t.id)))
  }, [tabs, ws.id])
  useEffect(() => {
    const s = (socket.current = io({ transports: ['websocket'] }))
    s.on('connect', () => {
      setConnected(true)
      s.emit('join', ws.id)
      reload()
    })
    s.on('disconnect', () => {
      setConnected(false)
      setOnline([])
    })
    s.on('presence', setOnline)
    s.on('revoked', (id) => loadList(id === ws.id ? null : ws.id))
    s.on('invited', () => {
      loadList(ws.id)
      notify('You have been added to a team workspace.')
    })
    s.on('changed', (event) => {
      if (event.workspace !== ws.id) return
      if (event.user !== user.id)
        notify(
          event.name +
            ' updated ' +
            {
              tree: 'the collection',
              member: 'members',
              environment: 'an environment',
              workspace: 'the workspace',
            }[event.action],
        )
      reload()
    })
    return () => s.disconnect()
  }, [ws.id])
  useEffect(() => {
    socket.current?.emit('editing', tab.dirty && tab.id ? tab.id : null)
  }, [tab.id, tab.dirty])
  useEffect(() => {
    const warn = (e) => {
      if (dirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const shortcut = (e) => {
      if (e.key === 'Escape') {
        setModal('')
        return
      }
      if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]')) return
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setModal('search')
      }
      if (e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (doc) document.getElementById('save-doc')?.click()
        else save()
      }
      if (e.key === 'Enter' && !doc) {
        e.preventDefault()
        send()
      }
    }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('keydown', shortcut, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('keydown', shortcut, true)
    }
  })
  async function discard(action, hasChanges = dirty) {
    if (
      !hasChanges ||
      (await ask({
        title: 'Discard unsaved changes?',
        text: 'Edits that have not been saved will be lost.',
        submit: 'Discard',
        danger: true,
      }))
    )
      action()
  }
  async function change(resource, data) {
    try {
      const { data: result } = await api.post(path + '/change', { resource, base: ws.revision, ...data })
      apply(result.workspace)
      return result
    } catch (err) {
      fail(err)
      if (err.response?.status === 409) reload()
      if (resource === 'environment' || resource === 'member') throw err
    }
  }
  const tree = (data) => change('tree', data)
  function openTab(node, req, response) {
    if (docDirty)
      return discard(() => {
        setDocDirty(false)
        setDoc(null)
        activate(node, req, response)
      }, true)
    setDoc(null)
    activate(node, req, response)
  }
  function activate(node, req, response) {
    const existing = node && tabs.find((t) => t.id === node.id)
    if (existing) setActive(existing.key)
    else {
      const next = tabFor(node, req, response)
      setTabs((ts) => [...ts, next])
      setActive(next.key)
    }
    if (innerWidth < 800) setCollapsed(true)
  }
  const choose = (t) =>
    discard(() => {
      setDocDirty(false)
      setDoc(null)
      setActive(t.key)
    }, docDirty)
  const close = (t) =>
    discard(() => {
      t.controller?.abort()
      const remaining = tabs.filter((x) => t.key !== x.key)
      if (!remaining.length) remaining.push(tabFor())
      setTabs(remaining)
      if (t.key === tab.key) setActive(remaining.at(-1).key)
    }, t.dirty)
  async function save(asCopy = false) {
    if (!canEdit) return notify('Viewer access is read-only.', true)
    let result
    if (tab.id && !asCopy) {
      result = await tree({ action: 'save', id: tab.id, revision: tab.revision, config: request })
    } else {
      const containers = ws.nodes
        .filter((n) => n.kind !== 'request')
        .map((n) => ({
          id: n.id,
          name: trail(ws, n)
            .map((x) => x.name)
            .join(' / '),
        }))
      const values = await ask({
        title: 'Save request',
        fields: [
          field('Request name', request.name + (asCopy ? ' copy' : '')),
          containers.length
            ? { name: 'parent', label: 'Save to', options: containers, defaultValue: tab.parent }
            : { name: 'collection', label: 'New collection', defaultValue: 'My collection' },
        ],
      })
      if (!values) return
      if (!containers.length) {
        result = await tree({
          action: 'import',
          entries: [
            { kind: 'collection', id: 'c', name: values.collection },
            { kind: 'request', id: 'r', parent: 'c', name: values.name, config: request },
          ],
        })
        if (result) result.target = result.workspace.nodes.find((n) => n.parent === result.target)?.id
      } else
        result = await tree({
          action: 'add',
          kind: 'request',
          parent: values.parent,
          name: values.name,
          config: request,
        })
    }
    if (result) {
      const n = result.workspace.nodes.find((n) => n.id === result.target)
      setTabs((current) => current.map((t) => {
        if (t.key !== tab.key) return t
        const changed = t.request !== request && t.dirty
        return { ...t, id: n.id, request: changed ? t.request : n.config, revision: n.revision, dirty: changed }
      }))
      notify('Request saved')
    }
  }
  async function send() {
    if (tab.controller) return tab.controller.abort()
    if (missing.length) return notify('Resolve ' + missing.join(', ') + ' before sending.', true)
    if (!request.url.trim()) return notify('Enter a request URL.', true)
    const controller = new AbortController()
    update({ controller, error: '', response: null, view: 'Body' })
    try {
      const { data } = await api.post(
        path + '/execute',
        { request, environment: env?.id },
        { signal: controller.signal },
      )
      update({ controller: null, response: data, sent: request })
      setRefresh((n) => n + 1)
    } catch (err) {
      update({ controller: null, error: controller.signal.aborted ? 'Request canceled.' : message(err) })
    }
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      notify('Copied to clipboard')
    } catch {
      notify('Clipboard unavailable.', true)
    }
  }
  async function importCurl() {
    const result = await ask({
      title: 'Import cURL',
      text: 'Paste a cURL command. Shell expressions are not supported.',
      fields: [{ label: 'Command', name: 'command', multi: true }],
      submit: 'Import',
    })
    if (result)
      try {
        openTab(null, parseCurl(result.command))
      } catch (err) {
        fail(err)
      }
  }
  function activityPanel(name) {
    setFilter('')
    setCollapsed(panel === name && !collapsed)
    setPanel(name)
    if (name === 'Team members') setModal('members')
    if (name === 'Documentation' && !doc) setDoc(tab.id || ws.nodes.find((n) => n.kind === 'request')?.id)
    if (name !== 'Documentation' && !docDirty) setDoc(null)
  }
  const ctx = {
    ...props,
    path,
    canEdit,
    change,
    tree,
    panel,
    setPanel,
    collapsed,
    setCollapsed,
    ai,
    setAi,
    doc,
    setDoc,
    docDirty,
    setDocDirty,
    env,
    envForm,
    setEnvForm,
    setEnvironment,
    tabs,
    tab,
    request,
    missing,
    online,
    connected,
    refresh,
    setRefresh,
    update,
    edit,
    openTab,
    close,
    choose,
    save,
    send,
    discard,
    copy,
    importCurl,
    navigate,
    activityPanel,
    reload,
  }
  return (
    <Forge.Provider value={{ ...ctx, docDraft, setDocDraft, filter, setFilter }}>
      <div className="app">
        <Header />
        <main className="desktop flex flex-1 min-h-0">
          <nav className="rail flex flex-col items-center">
            {activity.map(([name, Glyph]) => (
              <Icon
                key={name}
                label={name}
                icon={Glyph}
                size={20}
                className={panel === name && !collapsed ? 'active' : ''}
                onClick={() => activityPanel(name)}
              />
            ))}
            <div className="mt-auto" />
            <Icon icon={Keyboard} size={19} label="Keyboard shortcuts" onClick={() => setModal('keys')} />
            <Icon icon={Settings} size={20} label="Settings" onClick={() => setModal('settings')} />
          </nav>
          {!collapsed && (
            <>
              <Sidebar width={width} />
              <Resize
                axis="x"
                label="Sidebar width"
                onChange={(d) => setWidth((w) => Math.min(460, Math.max(208, w + d)))}
              />
            </>
          )}
          <div className="canvas flex flex-col flex-1 min-w-0">
            <Tabs />
            {doc ? <Documentation key={doc} /> : <Builder key={tab.key} />}
          </div>
          {ai && <Assistant key={doc || tab.key} />}
        </main>
        <footer className="flex items-center gap-3">
          <Icon icon={PanelLeft} label="Toggle sidebar" size={14} onClick={() => setCollapsed(!collapsed)} />
          <span className="flex items-center gap-2">
            <i className={'dot ' + (connected ? 'online' : '')} />
            {connected ? 'Connected' : 'Reconnecting'}
          </span>
          <span className="foot-extra divider" />
          <span className="foot-extra">{ws.team ? 'Team' : 'Personal'} workspace</span>
          <span className="ml-auto flex items-center gap-2">
            <Cloud size={14} />
            {dirty ? 'Unsaved changes' : 'All changes saved'}
          </span>
          <span className="divider" />
          <button onClick={() => setModal('keys')} className="flex gap-2 items-center">
            <Keyboard size={14} />
            Shortcuts
          </button>
        </footer>
      </div>
      {modal === 'search' && <Palette />}
      {modal === 'settings' && <Preferences />}
      {modal === 'members' && <Members />}
      {envForm && <Environment key={envForm.id || 'new'} />}
      {modal === 'keys' && (
        <Modal title="Keyboard shortcuts" close={() => setModal('')}>
          {[
            ['Global search', 'K'],
            ['Send or cancel request', 'Enter'],
            ['Save request or documentation', 'S'],
          ].map(([name, key]) => (
            <p className="flex justify-between my-3" key={key}>
              {name}
              <kbd>
                {keyHint} + {key}
              </kbd>
            </p>
          ))}
        </Modal>
      )}
    </Forge.Provider>
  )
}

function Header() {
  const {
    ws,
    list,
    loadList,
    user,
    theme,
    setTheme,
    popup,
    create,
    setModal,
    env,
    setEnvironment,
    setEnvForm,
    online,
    navigate,
    logout,
    discard,
    canEdit,
  } = useForge()
  return (
    <header className="topbar flex items-center">
      <Brand />
      <span className="divider" />
      <button
        className="flex items-center gap-2 workspace-name"
        onClick={(e) =>
          popup(e, [
            ...list.map((w) => [
              w.id === ws.id ? ws.name : w.name,
              () => discard(() => loadList(w.id)),
              w.team ? Users : FolderOpen,
              w.id === ws.id,
            ]),
            ['New workspace', () => discard(create), Plus],
            ['Workspace settings', () => setModal('settings'), Settings],
          ])
        }
      >
        <Boxes size={16} />
        <span className="truncate">{ws.name}</span>
        <ChevronDown size={13} />
      </button>
      <button className="searchbar flex items-center gap-2" onClick={() => setModal('search')}>
        <Search size={15} />
        <span>Search workspace</span>
        <kbd className="ml-auto">{keyHint} K</kbd>
      </button>
      <div className="ml-auto flex items-center gap-2 right-tools">
        <button
          className="env-select flex items-center gap-2"
          onClick={(e) =>
            popup(e, [
              ['No environment', () => setEnvironment(''), Layers, !env],
              ...ws.environments.map((x) => [x.name, () => setEnvironment(x.id), Layers, x.id === env?.id]),
              canEdit && ['New environment', () => setEnvForm({}), Plus],
            ])
          }
        >
          <i className={'dot ' + (env ? 'online' : '')} />
          <span className="truncate">{env?.name || 'No environment'}</span>
          <ChevronDown size={13} />
        </button>
        <span className="divider" />
        <button
          title="Online members"
          aria-label="Online members"
          className="people flex gap-1 items-center"
          onClick={() => setModal('members')}
        >
          <Users size={17} />
          {online.length}
        </button>
        <Icon
          icon={theme === 'dark' ? Sun : Moon}
          label="Toggle theme"
          size={18}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        />
        <Icon icon={Settings} label="Workspace settings" size={17} onClick={() => setModal('settings')} />
        <button
          className="avatar"
          title={user.name}
          onClick={(e) =>
            popup(e, [
              [user.name, () => setModal('settings'), User],
              user.guest && ['Create account', () => discard(() => navigate('/register')), Plus],
              user.guest && ['Sign in', () => discard(() => navigate('/login')), User],
              ['Sign out', () => discard(logout), LogOut],
            ])
          }
        >
          {initials(user.name)}
        </button>
      </div>
    </header>
  )
}
function Tabs() {
  const { tabs, tab, choose, close, openTab, popup, doc, importCurl } = useForge()
  const ref = useRef()
  useEffect(() => {
    ref.current?.querySelector('.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [tab.key])
  return (
    <div className="tabstrip flex items-center">
      <div ref={ref} className="flex overflow-x-auto min-w-0 h-full">
        {tabs.map((t) => (
          <div
            key={t.key}
            className={'req-tab flex items-center gap-2 ' + (!doc && t === tab ? 'selected' : '')}
            onContextMenu={(e) =>
              popup(e, [
                ['Duplicate tab', () => openTab(null, { ...t.request, name: t.request.name + ' copy' })],
                ['Close tab', () => close(t)],
              ])
            }
          >
            <button
              onClick={() => choose(t)}
              title={t.request.name + ' · Right-click for options'}
              className="flex gap-2 items-center min-w-0 h-full"
            >
              <Method value={t.request.method} />
              <span className="truncate">{t.request.name}</span>
              {t.dirty && <i className="dot orange" />}
            </button>
            <Icon icon={X} label={'Close ' + t.request.name} size={13} onClick={() => close(t)} />
          </div>
        ))}
      </div>
      <Icon icon={Plus} label="New request tab" size={18} onClick={() => openTab()} />
      <Icon
        icon={ChevronDown}
        label="Tab actions"
        className="ml-auto mr-2"
        onClick={(e) =>
          popup(e, [
            ['New request', () => openTab(), Plus],
            ['Duplicate tab', () => openTab(null, { ...tab.request, name: tab.request.name + ' copy' })],
            ['Import cURL', importCurl, SquareTerminal],
            ...tabs.map((t) => [t.request.name, () => choose(t), Braces, t === tab]),
          ])
        }
      />
    </div>
  )
}
function Palette() {
  const { ws, setModal, openTab, setPanel, setCollapsed, importCurl, setFilter } = useForge()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const items = [
    { name: 'New request', run: () => openTab() },
    { name: 'Import cURL', run: importCurl },
    ...ws.nodes,
  ].filter((n) => (n.name + ' ' + (n.config?.url || '')).toLowerCase().includes(query.toLowerCase()))
  function select(n) {
    if (!n) return
    setModal('')
    if (n.run) n.run()
    else if (n.config) openTab(n)
    else {
      setPanel('Collections')
      setCollapsed(false)
      setFilter(n.name)
    }
  }
  return (
    <Modal title="Search workspace" close={() => setModal('')}>
      <input
        autoFocus
        className="w-full"
        aria-label="Search workspace"
        placeholder="Find requests, folders or commands…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setIndex(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') select(items[index])
          else if (e.key.startsWith('Arrow')) {
            e.preventDefault()
            const i = Math.max(0, Math.min(items.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)))
            setIndex(i)
            document.getElementById('result' + i)?.scrollIntoView({ block: 'nearest' })
          }
        }}
      />
      <div className="palette">
        {items.map((n, i) => (
          <button
            id={'result' + i}
            key={n.id || n.name}
            className={i === index ? 'selected' : ''}
            onClick={() => select(n)}
          >
            {n.config ? (
              <Method value={n.config.method} />
            ) : n.run ? (
              <SquareTerminal size={15} />
            ) : (
              <FolderOpen size={15} />
            )}{' '}
            {n.name}
          </button>
        ))}
        {!items.length && <p>No matches</p>}
      </div>
    </Modal>
  )
}
