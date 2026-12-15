import React, { useState, useRef, lazy, Suspense } from 'react'
import DOMPurify from 'dompurify'
import {
  Save,
  SendHorizontal,
  ChevronDown,
  ChevronRight,
  Folder,
  Code2,
  Sparkles,
  Square,
  Plus,
  Trash2,
  FileUp,
  Copy,
  Search,
  Download,
  Bookmark,
  Clock,
  HardDrive,
  AlertTriangle,
  Maximize2,
  Minimize2,
  AlignLeft,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { row, methods, assertions, needsPath, jsonTypes, splitUrl, fullUrl } from '../../shared/request'
import {
  api,
  useForge,
  Icon,
  Method,
  Resize,
  keyHint,
  useStored,
  download,
  Input,
  Select,
  Spinner,
} from './common'
import { trail } from './tree'
import { asCurl } from './transfer'
const Editor = lazy(() => import('./Editor'))
export const Code = (props) => (
  <Suspense
    fallback={
      <div className="p-4">
        <Spinner />
      </div>
    }
  >
    <Editor {...props} />
  </Suspense>
)

export function Builder() {
  const {
    tab,
    request: r,
    ws,
    popup,
    save,
    canEdit,
    copy,
    send,
    edit,
    update,
    missing,
    ai,
    setAi,
    online,
    openTab,
    importCurl,
  } = useForge()
  const [height, setHeight] = useStored('request-height', 43)
  const [max, setMax] = useState(false)
  const [url, setUrl] = useState(null)
  const area = useRef()
  const node = ws.nodes.find((n) => n.id === tab.id)
  const parents = trail(ws, node).slice(0, -1)
  const editing = online
    .filter((o) => o.editing === tab.id && o.editing)
    .map((o) => ws.members.find((m) => m.id === o.id)?.name)
  const sections = ['Params', 'Authorization', 'Headers', 'Body', 'Tests', 'Settings']
  const counts = [
    r.params.filter((p) => p.enabled).length,
    r.auth.type !== 'none',
    r.headers.filter((p) => p.enabled).length,
    r.bodyType !== 'none',
    r.tests.length,
  ]
  return (
    <div className="builder flex-1 flex flex-col min-h-0">
      {!max && (
        <>
          <div className="breadcrumb flex items-center gap-2">
            <Folder size={15} />
            {parents.map((p) => (
              <React.Fragment key={p.id}>
                <span className="crumb truncate">{p.name}</span>
                <ChevronRight className="crumb" size={13} />
              </React.Fragment>
            ))}
            <strong className="truncate">{r.name}</strong>
            <div className="ml-auto flex items-center gap-2">
              {editing.length > 0 && <small>{editing.join(', ')} editing</small>}
              <div className="split flex items-center">
                <button
                  className="btn"
                  title="Save request (Ctrl+S)"
                  disabled={!canEdit}
                  onClick={() => save()}
                >
                  <Save size={14} />
                  <span>Save</span>
                </button>
                <Icon
                  icon={ChevronDown}
                  size={13}
                  label="Save options"
                  onClick={(e) =>
                    popup(e, [
                      canEdit && ['Save as…', () => save(true), Save],
                      ['Duplicate tab', () => openTab(null, { ...r, name: r.name + ' copy' }), Copy],
                    ])
                  }
                />
              </div>
              <Icon
                icon={Code2}
                size={18}
                label="Code options"
                onClick={(e) =>
                  popup(e, [
                    ['Copy as cURL', () => copy(asCurl(r)), Copy],
                    ['Import cURL', importCurl, Code2],
                  ])
                }
              />
              <span className="divider" />
              <button
                aria-label="AI Assistant"
                title="AI Assistant"
                className={'assistant-btn flex gap-2 items-center ' + (ai ? 'selected' : '')}
                onClick={() => setAi(!ai)}
              >
                <Sparkles size={16} />
                <span>AI Assistant</span>
              </button>
            </div>
          </div>
          <div className="url-line flex items-stretch gap-3">
            <div className="address flex items-center min-w-0 flex-1">
              <button
                className="flex items-center justify-between method-button"
                aria-label="HTTP method"
                onClick={(e) =>
                  popup(
                    e,
                    methods.map((m) => [m, () => edit({ method: m }), null, m === r.method]),
                  )
                }
              >
                <Method value={r.method} />
                <ChevronDown size={14} />
              </button>
              <input
                aria-label="Request URL"
                spellCheck="false"
                className={missing.length ? 'red' : ''}
                placeholder="Enter URL or {{base_url}}/path"
                value={url ?? fullUrl(r)}
                onChange={(e) => {
                  const value = e.target.value
                  setUrl(value)
                  const split = splitUrl(value)
                  edit({
                    ...split,
                    params: [
                      ...split.params.map((p, i) => ({
                        ...p,
                        description: r.params.find((x) => x.key === p.key)?.description || '',
                      })),
                      ...r.params.filter((p) => !p.enabled),
                    ],
                  })
                }}
                onBlur={() => setUrl(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) send()
                }}
              />
            </div>
            <button
              className="btn primary send"
              onClick={send}
              title={tab.controller ? 'Cancel request' : 'Send request (Ctrl+Enter)'}
            >
              {tab.controller ? (
                <>
                  <Square size={14} />
                  Cancel
                </>
              ) : (
                <>
                  Send
                  <SendHorizontal size={16} />
                </>
              )}
            </button>
          </div>
          {!!missing.length && (
            <p className="red mx-5 mt-2">
              Unresolved variables: {missing.map((k) => '{{' + k + '}}').join(', ')}
            </p>
          )}
          {tab.dirty && node && node.revision !== tab.revision && (
            <p className="red mx-5">This request changed elsewhere. Save a copy to keep your edits.</p>
          )}
        </>
      )}
      <div className="flex-1 flex flex-col min-h-0" ref={area}>
        {!max && (
          <>
            <section className="request-area flex flex-col min-h-0" style={{ height: height + '%' }}>
              <div className="sections flex items-stretch">
                {sections.map((name, i) => (
                  <button
                    key={name}
                    className={tab.section === name ? 'current' : ''}
                    onClick={() => update({ section: name })}
                  >
                    {name}
                    {typeof counts[i] === 'number' && counts[i] > 0 ? (
                      <small>{counts[i]}</small>
                    ) : counts[i] === true ? (
                      <i className="dot online" />
                    ) : null}
                  </button>
                ))}
              </div>
              <div className="request-content flex-1 min-h-0 overflow-auto">
                {tab.section === 'Params' && (
                  <Rows title="Query Parameters" rows={r.params} onChange={(params) => edit({ params })} />
                )}
                {tab.section === 'Headers' && (
                  <Rows title="Headers" rows={r.headers} onChange={(headers) => edit({ headers })} />
                )}
                {tab.section === 'Authorization' && <Auth />}
                {tab.section === 'Body' && <Body />}
                {tab.section === 'Tests' && <Tests tests={r.tests} onChange={(tests) => edit({ tests })} />}
                {tab.section === 'Settings' && (
                  <div className="settings-form grid gap-4">
                    <Input
                      type="number"
                      min="100"
                      max="60000"
                      label="Timeout (ms)"
                      value={r.timeout}
                      onChange={(e) => edit({ timeout: +e.target.value })}
                    />
                    <label className="flex gap-2 items-center">
                      <input
                        type="checkbox"
                        checked={r.follow}
                        onChange={(e) => edit({ follow: e.target.checked })}
                      />
                      Follow up to 5 redirects
                    </label>
                  </div>
                )}
              </div>
            </section>
            <Resize
              axis="y"
              label="Response height"
              onChange={(d) =>
                setHeight((h) => Math.max(20, Math.min(78, h + (d * 100) / area.current.clientHeight)))
              }
            />
          </>
        )}
        <ResponsePanel max={max} toggle={() => setMax(!max)} />
      </div>
    </div>
  )
}

