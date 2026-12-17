import { useEffect, useState, useRef } from 'react'
import { Link, NavLink, Navigate, useNavigate, useParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Boxes,
  Check,
  ChevronDown,
  Copy,
  Ellipsis,
  FilePlus2,
  Folder,
  FolderPlus,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Moon,
  PanelLeft,
  Pencil,
  Plus,
  Settings,
  SquareTerminal,
  Sun,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react'
import { api, Brand, Icon, initials, Method, message, useStored, Loading } from './common'
import { newWorkspace, useFeedback } from './feedback'
import { readCollection } from './transfer'
import { ProfileForm } from './Account'
import './dashboard.css'

const date = (value) =>
  new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const base = (id) => '/app/workspace/' + id
const countLabel = (count, noun) => count + ' ' + noun + (count === 1 ? '' : 's')

export default function Dashboard(props) {
  const { user, theme, setTheme, logout } = props
  const { page } = useParams()
  const navigate = useNavigate()
  const feedback = useFeedback()
  const { ask, notify, popup, fail, overlays } = feedback
  const [list, setList] = useState()
  const [current, setCurrent] = useStored('workspace:' + user.id, null)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [overviewError, setOverviewError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [mobile, setMobile] = useState(false)
  const [generation, reconnect] = useState(0)
  const [introduced, setIntro] = useStored('intro:' + user.id, false)
  const file = useRef()
  const selected = list?.find((w) => w.id === current) || list?.[0]
  const id = selected?.id
  const client = base(id)
  const reload = () => setRefresh((n) => n + 1)
  useEffect(() => {
    const task = new AbortController()
    api
      .get('/workspaces', { signal: task.signal })
      .then((r) => {
        setList(r.data)
        setError('')
      })
      .catch((err) => {
        if (!task.signal.aborted) setError(message(err))
      })
    return () => task.abort()
  }, [refresh, page])
  useEffect(() => {
    setMobile(false)
    setOverviewError('')
    if (!id || page) return
    const task = new AbortController()
    api
      .get('/workspaces/' + id + '/overview', { signal: task.signal })
      .then((r) => setData(r.data))
      .catch((err) => {
        if (task.signal.aborted) return
        if (err.response?.status === 404) {
          setData(null)
          setList((prev) => prev?.filter((w) => w.id !== id))
        } else setOverviewError(message(err))
      })
    return () => task.abort()
  }, [id, page, refresh])
  useEffect(() => {
    const socket = io({ transports: ['websocket'] })
    socket.on('connect', () => {
      if (id) socket.emit('join', id)
    })
    socket.on('changed', reload)
    socket.on('revoked', (removed) => {
      if (removed === id) setData(null)
      reload()
    })
    socket.on('invited', () => {
      notify('A new team workspace is available.')
      reload()
    })
    socket.io.on('reconnect', reload)
    return () => socket.disconnect()
  }, [id, generation])
  if (page && !['settings', 'workspaces'].includes(page)) return <Navigate to="/app" replace />
  async function create() {
    try {
      const created = await newWorkspace(ask)
      if (!created) return
      setCurrent(created.id)
      setList((prev) => [...(prev || []), { ...created, members: 1 }])
      reload()
      navigate('/app')
      notify('Workspace created')
    } catch (err) {
      fail(err)
    }
  }
  async function change(workspace, body) {
    try {
      await api.post('/workspaces/' + workspace.id + '/change', {
        ...body,
        base: workspace.revision,
        summaryOnly: true,
      })
      reload()
      return true
    } catch (err) {
      fail(err)
      reload()
    }
  }
  async function manage(workspace, remove = false) {
    const values = await ask(
      remove
        ? {
            title: 'Delete ' + workspace.name + '?',
            text: 'This permanently removes all collections, environments, documentation, history and responses for every member.',
            danger: true,
            submit: 'Delete workspace',
          }
        : {
            title: 'Rename workspace',
            fields: [{ label: 'Name', name: 'name', defaultValue: workspace.name }],
          },
    )
    if (!values) return
    if (!remove) return change(workspace, { resource: 'workspace', ...values })
    try {
      await api.delete('/workspaces/' + workspace.id, { data: { base: workspace.revision } })
      setList((prev) => prev.filter((w) => w.id !== workspace.id))
      notify('Workspace deleted')
      reload()
    } catch (err) {
      fail(err)
      reload()
    }
  }
  function workspaceMenu(e, w) {
    popup(e, [
      [
        'View dashboard',
        () => {
          setCurrent(w.id)
          navigate('/app')
        },
        LayoutDashboard,
      ],
      ['Open API client', () => navigate(base(w.id)), SquareTerminal],
      ['Team members', () => navigate(base(w.id) + '/team'), Users],
      w.role === 'Owner' && ['Rename', () => manage(w), Pencil],
      w.role === 'Owner' && ['Delete workspace', () => manage(w, true), Trash2],
    ])
  }
  const profile = (e) =>
    popup(e, [
      ['Account settings', () => navigate('/app/settings'), Settings],
      user.guest && ['Create account', () => navigate('/register'), User],
      user.guest && ['Sign in', () => navigate('/login'), ArrowRight],
      [
        'Sign out',
        async () => {
          if (
            user.guest &&
            !(await ask({
              title: 'Sign out of your guest session?',
              text: 'Register first to keep access to this workspace.',
              submit: 'Sign out',
              danger: true,
            }))
          )
            return
          try {
            await logout()
          } catch (err) {
            fail(err)
          }
        },
        LogOut,
      ],
    ])
  async function collection(action, n) {
    let values = {}
    if (action === 'add' || action === 'rename')
      values = await ask({
        title: action === 'add' ? 'New collection' : 'Rename collection',
        fields: [{ label: 'Collection name', name: 'name', defaultValue: n?.name }],
        submit: action === 'add' ? 'Create' : 'Rename',
      })
    if (action === 'remove')
      values = await ask({
        title: 'Delete ' + n.name + '?',
        text: 'This also deletes all nested folders and saved requests.',
        submit: 'Delete',
        danger: true,
      })
    if (
      values &&
      (await change(data, { resource: 'tree', kind: 'collection', action, id: n?.id, ...values }))
    )
      notify('Collections updated')
  }
  async function upload(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const entries = await readCollection(f)
      if (await change(data, { resource: 'tree', action: 'import', entries }))
        notify('Imported ' + entries.length + ' items')
    } catch (err) {
      fail(err)
    }
  }
  const open = (section = '', state) => navigate(client + section, { state })
  const editor = selected?.role !== 'Viewer' && data?.role !== 'Viewer'
  const actions = [
    ['New request', FilePlus2, () => open('', { newRequest: true })],
    editor && ['New collection', FolderPlus, () => collection('add')],
    ['New workspace', Boxes, create],
    editor && ['New environment', Layers, () => open('/environments', { newEnvironment: true })],
    editor && ['Import collection', Upload, () => file.current.click()],
  ].filter(Boolean)
  const active = data && data.id === id && editor
  return (
    <div className="hub">
      <header className="hub-head">
        <Icon
          className="hub-toggle"
          icon={mobile ? X : PanelLeft}
          label="Toggle dashboard navigation"
          onClick={() => setMobile(!mobile)}
        />
        <Link to="/">
          <Brand />
        </Link>
        {selected && (
          <button
            className="hub-picker"
            onClick={(e) =>
              popup(e, [
                ...list.map((w) => [
                  w.name,
                  () => {
                    setCurrent(w.id)
                    navigate('/app')
                  },
                  w.team ? Users : Folder,
                  w.id === id,
                ]),
                ['Create workspace', create, Plus],
              ])
            }
          >
            <Boxes size={16} />
            <span className="truncate">{selected.name}</span>
            <ChevronDown size={14} />
          </button>
        )}
        <span className="ml-auto" />
        <Link className="hub-help" to="/docs">
          <BookOpen size={15} />
          Documentation
        </Link>
        <Icon
          icon={theme === 'dark' ? Sun : Moon}
          label="Toggle theme"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        />
        <button aria-label="Profile menu" title={user.name} className="avatar" onClick={profile}>
          {initials(user.name)}
        </button>
      </header>
      <div className="hub-row">
        <nav
          className={'hub-nav ' + (mobile ? 'visible-nav' : '')}
          onClick={() => setMobile(false)}
          aria-label="Dashboard"
        >
          <NavLink to="/app" end>
            <LayoutDashboard />
            Dashboard
          </NavLink>
          <NavLink to="/app/workspaces">
            <Boxes />
            Workspaces
          </NavLink>
          {id && (
            <>
              <h3>Workspace</h3>
              <Link to={client}>
                <SquareTerminal />
                API client
              </Link>
              <Link to={client + '/collections'}>
                <Folder />
                Collections
              </Link>
              <Link to={client + '/environments'}>
                <Layers />
                Environments
              </Link>
              <Link to={client + '/history'}>
                <History />
                History
              </Link>
              <Link to={client + '/responses'}>
                <Bookmark />
                Saved responses
              </Link>
              <Link to={client + '/documentation'}>
                <BookOpen />
                API documentation
              </Link>
              <Link to={client + '/team'}>
                <Users />
                Members
              </Link>
            </>
          )}
          <div className="mt-auto" />
          <Link to="/docs">
            <BookOpen />
            Product guides
          </Link>
          <NavLink to="/app/settings">
            <Settings />
            Settings
          </NavLink>
        </nav>
        <main className="hub-scroll" key={page || id}>
          <div className="hub-body">
            {page === 'settings' ? (
              <>
                <h1>Account settings</h1>
                <p>Manage your profile, password and appearance.</p>
                <div className="account-columns">
                  <section className="hub-profile">
                    <div className="flex items-center gap-3">
                      <span className="avatar">{initials(user.name)}</span>
                      <strong>{user.name}</strong>
                      <button className="btn ml-auto" onClick={profile}>
                        Account menu
                      </button>
                    </div>
                    <ProfileForm
                      {...props}
                      onSave={(rotated) => {
                        if (rotated) reconnect((n) => n + 1)
                        notify('Profile saved')
                      }}
                    />
                  </section>
                  <Options
                    user={user}
                    list={list}
                    reset={() => {
                      setIntro(false)
                      navigate('/app')
                    }}
                  />
                </div>
              </>
            ) : error || overviewError ? (
              <div className="hub-empty">
                <p role="alert">{error || overviewError}</p>
                <button
                  className="btn"
                  onClick={() => {
                    setError('')
                    reload()
                  }}
                >
                  Retry
                </button>
              </div>
            ) : !list ? (
              <Loading />
            ) : !list.length ? (
              <section className="hub-empty">
                <h1>Create your first workspace</h1>
                <p>Organize a personal project or work with a team.</p>
                <button className="btn primary" onClick={create}>
                  New workspace
                </button>
              </section>
            ) : page === 'workspaces' ? (
              <>
                <div className="hub-title">
                  <h1>Workspaces</h1>
                  <button className="btn primary" onClick={create}>
                    <Plus size={16} />
                    New workspace
                  </button>
                </div>
                <p>Open a workspace or manage your team’s access.</p>
                <div className="hub-overflow">
                  <table>
                    <thead>
                      <tr>
                        <th>Workspace</th>
                        <th>Type</th>
                        <th>Your role</th>
                        <th>Members</th>
                        <th>Updated</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((w) => (
                        <tr key={w.id}>
                          <td>
                            <Link to={base(w.id)}>
                              {w.name} {id === w.id && <Check size={14} />}
                            </Link>
                          </td>
                          <td>{w.team ? 'Team' : 'Personal'}</td>
                          <td>{w.role}</td>
                          <td>{w.members}</td>
                          <td>{w.updatedAt && date(w.updatedAt)}</td>
                          <td>
                            <Icon
                              icon={Ellipsis}
                              label={'Manage ' + w.name}
                              onClick={(e) => workspaceMenu(e, w)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : data?.id !== id ? (
              <Loading />
            ) : (
              <>
                <div className="hub-title">
                  <div>
                    <h1>Welcome, {user.guest ? user.name : user.name.split(' ')[0]}</h1>
                    <p>
                      {data.name} · {data.role}
                    </p>
                  </div>
                  <Link className="btn primary" to={client}>
                    Open API client
                    <ArrowUpRight size={16} />
                  </Link>
                </div>
                <div className="hub-actions">
                  {actions.map(([name, Glyph, run]) => (
                    <button className="btn" key={name} onClick={run}>
                      <Glyph size={15} />
                      {name}
                    </button>
                  ))}
                  <input
                    aria-label="Postman collection file"
                    hidden
                    ref={file}
                    type="file"
                    accept=".json"
                    onChange={upload}
                  />
                </div>
                {!introduced && (
                  <section className="first-run">
                    <Icon label="Dismiss getting started" icon={X} onClick={() => setIntro(true)} />
                    <h2>Send your first request</h2>
                    <p>
                      In your personal workspace, open JSONPlaceholder → Users → List users. Choose Send,
                      inspect the JSON and open Test results. Edit a parameter and press Ctrl+S or ⌘S to save.
                      Open Documentation to describe the endpoint.
                    </p>
                    <div className="flex gap-4 items-center flex-wrap">
                      <button className="btn" onClick={() => open('/collections', { sample: true })}>
                        Open collections <ArrowRight size={14} />
                      </button>
                      <Link to="/docs/start">Quickstart</Link>
                      <button className="ml-auto" onClick={() => setIntro(true)}>
                        Mark complete
                      </button>
                    </div>
                  </section>
                )}
                <div className="hub-metrics">
                  {[
                    [data.collections.length, 'Collections', 'collections'],
                    [data.requests, 'Saved requests', 'collections'],
                    [data.environments, 'Environments', 'environments'],
                    [data.executions, 'Your runs · 7 days', 'history'],
                    [data.members, 'Members', 'team'],
                  ].map(([n, label, route]) => (
                    <Link key={label} to={client + '/' + route}>
                      <strong>{n}</strong>
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
                <section>
                  <div className="hub-title">
                    <h2>Recent requests</h2>
                    <Link to={client + '/history'}>
                      View history <ArrowRight size={14} />
                    </Link>
                  </div>
                  {!data.recent.length ? (
                    <p className="hub-quiet">
                      Your completed requests will appear here.{' '}
                      <button onClick={() => open('', { newRequest: true })}>Create a request</button>
                    </p>
                  ) : (
                    <div className="hub-overflow">
                      <table className="recent-runs">
                        <thead>
                          <tr>
                            <th>Method</th>
                            <th>Endpoint</th>
                            <th>Status</th>
                            <th>Duration</th>
                            <th>Executed</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {data.recent.map((r) => (
                            <tr key={r._id}>
                              <td>
                                <Method value={r.method} />
                              </td>
                              <td>
                                <button
                                  className="endpoint"
                                  title={r.url}
                                  onClick={() => open('', { history: r._id })}
                                >
                                  {r.request?.name || r.url}
                                  <code>{r.url}</code>
                                </button>
                              </td>
                              <td className={r.status >= 400 ? 'red' : 'green'}>{r.status}</td>
                              <td>{r.duration} ms</td>
                              <td>{date(r.createdAt)}</td>
                              <td>
                                <Icon
                                  icon={ArrowUpRight}
                                  label="Reopen request"
                                  onClick={() => open('', { history: r._id })}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                <div className="hub-split">
                  <section>
                    <div className="hub-title">
                      <h2>Collections</h2>
                      {active && (
                        <Icon icon={Plus} label="Create collection" onClick={() => collection('add')} />
                      )}
                    </div>
                    {data.collections.map((n) => (
                      <div key={n.id} className="hub-collection">
                        <Folder size={16} />
                        <button
                          className="truncate"
                          onClick={() => open('/collections', { collection: n.id })}
                        >
                          {n.name}
                        </button>
                        <small>
                          {countLabel(n.requests, 'request')} · {countLabel(n.folders, 'folder')}
                        </small>
                        <Icon
                          icon={Ellipsis}
                          label={'Manage ' + n.name}
                          onClick={(e) =>
                            popup(e, [
                              ['Open collection', () => open('/collections', { collection: n.id }), Folder],
                              active && ['Rename', () => collection('rename', n), Pencil],
                              active && ['Duplicate', () => collection('duplicate', n), Copy],
                              active && ['Delete collection', () => collection('remove', n), Trash2],
                            ])
                          }
                        />
                      </div>
                    ))}
                    {!data.collections.length && <p className="hub-quiet">No collections yet.</p>}
                  </section>
                  <section>
                    <div className="hub-title">
                      <h2>Environments</h2>
                      <Link to={client + '/environments'}>Manage</Link>
                    </div>
                    {data.environmentList.map((e) => (
                      <button
                        className="hub-collection w-full"
                        key={e.id}
                        onClick={() => open('/environments', { environment: e.id })}
                      >
                        <Layers size={16} />
                        <span className="truncate">{e.name}</span>
                        <ArrowUpRight className="ml-auto" size={14} />
                      </button>
                    ))}
                    {!data.environments && <p className="hub-quiet">No environments configured.</p>}
                  </section>
                  <section>
                    <div className="hub-title">
                      <h2>Saved responses</h2>
                      <Link to={client + '/responses'}>View all</Link>
                    </div>
                    {data.saved.map((s) => (
                      <button
                        key={s._id}
                        className="hub-collection w-full"
                        onClick={() => open('/responses', { saved: s._id })}
                      >
                        <Method value={s.method} />
                        <span className="truncate">{s.name}</span>
                        <small>{s.status}</small>
                      </button>
                    ))}
                    {!data.saved.length && <p className="hub-quiet">Bookmark a response to save it here.</p>}
                  </section>
                  <section>
                    <h2>Recent activity</h2>
                    {data.activity.map((entry, i) => (
                      <div key={i} className="hub-event">
                        <p>
                          <strong>{entry.actor}</strong> {entry.action} {entry.subject}
                        </p>
                        <small>{date(entry.at)}</small>
                      </div>
                    ))}
                    {!data.activity.length && (
                      <p className="hub-quiet">Workspace changes will appear here.</p>
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
      {overlays}
    </div>
  )
}
function Options({ user, list, reset }) {
  const [preferred, setPreferred] = useStored('default:' + user.id, '')
  const [wrap, setWrap] = useStored('wrap:' + user.id, true)
  const [font, setFont] = useStored('font:' + user.id, 12)
  return (
    <section className="hub-profile">
      <h2>On this browser</h2>
      <label className="field">
        Default workspace at sign-in
        <select value={preferred} onChange={(e) => setPreferred(e.target.value)}>
          <option value="">Last opened</option>
          {list?.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Editor font size
        <select value={font} onChange={(e) => setFont(+e.target.value)}>
          {[12, 13, 14, 16, 18].map((s) => (
            <option key={s} value={s}>
              {s} px
            </option>
          ))}
        </select>
      </label>
      <label>
        <input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.target.checked)} /> Wrap long lines
      </label>
      <h2>API client shortcuts</h2>
      {[
        ['Search', 'K'],
        ['Send or cancel', 'Enter'],
        ['Save', 'S'],
      ].map(([label, key]) => (
        <div key={key} className="flex justify-between">
          {label}
          <kbd>Ctrl / ⌘ + {key}</kbd>
        </div>
      ))}
      <button className="btn" onClick={reset}>
        Show getting started
      </button>
    </section>
  )
}
