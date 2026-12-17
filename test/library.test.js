import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { draft, row, validTest, missingVars } from '../shared/request.js'
import { parseCurl, asCurl, importPostman, exportPostman } from '../client/src/transfer.js'
Object.assign(process.env, {
  NODE_ENV: 'test',
  AI_PROVIDER: 'openai',
  JWT_SECRET: randomBytes(48).toString('hex'),
  ENCRYPTION_KEY: randomBytes(32).toString('hex'),
})
const { Workspace } = await import('../server/database.js')
const { updateTree, updateEnvironment, bounds } = await import('../server/library.js')
const { config, historyRequest, resolveRequest } = await import('../server/validation.js')
const { open } = await import('../server/config.js')
const { context, assistant } = await import('../server/ai.js')
const { destination } = await import('../server/engine.js')

test('history retains ordinary hosts and numeric pagination only', () => {
  const original = draft({
    url: 'https://jsonplaceholder.typicode.com/users?token=abc#private',
    auth: { type: 'bearer', token: 'secret' },
    params: [row('_page', '2'), row('apiKey', 'secret'), row('email', 'user@example.com')],
    headers: [row('Authorization', 'hidden'), row('Cookie', 'secret')],
    body: 'secret',
  })
  const r = historyRequest(original)
  assert.equal(r.url, 'https://jsonplaceholder.typicode.com/users')
  assert.equal(r.params[0].value, '2')
  assert.doesNotMatch(JSON.stringify(r), /token|secret|user@example|hidden/)
})
test('history strips repeated credentials from paths, labels and copied numeric values', () => {
  const template = historyRequest(
    draft({
      name: 'Lookup inline-login form-value inline-bearer query-value',
      url: 'https://example.org/users/inline-password/inline-bearer/api_key/path-value?token=query-value',
      auth: { type: 'basic', username: 'inline-login', password: 'inline-password' },
      params: [row('limit', '123456'), row('access_key', '123456'), row('project', '{{project}}')],
      headers: [row('Authorization', 'Bearer inline-bearer')],
      fields: [row('password', 'form-value')],
    }),
  )
  assert.doesNotMatch(JSON.stringify(template), /inline-|123456|form-value|path-value|query-value/)
  assert.equal(template.params[1].value, '{{project}}')
  assert.equal(template.auth.type, 'none')
})
test('Postman import, nested duplication and safe export preserve hierarchy', () => {
  const ws = new Workspace()
  const entries = importPostman({
    info: { name: 'My API' },
    item: [
      {
        name: 'Accounts',
        item: [
          {
            name: 'Lookup',
            request: {
              method: 'POST',
              url: 'https://example.org/accounts?limit=2',
              header: [{ key: 'Authorization', value: 'secret123' }],
              body: {
                mode: 'raw',
                raw: '{"password":"secret123","test":true}',
                options: { raw: { language: 'json' } },
              },
            },
          },
        ],
      },
    ],
  })
  const id = updateTree(ws, { action: 'import', entries })
  assert.equal(ws.nodes.length, 3)
  const copy = updateTree(ws, { action: 'duplicate', id })
  assert.equal(ws.nodes.length, 6)
  assert.throws(() => updateTree(ws, { action: 'move', id: ws.nodes[1].id, parent: ws.nodes[1].id }))
  const nodes = ws.nodes.map((n) => ({ ...n.toObject(), config: n.config ? open(n.config) : null }))
  const exported = exportPostman({ nodes }, nodes[0])
  assert.doesNotMatch(JSON.stringify(exported), /secret123/)
  assert.equal(importPostman(exported)[2].config.params[0].value, '2')
  updateTree(ws, { action: 'remove', id: copy })
  bounds(ws)
  assert.equal(ws.nodes.length, 3)
})
test('stale endpoint and documentation updates fail instead of overwriting', () => {
  const ws = new Workspace()
  const parent = updateTree(ws, { action: 'add', kind: 'collection', name: 'Tests' })
  const id = updateTree(ws, { action: 'add', kind: 'request', parent, name: 'Endpoint', config: draft() })
  updateTree(ws, { action: 'doc', id, doc: '# Description', revision: 1 })
  assert.throws(() => updateTree(ws, { action: 'save', id, config: draft(), revision: 1 }), { status: 409 })
  updateTree(ws, { action: 'rename', id, name: 'Renamed' })
  assert.equal(open(ws.nodes[1].config).name, 'Renamed')
  assert.equal(ws.nodes[1].doc, '# Description')
})
test('server resolves masked variables and prevents disabled or oversized substitutions', () => {
  const ws = new Workspace()
  const env = updateEnvironment(ws, {
    name: 'testing',
    variables: [
      { key: 'token', value: 'privateValue', sensitive: true },
      { key: 'off', enabled: false, value: 'disabled' },
    ],
  })
  const r = draft({ url: 'https://example.com', auth: { type: 'bearer', token: '{{token}}' } })
  assert.equal(resolveRequest(r, ws, env, { role: 'Editor' }).auth.token, 'privateValue')
  assert.throws(() => resolveRequest(r, ws, env, { role: 'Viewer' }), { status: 403 })
  assert.throws(() => resolveRequest({ ...r, url: '{{off}}' }, ws, env, { role: 'Owner' }), /Unresolved/)
  const oversized = updateEnvironment(ws, {
    name: 'large',
    variables: [{ key: 'big', value: 'a'.repeat(8000) }],
  })
  assert.throws(
    () =>
      resolveRequest(draft({ bodyType: 'text', body: '{{big}}'.repeat(300) }), ws, oversized, {
        role: 'Owner',
      }),
    { status: 413 },
  )
  assert.deepEqual(missingVars(r, null), ['token'])
  assert.doesNotMatch(
    context(r, { body: '{"token":"privateValue","name":"Sam"}', headers: { 'set-cookie': 'session' } }, ws),
    /privateValue|Sam|session/,
  )
})
test('permitted cURL options round trip and shell/file syntax is rejected', () => {
  const r = draft({ url: 'https://example.org', method: 'POST', bodyType: 'json', body: '{"x":"a b"}' })
  assert.equal(parseCurl(asCurl(r)).body, r.body)
  assert.throws(() => parseCurl('curl https://example.com | example'))
  assert.throws(() => parseCurl('curl -d @file https://example.com'))
})
test('declarative validation rejects unknown operators and invalid outputs', async (t) => {
  assert.equal(validTest({ kind: 'script', value: 'x', path: '' }), false)
  assert.throws(() => config(draft({ tests: [{ kind: 'status', value: '900', path: '' }] })))
  const ws = new Workspace()
  process.env.OPENAI_API_KEY = 'unit-test-only'
  const fake = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      status: 'completed',
      output: [
        { content: [{ type: 'output_text', text: '{"tests":[{"kind":"script","value":"","path":""}]}' }] },
      ],
    }),
  )
  await assert.rejects(assistant('tests', draft(), null, ws, new AbortController().signal), /validation/)
  const payload = JSON.parse(fake.mock.calls[0].arguments[1].body)
  assert.equal(payload.text.format.strict, true)
  assert.equal(payload.store, false)
})
test('local exceptions are unavailable outside development', async () => {
  process.env.LOCAL_TEST_PORT = '8888'
  await assert.rejects(destination(new URL('http://127.0.0.1:8888')), /blocked/)
})
test('mock OpenAI tests, explanations and documentation use sanitized context and surface errors', async (t) => {
  process.env.OPENAI_API_KEY = 'test-only'
  let output = JSON.stringify({ tests: [{ kind: 'status', path: '', value: '200' }] })
  let status = 200
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.doesNotMatch(options.body, /private-demo/)
    return Response.json(
      { status: 'completed', output: [{ content: [{ type: 'output_text', text: output }] }] },
      { status },
    )
  })
  const call = (action) =>
    assistant(
      action,
      draft({ name: 'private-demo', headers: [row('Authorization', 'Bearer private-demo')] }),
      { status: 200, body: '{}' },
      new Workspace(),
      new AbortController().signal,
    )
  assert.equal((await call('tests')).tests[0].kind, 'status')
  for (const action of ['explain', 'docs']) {
    output = 'Example ' + action
    assert.equal((await call(action)).text, output)
  }
  status = 429
  await assert.rejects(call('tests'), /quota/)
  status = 401
  await assert.rejects(call('docs'), /rejected/)
})
test('Gemini is opt-in, shares assertion validation and never retries with OpenAI', async (t) => {
  process.env.AI_PROVIDER = 'gemini'
  process.env.GEMINI_API_KEY = 'fixture'
  process.env.GEMINI_MODEL = 'fixture-model'
  t.after(() => {
    process.env.AI_PROVIDER = 'openai'
  })
  let status = 200
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).host, 'generativelanguage.googleapis.com')
    assert.equal(options.headers['x-goog-api-key'], 'fixture')
    assert.ok(JSON.parse(options.body).generationConfig.responseJsonSchema)
    return Response.json(
      {
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [{ text: JSON.stringify({ tests: [{ kind: 'status', path: '', value: '200' }] }) }],
            },
          },
        ],
      },
      { status },
    )
  })
  const call = () => assistant('tests', draft(), null, new Workspace(), new AbortController().signal)
  assert.equal((await call()).tests[0].value, '200')
  status = 429
  await assert.rejects(call(), /quota/)
  assert.equal(mock.mock.calls.length, 2)
  delete process.env.GEMINI_API_KEY
  await assert.rejects(call(), /disabled/)
  assert.equal(mock.mock.calls.length, 2)
})
