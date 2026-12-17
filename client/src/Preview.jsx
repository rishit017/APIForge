import { useState } from 'react'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Folder,
  FolderOpen,
  Layers,
  Boxes,
  SendHorizontal,
  Sparkles,
  ArrowRight,
  Clock3,
  Braces,
} from 'lucide-react'
import { runTests, draft, row, fullUrl } from '../../shared/request'
import { Method } from './common'
import { Link } from 'react-router-dom'

const project = { id: 42, name: 'Orbit', status: 'active', members: 6 }
const examples = [
  ['GET', 'Get project', '/projects/42', 200, project, 86],
  [
    'GET',
    'List projects',
    '/projects',
    200,
    [project, { id: 43, name: 'Meridian', status: 'draft', members: 2 }],
    112,
  ],
  [
    'POST',
    'Create project',
    '/projects',
    201,
    { id: 44, name: 'Atlas', status: 'draft' },
    143,
    { name: 'Atlas' },
  ],
  [
    'PATCH',
    'Update project',
    '/projects/42',
    200,
    { ...project, status: 'archived' },
    97,
    { status: 'archived' },
  ],
  ['DELETE', 'Delete project', '/projects/42', 204, null, 62],
  [
    'GET',
    'List members',
    '/projects/42/members',
    200,
    [
      { id: 12, role: 'editor' },
      { id: 19, role: 'viewer' },
    ],
    74,
  ],
  ['GET', 'Missing project', '/projects/99', 404, { error: 'Project not found', id: 99 }, 51],
]
const labels = { 200: 'OK', 201: 'Created', 204: 'No Content', 404: 'Not Found' }
function sample(index) {
  const [method, name, path, status, result, duration, body] = examples[index]
  const tests = [
    { kind: 'status', value: String(status), path: '' },
    { kind: 'time', value: '500', path: '' },
  ]
  if (result) tests.push({ kind: 'exists', path: Array.isArray(result) ? '[0].id' : 'id', value: '' })
  const request = draft({
    name,
    method,
    url: 'https://api.example.com/v1' + path,
    params: index === 1 ? [row('limit', '2')] : [],
    bodyType: body ? 'json' : 'none',
    body: body ? JSON.stringify(body, null, 2) : '',
    tests,
  })
  const response = {
    status,
    duration,
    body: result ? JSON.stringify(result, null, 2) : '',
    headers: result ? { 'content-type': 'application/json' } : {},
  }
  return { request, response, results: runTests(tests, response) }
}
function Source({ text }) {
  return (
    <pre className="sample-code">
      {text.split('\n').map((line, i) => (
        <div key={i}>
          <span>{i + 1}</span>
          {line.split(/("[^"]*"|\b\d+\b)/g).map((part, j) => (
            <span
              key={j}
              className={
                part.startsWith('"')
                  ? line.indexOf(part) < line.indexOf(':')
                    ? 'sample-key'
                    : 'sample-str'
                  : /^\d/.test(part)
                    ? 'sample-num'
                    : ''
              }
            >
              {part}
            </span>
          ))}
        </div>
      ))}
    </pre>
  )
}
export default function Preview({ destination }) {
  const [index, setIndex] = useState(0)
  const [pane, setPane] = useState('Response')
  const [runs, setRuns] = useState(0)
  const { request: r, response: s, results } = sample(index)
  function select(i) {
    setIndex(i)
    setRuns(0)
    setPane('Response')
  }
  const details = [
    'Method    ' + r.method,
    'Path      ' + r.url.split('/v1')[1],
    'Auth      None',
    'Accept    application/json',
    ...r.params.map((p) => p.key + '     ' + p.value),
    r.body,
  ].join('\n')
  const passes = results.filter((t) => t.pass).length
  return (
    <section className="sample" aria-label="Interactive APIForge example with fixture responses">
      <div className="sample-bar">
        <div>
          <img alt="" width="22" src="/forge.svg" /> <b>APIForge</b>
          <i />
          <Boxes size={14} /> Orbit Workspace
        </div>
        <div className="sample-note">
          <span className="dot orange" />
          Interactive demo <i /> Fixture data
        </div>
        <div className="sample-env">
          <Layers size={14} /> Development
        </div>
      </div>
      <div className="sample-body">
        <aside>
          <div className="sample-heading">Collections</div>
          <strong>
            <ChevronDown size={13} />
            <FolderOpen size={16} /> Orbit API
          </strong>
          <div className="sample-folder">
            <ChevronDown size={13} />
            <Folder size={15} /> Projects
          </div>
          {examples.map(([method, name], i) => (
            <button
              key={name}
              className={index === i ? 'picked' : ''}
              aria-pressed={index === i}
              onClick={() => select(i)}
            >
              <Method value={method} />
              {name}
            </button>
          ))}
        </aside>
        <div className="sample-builder">
          <div className="sample-tab">
            <Method value={r.method} />
            {r.name}
          </div>
          <div className="demo-select">
            <select aria-label="Example request" value={index} onChange={(e) => select(+e.target.value)}>
              {examples.map(([method, name], i) => (
                <option value={i} key={i}>
                  {method} · {name}
                </option>
              ))}
            </select>
          </div>
          <div className="sample-url">
            <div>
              <select
                aria-label="Example HTTP method"
                className={'method ' + r.method}
                value={r.method}
                onChange={(e) => select(examples.findIndex((x) => x[0] === e.target.value))}
              >
                {[...new Set(examples.map((x) => x[0]))].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <i />
              <code title={fullUrl(r)}>{fullUrl(r)}</code>
            </div>
            <button
              className="btn primary"
              title="Run this fixture locally"
              onClick={() => {
                setRuns((n) => n + 1)
                setPane('Test results')
              }}
            >
              Run demo
              <SendHorizontal size={14} />
            </button>
          </div>
          <div className="sample-tabs">
            {['Request', 'Response', 'Test results'].map((n) => (
              <button key={n} aria-pressed={pane === n} onClick={() => setPane(n)}>
                {n}
                {n === 'Test results' && (
                  <em>
                    {passes}/{results.length}
                  </em>
                )}
              </button>
            ))}
          </div>
          <div className="sample-meta">
            <span className={s.status < 400 ? 'green' : 'red'}>
              {s.status} {labels[s.status]}
            </span>
            <i />
            <Clock3 size={13} /> {s.duration} ms
            <i />
            {s.body ? (
              <>
                <Braces size={14} /> JSON
              </>
            ) : (
              'Empty'
            )}
            <span role="status" className="ml-auto">
              {runs ? 'Fixture run ' + runs : 'Fixture'}
            </span>
          </div>
          <div className="sample-output">
            {pane === 'Test results' ? (
              <div className="fixture-results">
                <strong>
                  {passes} of {results.length} tests passed
                </strong>
                {results.map((t) => (
                  <p key={t.name}>
                    <CheckCircle2 size={15} />
                    {t.name}
                  </p>
                ))}
                <small>Runs locally against sample data. No HTTP request was sent.</small>
              </div>
            ) : (
              <Source text={pane === 'Request' ? details : s.body || 'No response body'} />
            )}
          </div>
        </div>
        <div className="sample-ai">
          <div className="sample-heading">
            <Sparkles size={15} /> AI Assistant
          </div>
          <div className="sample-analysis">
            <small>Example explanation</small>
            <p>
              {
                [
                  'The API returned the Orbit project. It’s active and has six members.',
                  'The limit parameter restricts this example to two projects.',
                  'The API created Atlas and assigned it ID 44.',
                  'The response shows that Orbit is now archived.',
                  'The server completed the deletion and returned no content.',
                  'The response lists two members with different workspace roles.',
                  'No project was found for ID 99. Check the ID and the selected environment.',
                ][index]
              }
            </p>
            <strong>Response checks</strong>
            {results.map((t) => (
              <div key={t.name}>
                <Check size={14} /> {t.name}
              </div>
            ))}
            <Link to="/docs/ai">
              How AI assistance works <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </div>
      <div className="sample-bottom">
        <span>Choose a request to inspect its fixture.</span>
        <Link to={destination}>
          Open APIForge <ArrowRight size={14} />
        </Link>
      </div>
    </section>
  )
}
