import { useState, useEffect, useRef } from 'react'
import Markdown from 'react-markdown'
import {
  Sparkles,
  Copy,
  Download,
  Trash2,
  X,
  BookOpen,
  FlaskConical,
  MessageSquare,
  AlertCircle,
  Wand2,
} from 'lucide-react'
import { validTest } from '../../shared/request'
import { shape } from '../../shared/structure'
import {
  Modal,
  api,
  useForge,
  Input,
  Icon,
  Select,
  download,
  initials,
  Spinner,
  message,
  Resize,
  useStored,
} from './common'
import { Rows, Tests, Code } from './Builder'
export function Environment() {
  const { envForm: e, setEnvForm, canEdit, setEnvironment, change, ask, notify, ws } = useForge()
  const [name, setName] = useState(e.name || '')
  const [variables, setVariables] = useState(e.variables || [])
  const [base] = useState(ws.revision)
  const [error, setError] = useState('')
  const close = () => setEnvForm(null)
  async function submit(remove = false) {
    if (remove && !(await ask({ title: 'Delete environment?', submit: 'Delete', danger: true }))) return
    try {
      const result = await change('environment', { id: e.id, name, variables, remove, base })
      setEnvironment(result.target || '')
      notify(remove ? 'Environment deleted' : 'Active environment saved')
      close()
    } catch (err) {
      setError(message(err))
    }
  }
  return (
    <Modal title={e.id ? 'Edit environment' : 'New environment'} close={close} wide>
      <Input
        label="Environment name"
        value={name}
        readOnly={!canEdit}
        onChange={(event) => setName(event.target.value)}
      />
      <Rows title="Variables" rows={variables} environment readOnly={!canEdit} onChange={setVariables} />
      <p>
        Reference a variable as <code>{'{{key}}'}</code>. Stored secrets stay masked. Editors can use them in
        requests.
      </p>
      {error && (
        <p className="red" role="alert">
          {error}
        </p>
      )}
      {canEdit && (
        <div className="flex gap-2 mt-5">
          {e.id && (
            <button className="btn red" onClick={() => submit(true)}>
              Delete
            </button>
          )}
          <button className="btn ml-auto" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => submit()}>
            Save &amp; activate
          </button>
        </div>
      )}
    </Modal>
  )
}
export function Members() {
  const { ws, setModal, change, online, ask, user } = useForge()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('Editor')
  const owner = ws.role === 'Owner'
  const [error, setError] = useState('')
  async function membership(data) {
    try {
      await change('member', data)
      setEmail('')
      setError('')
    } catch (err) {
      setError(message(err))
    }
  }
  async function invite(e) {
    e.preventDefault()
    await membership({ email, role })
  }
  return (
    <Modal title="Workspace members" close={() => setModal('')}>
      {ws.team && owner && !user.guest ? (
        <form onSubmit={invite} className="flex items-end gap-2 mb-4">
          <Input
            label="Registered email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Select
            label="Role"
            options={['Editor', 'Viewer']}
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
          <button className="btn primary">Invite</button>
        </form>
      ) : !ws.team || user.guest ? (
        <p>Use a registered account and a team workspace to invite people.</p>
      ) : null}
      {error && <p className="red">{error}</p>}
      {ws.members.map((m) => (
        <div className="member flex items-center gap-3" key={m.id}>
          <span className="avatar">{initials(m.name)}</span>
          <div className="flex-1 min-w-0">
            <strong>{m.name}</strong>
            <p className="truncate">{m.email}</p>
          </div>
          <i className={'dot ' + (online.some((o) => o.id === m.id) ? 'online' : '')} />
          {owner && m.role !== 'Owner' ? (
            <>
              <select
                aria-label={'Role of ' + m.name}
                value={m.role}
                onChange={(e) => membership({ email: m.email, role: e.target.value })}
              >
                <option>Editor</option>
                <option>Viewer</option>
              </select>
              <Icon
                icon={Trash2}
                label="Remove member"
                onClick={async () => {
                  if (await ask({ title: 'Remove ' + m.name + '?', submit: 'Remove', danger: true }))
                    membership({ email: m.email, remove: true })
                }}
              />
            </>
          ) : (
            m.role
          )}
        </div>
      ))}
    </Modal>
  )
}
export function Preferences() {
  const {
    setModal,
    ws,
    user,
    setUser,
    notify,
    ask,
    change,
    path,
    loadList,
    theme,
    setTheme,
    create,
    discard,
  } = useForge()
  const [error, setError] = useState('')
  const close = () => setModal('')
  async function profile(e) {
    e.preventDefault()
    try {
      const values = Object.fromEntries(new FormData(e.target))
      setUser((await api.patch('/auth/me', values)).data)
      close()
      if (values.password) location.reload()
      notify('Profile saved')
    } catch (err) {
      setError(message(err))
    }
  }
  return (
    <Modal title="Settings" close={close}>
      <form className="grid gap-3" onSubmit={profile}>
        <Input label="Display name" name="name" defaultValue={user.name} required />
        {!user.guest && (
          <>
            <p>{user.email}</p>
            <details>
              <summary>Change password</summary>
              <Input type="password" name="current" label="Current password" />
              <Input label="New password" type="password" name="password" minLength={8} />
            </details>
          </>
        )}
        {error && <p className="red">{error}</p>}
        <button className="btn justify-self-start">Save profile</button>
        <Select
          label="Theme"
          options={['dark', 'light']}
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
        />
      </form>
      <h3 className="mt-5">{ws.name}</h3>
      <p>
        {ws.team ? 'Team' : 'Personal'} · {ws.role}
      </p>
      <div className="flex gap-2 mt-3">
        <button
          className="btn"
          onClick={() => {
            close()
            discard(create)
          }}
        >
          New workspace
        </button>
        {ws.role === 'Owner' && (
          <>
            <button
              className="btn"
              onClick={async () => {
                const data = await ask({
                  title: 'Rename workspace',
                  fields: [{ label: 'Name', name: 'name', defaultValue: ws.name }],
                })
                if (data && (await change('workspace', data))) {
                  loadList()
                  close()
                }
              }}
            >
              Rename
            </button>
            <button
              className="btn red ml-auto"
              onClick={async () => {
                if (
                  await ask({
                    title: 'Delete ' + ws.name + '?',
                    text: 'All members will lose access. This permanently deletes requests, environments, history and saved responses.',
                    danger: true,
                    submit: 'Delete',
                  })
                ) {
                  try {
                    await api.delete(path, { data: { base: ws.revision } })
                    close()
                    loadList(null)
                  } catch (err) {
                    setError(message(err))
                  }
                }
              }}
            >
              Delete
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
function Rendered({ text }) {
  return (
    <article className="markdown">
      <Markdown
        skipHtml
        components={{
          img: () => null,
          a: ({ children }) => <span>{children}</span>,
          pre: ({ children }) => {
            const { className, children: value } = children.props || {}
            const lang = className?.replace('language-', '')
            return (
              <Code
                value={String(value || '')}
                language={['json', 'xml', 'html'].includes(lang) ? lang : 'plaintext'}
                automaticHeight
              />
            )
          },
        }}
      >
        {text}
      </Markdown>
    </article>
  )
}
function template(node, response) {
  const r = node.config
  const example = response
    ? 'Observed response structure with values withheld\n\n\x60\x60\x60json\n' +
      JSON.stringify(shape(response.body), null, 2) + '\n\x60\x60\x60'
    : 'Unknown.'
  const list = (rows) =>
    rows
      .filter((x) => x.enabled && x.key)
      .map((x) => '- ' + x.key)
      .join('\n') || 'None configured.'
  return [
    '# ' + node.name,
    '\x60' + r.method + ' ' + r.url.split('?')[0] + '\x60',
    '## Description',
    'Unknown.',
    '## Authentication',
    r.auth.type,
    '## Query parameters',
    list(r.params),
    '## Request headers',
    list(r.headers),
    '## Body',
    r.bodyType,
    '## Example request',
    '\x60\x60\x60http\n' + r.method + ' ' + r.url.split('?')[0] + '\n\x60\x60\x60',
    '## Example response',
    example,
    '## Known status codes',
    response ? String(response.status) : 'Unknown.',
  ].join('\n\n')
}
export function Documentation() {
  const {
    ws,
    tabs,
    doc,
    setDoc,
    setDocDirty,
    docDirty,
    docDraft,
    setDocDraft,
    tree,
    canEdit,
    copy,
    discard,
    notify,
    setAi,
    openTab,
  } = useForge()
  const node = ws.nodes.find((n) => n.id === doc)
  const response = tabs.find((t) => t.id === doc && !t.dirty)?.response
  const [revision, setRevision] = useState(node?.revision)
  const [value, setValue] = useState(() => node?.doc ?? (node && template(node, response)) ?? '')
  const [edit, setEdit] = useState(false)
  useEffect(() => {
    if (!docDirty && node) {
      setValue(node.doc ?? template(node, response))
      setRevision(node.revision)
    }
  }, [node?.revision, response])
  useEffect(() => {
    if (docDraft) {
      setValue(docDraft)
      setDocDirty(true)
      setEdit(true)
      setDocDraft(null)
    }
  }, [docDraft])
  async function save() {
    const result = await tree({ action: 'doc', id: doc, revision, doc: value })
    if (result) {
      setDocDirty(false)
      setRevision(result.workspace.nodes.find((n) => n.id === doc).revision)
      notify('Documentation saved')
    }
  }
  if (!node) return <p className="p-5">Choose a saved endpoint.</p>
  return (
    <div className="docs flex flex-col min-h-0 flex-1">
      <div className="doc-bar flex items-center gap-2">
        <button className="btn" onClick={() => openTab(node)}>
          {node.name}
        </button>
        <button className="btn" onClick={() => setEdit(!edit)}>
          {edit ? 'Preview' : 'Edit'}
        </button>
        <button className="btn" onClick={() => setAi(true)}>
          <Sparkles size={14} />
          Generate
        </button>
        <Icon icon={Copy} label="Copy documentation" onClick={() => copy(value)} />
        <Icon
          icon={Download}
          label="Export Markdown"
          onClick={() => download(node.name + '.md', value, 'text/markdown')}
        />
        <button id="save-doc" className="btn primary ml-auto" disabled={!canEdit} onClick={save}>
          Save
        </button>
        <Icon
          icon={X}
          label="Close documentation"
          onClick={() =>
            discard(() => {
              setDoc(null)
              setDocDirty(false)
            }, docDirty)
          }
        />
      </div>
      {edit ? (
        <Code
          language="markdown"
          value={value}
          onChange={(v) => {
            setValue(v)
            setDocDirty(true)
          }}
        />
      ) : (
        <div className="overflow-auto">
          <Rendered text={value} />
        </div>
      )}
    </div>
  )
}
const actions = [
  ['explain', 'Explain response', MessageSquare],
  ['tests', 'Generate test cases', FlaskConical],
  ['docs', 'Generate documentation', BookOpen],
  ['improve', 'Suggest improvements', Wand2],
  ['errors', 'Explain API errors', AlertCircle],
]
export function Assistant() {
  const {
    ws,
    doc,
    tab,
    tabs,
    request,
    path,
    user,
    setAi,
    edit,
    notify,
    setDoc,
    setDocDraft,
    docDirty,
    discard,
    copy,
    canEdit,
  } = useForge()
  const [width, setWidth] = useStored('assistantWidth', 340)
  const [action, setAction] = useState('')
  const [result, setResult] = useState()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const control = useRef()
  const target = ws.nodes.find((n) => n.id === doc)
  const source = target?.config || request
  const response = target ? tabs.find((t) => t.id === doc)?.response : tab.response
  useEffect(() => () => control.current?.abort(), [])
  async function run(kind) {
    if (kind === 'docs' && !doc && !tab.id)
      return setError('Save the request before generating documentation.')
    if (['explain', 'errors'].includes(kind) && !response && !tab.error)
      return setError('Send a request first.')
    control.current = new AbortController()
    setBusy(true)
    setError('')
    setAction(kind)
    setResult(null)
    try {
      const errorType =
        ['dns', 'tls', 'blocked', 'invalid', 'cancelled', 'connection'].find((s) =>
          tab.error?.toLowerCase().includes(s),
        ) || 'timeout'
      const { data } = await api.post(
        path + '/ai',
        {
          action: kind,
          request: source,
          response: response || (!doc && tab.error ? { error: errorType } : null),
        },
        { signal: control.current.signal },
      )
      setResult(data)
    } catch (err) {
      if (!control.current.signal.aborted) setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  function add() {
    if (!result.tests.every(validTest)) return setError('Complete the assertion fields first.')
    if (doc && doc !== tab.id) return setError('Open the endpoint in a request tab to add tests.')
    edit({ tests: [...request.tests, ...result.tests] })
    notify('Tests added to the request draft')
    setResult(null)
  }
  return (
    <>
      <Resize
        axis="x"
        label="Assistant width"
        onChange={(d) => setWidth((w) => Math.min(620, Math.max(300, w - d)))}
      />
      <aside className="assistant" style={{ width }}>
        <div className="flex items-center gap-2">
          <Sparkles className="orange-text" size={17} />
          <h2>AI Assistant</h2>
          <Icon className="ml-auto" icon={X} label="Close assistant" onClick={() => setAi(false)} />
        </div>
        <p className="my-3 truncate">
          {source.method} · {source.name}
        </p>
        {actions.map(([kind, title, Glyph]) => (
          <button key={kind} disabled={busy || !user.ai} className="ai-action" onClick={() => run(kind)}>
            <Glyph size={15} />
            {title}
          </button>
        ))}
        <p className="my-4">
          {user.ai
            ? 'Shares endpoint metadata and redacted JSON structure. Review generated content before use.'
            : 'AI is off. Set OPENAI_API_KEY in the server .env and restart to enable it.'}
        </p>
        {busy && (
          <button className="btn" onClick={() => control.current.abort()}>
            <Spinner />
            Cancel
          </button>
        )}
        {error && <p className="red">{error}</p>}
        {result?.text && (
          <>
            <div className="flex gap-2">
              <button className="btn" onClick={() => copy(result.text)}>
                Copy
              </button>
              {action === 'docs' && canEdit && (
                <button
                  className="btn primary"
                  onClick={() =>
                    discard(() => {
                      setDoc(doc || tab.id)
                      setDocDraft(result.text)
                    }, docDirty)
                  }
                >
                  Use draft
                </button>
              )}
            </div>
            <Rendered text={result.text} />
          </>
        )}
        {result?.tests && (
          <>
            <Tests tests={result.tests} onChange={(tests) => setResult({ tests })} />
            <button className="btn primary" onClick={add}>
              Add to request
            </button>
          </>
        )}
      </aside>
    </>
  )
}