export function Rows({ title, rows, onChange, files = false, environment = false, readOnly = false }) {
  const { ask, fail } = useForge()
  function change(i, patch) {
    const next = [...rows]
    next[i] = { ...(next[i] || row()), ...patch }
    onChange(next)
  }
  async function bulk() {
    const data = await ask({
      title: 'Bulk edit ' + title.toLowerCase(),
      fields: [
        {
          name: 'text',
          label: 'One key: value pair per line',
          multi: true,
          required: false,
          defaultValue: rows.map((r) => r.key + ': ' + r.value).join('\n'),
        },
      ],
    })
    if (data)
      onChange(
        data.text
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            const [k, ...v] = line.split(':')
            return row(k.trim(), v.join(':').trim())
          }),
      )
  }
  async function file(i, f) {
    if (!f) return
    if (f.size > 1000000) return fail(Error('Maximum file size is 1 MB.'))
    const reader = new FileReader()
    reader.onload = () => change(i, { file: f.name, value: reader.result.split(',')[1] })
    reader.readAsDataURL(f)
  }
  return (
    <div className="rows">
      <div className="flex items-center justify-between table-title">
        <h3>{title}</h3>
        {!environment && !files && (
          <button className="flex items-center gap-1.5" onClick={bulk}>
            <AlignLeft size={14} />
            Bulk edit
          </button>
        )}
      </div>
      <div className="matrix">
        <div className="matrix-line matrix-head">
          <span />
          <span>Key</span>
          <span>Value</span>
          <span>{environment ? 'Sensitive' : 'Description'}</span>
        </div>
        {[...rows, ...(readOnly ? [] : [row()])].map((item, i) => {
          const blank = i === rows.length
          return (
            <div className={'matrix-line ' + (item.enabled ? '' : 'disabled')} key={i}>
              <span>
                {!blank && (
                  <input
                    aria-label={'Enable row ' + (i + 1)}
                    type="checkbox"
                    checked={item.enabled}
                    disabled={readOnly}
                    onChange={(e) => change(i, { enabled: e.target.checked })}
                  />
                )}
              </span>
              <input
                aria-label={'Key ' + (i + 1)}
                placeholder="Key"
                value={item.key}
                readOnly={readOnly}
                onChange={(e) => change(i, { key: e.target.value })}
              />
              <div className="flex items-center min-w-0">
                <input
                  aria-label={'Value ' + (i + 1)}
                  type={item.sensitive ? 'password' : 'text'}
                  readOnly={readOnly || !!item.file}
                  placeholder={item.stored ? '••••••••' : 'Value'}
                  value={item.file || item.value}
                  onChange={(e) => change(i, { value: e.target.value, stored: false })}
                />
                {files && (
                  <label className="p-2 cursor-pointer" title="Attach file">
                    <FileUp size={14} />
                    <input hidden type="file" onChange={(e) => file(i, e.target.files[0])} />
                  </label>
                )}
              </div>
              <div className="flex items-center min-w-0">
                {environment ? (
                  <input
                    type="checkbox"
                    aria-label={'Sensitive ' + (i + 1)}
                    className="ml-3"
                    disabled={readOnly}
                    checked={!!item.sensitive}
                    onChange={(e) => change(i, { sensitive: e.target.checked })}
                  />
                ) : (
                  <input
                    aria-label={'Description ' + (i + 1)}
                    readOnly={readOnly}
                    value={item.description || ''}
                    placeholder="Description"
                    onChange={(e) => change(i, { description: e.target.value })}
                  />
                )}
                {!blank && !readOnly && (
                  <Icon
                    className="ml-auto remove"
                    icon={Trash2}
                    size={13}
                    label={'Delete row ' + (i + 1)}
                    onClick={() => onChange(rows.filter((_, j) => j !== i))}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
function Auth() {
  const {
    request: { auth: a },
    edit,
  } = useForge()
  const update = (key, value) => edit({ auth: { ...a, [key]: value } })
  const input = (key, label, secret = false) => (
    <Input
      label={label}
      type={secret ? 'password' : 'text'}
      autoComplete="off"
      value={a[key] || ''}
      onChange={(e) => update(key, e.target.value)}
    />
  )
  return (
    <div className="settings-form grid gap-3">
      <Select
        label="Auth type"
        value={a.type}
        onChange={(e) => edit({ auth: { type: e.target.value } })}
        options={['No Authentication', 'Bearer Token', 'Basic Authentication', 'API Key'].map((name, i) => ({
          name,
          id: ['none', 'bearer', 'basic', 'apikey'][i],
        }))}
      />
      {a.type === 'bearer' && input('token', 'Token', true)}
      {a.type === 'basic' && (
        <>
          {input('username', 'Username')}
          {input('password', 'Password', true)}
        </>
      )}
      {a.type === 'apikey' && (
        <>
          {input('key', 'Key')}
          {input('value', 'Value', true)}
          <Select
            label="Add to"
            value={a.in || 'header'}
            options={['header', 'query']}
            onChange={(e) => update('in', e.target.value)}
          />
        </>
      )}
      <p>
        Use sensitive environment variables for credentials. Saved request fields are shared with all
        workspace members.
      </p>
    </div>
  )
}
function Body() {
  const { request: r, edit } = useForge()
  return (
    <div className="body-editor flex flex-col h-full">
      <div className="flex items-center gap-3 body-types">
        {Object.entries({
          none: 'No body',
          json: 'JSON',
          text: 'Raw text',
          urlencoded: 'URL encoded',
          multipart: 'Form data',
        }).map(([key, label]) => (
          <label className="flex items-center gap-1.5" key={key}>
            <input
              type="radio"
              name="body-type"
              checked={r.bodyType === key}
              onChange={() => edit({ bodyType: key })}
            />
            {label}
          </label>
        ))}
      </div>
      {['json', 'text'].includes(r.bodyType) && (
        <Code
          language={r.bodyType === 'json' ? 'json' : 'plaintext'}
          value={r.body}
          onChange={(body) => edit({ body })}
        />
      )}
      {['urlencoded', 'multipart'].includes(r.bodyType) && (
        <Rows
          title="Form fields"
          files={r.bodyType === 'multipart'}
          rows={r.fields}
          onChange={(fields) => edit({ fields })}
        />
      )}
      {r.bodyType === 'none' && <p className="empty-small">This request has no body.</p>}
    </div>
  )
}
export function Tests({ tests, onChange }) {
  function patch(i, changes) {
    onChange(tests.map((t, j) => (i === j ? { ...t, ...changes } : t)))
  }
  return (
    <div className="tests grid gap-2">
      <div className="flex items-center justify-between">
        <h3>Assertions</h3>
        <button
          className="btn"
          onClick={() => onChange([...tests, { kind: 'status', path: '', value: '200' }])}
        >
          <Plus size={14} />
          Add test
        </button>
      </div>
      {tests.map((t, i) => (
        <div className="test-row flex items-center gap-2" key={i}>
          <select
            aria-label="Assertion"
            value={t.kind}
            onChange={(e) =>
              patch(i, { kind: e.target.value, path: '', value: e.target.value === 'type' ? 'string' : '' })
            }
          >
            {Object.entries(assertions).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
          {needsPath(t.kind) && (
            <input
              aria-label="Property or header"
              value={t.path}
              placeholder={t.kind === 'header' ? 'Header name' : 'data[0].id'}
              onChange={(e) => patch(i, { path: e.target.value })}
            />
          )}
          {t.kind === 'type' ? (
            <select aria-label="Type" value={t.value} onChange={(e) => patch(i, { value: e.target.value })}>
              {jsonTypes.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ) : (
            !['exists', 'header'].includes(t.kind) && (
              <input
                aria-label="Expected value"
                placeholder="Expected value"
                value={t.value}
                onChange={(e) => patch(i, { value: e.target.value })}
              />
            )
          )}
          <Icon
            icon={Trash2}
            label="Remove assertion"
            onClick={() => onChange(tests.filter((_, j) => j !== i))}
          />
        </div>
      ))}
    </div>
  )
}
export function pretty(body) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
}
function ResponsePanel({ max, toggle }) {
  const { tab, request, update, copy, ask, path, setRefresh, notify, fail } = useForge()
  const r = tab.response
  const [mode, setMode] = useState('Pretty')
  const [search, setSearch] = useState(0)
  const type = r?.headers?.['content-type'] || ''
  const language = type.includes('html')
    ? 'html'
    : type.includes('xml')
      ? 'xml'
      : type.includes('json') || /^\s*[[{]/.test(r?.body)
        ? 'json'
        : 'plaintext'
  const passed = r?.results?.filter((t) => t.pass).length || 0
  const total = r?.results?.length || 0
  const value = mode === 'Pretty' ? pretty(r?.body) : r?.body
  async function save() {
    const data = await ask({
      title: 'Save response',
      text: 'This stores the full response, including headers, encrypted in your personal saved responses.',
      fields: [{ label: 'Name', name: 'name', defaultValue: request.name + ' · ' + r.status }],
    })
    if (data)
      try {
        await api.post(path + '/saved', {
          ...data,
          request: tab.sent || request,
          response: { ...r, compare: undefined },
        })
        notify('Response saved')
        setRefresh((n) => n + 1)
      } catch (err) {
        fail(err)
      }
  }
  function saveFile() {
    const content = r.binary ? Uint8Array.from(atob(r.body), (c) => c.charCodeAt(0)) : r.body
    download('response.' + (r.binary ? 'bin' : language === 'json' ? 'json' : 'txt'), content)
  }
  return (
    <section className="response flex-1 min-h-0 flex flex-col">
      <div className="response-head flex items-center gap-4">
        <h3>Response</h3>
        {r && (
          <>
            <span className={r.status < 400 ? 'green' : 'red'}>
              {r.status} {r.statusText}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock size={13} />
              {r.duration} ms
            </span>
            <span className="flex items-center gap-1.5">
              <HardDrive size={13} />
              {r.size > 1024 ? (r.size / 1024).toFixed(1) + ' KB' : r.size + ' B'}
            </span>
          </>
        )}
        <div className="ml-auto flex items-center gap-1">
          {r && (
            <>
              <Icon
                icon={Search}
                label="Search response"
                onClick={() => {
                  setMode('Pretty')
                  update({ view: 'Body' })
                  setSearch((n) => n + 1)
                }}
              />
              <Icon icon={Copy} label="Copy response" onClick={() => copy(value)} />
              <Icon icon={Download} label="Download response" onClick={saveFile} />
              <Icon icon={Bookmark} label="Save response" onClick={save} />
            </>
          )}
          <Icon
            icon={max ? Minimize2 : Maximize2}
            label={max ? 'Restore panel' : 'Maximize response'}
            size={15}
            onClick={toggle}
          />
        </div>
      </div>
      {!r ? (
        <div className="response-empty flex flex-1 flex-col items-center justify-center gap-2">
          {tab.controller ? (
            <>
              <Spinner />
              Sending request…
            </>
          ) : tab.error ? (
            <>
              <AlertTriangle className="red" size={25} />
              <p className="red">{tab.error}</p>
            </>
          ) : (
            <>
              <svg width="100" height="68" viewBox="0 0 100 68" fill="none" aria-hidden="true">
                <path
                  d="M4 53c14 12 37 8 37-4 0-10-15-6-9 3 5 7 18 2 22-5"
                  stroke="currentColor"
                  strokeDasharray="3 4"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="m32 26 48-18-16 46-9-18-23-10Z"
                  fill="var(--accent-soft)"
                  stroke="var(--orange)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M55 36 79 9 46 32l-1 13 10-9Z"
                  fill="var(--panel)"
                  stroke="var(--orange)"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <path
                  d="M21 10v8m-4-4h8m58 25v8m-4-4h8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              <strong>Send a request to see the response</strong>
              <span className="flex items-center gap-1.5">
                Press <kbd>{keyHint}</kbd> + <kbd>Enter</kbd> to send
              </span>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="sections response-sections flex items-stretch">
            {['Body', 'Headers', 'Test results'].map((v) => (
              <button key={v} className={tab.view === v ? 'current' : ''} onClick={() => update({ view: v })}>
                {v}
                {v === 'Test results' && (
                  <small className={passed < total ? 'red' : 'green'}>
                    {passed}/{total}
                  </small>
                )}
              </button>
            ))}
            {tab.view === 'Body' && (
              <select
                className="ml-auto self-center"
                aria-label="View mode"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                {['Pretty', 'Raw', 'Preview'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            )}
          </div>
          {tab.view === 'Body' ? (
            mode === 'Preview' && language === 'html' ? (
              <iframe
                title="Sandboxed preview"
                className="bg-white flex-1"
                sandbox=""
                referrerPolicy="no-referrer"
                srcDoc={
                  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'\">" +
                  DOMPurify.sanitize(r.body, {
                    USE_PROFILES: { html: true },
                    FORBID_TAGS: ['form', 'iframe', 'object', 'embed', 'meta', 'base', 'link'],
                    FORBID_ATTR: ['href', 'action', 'target', 'srcset'],
                  })
                }
              />
            ) : mode === 'Preview' ? (
              <pre className="overflow-auto p-4 whitespace-pre-wrap">{pretty(r.body)}</pre>
            ) : (
              <Code
                language={mode === 'Pretty' ? language : 'plaintext'}
                value={value}
                compare={r.compare && pretty(r.compare.body)}
                search={search}
              />
            )
          ) : (
            <div className="overflow-auto px-5 py-2">
              {tab.view === 'Headers' ? (
                Object.entries(r.headers).map(([k, v]) => (
                  <div key={k} className="header-value">
                    <strong>{k}</strong>
                    <code>{String(v)}</code>
                  </div>
                ))
              ) : (
                <>
                  <p>
                    {total} tests · {passed} passed · {total - passed} failed
                  </p>
                  {r.results.map((t, i) => (
                    <div key={i} className="flex items-center gap-2 my-3">
                      {t.pass ? (
                        <CheckCircle2 className="green" size={15} />
                      ) : (
                        <XCircle className="red" size={15} />
                      )}{' '}
                      {t.name} <span className="red">{t.reason}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
