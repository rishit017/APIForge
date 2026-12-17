import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import mongoose from 'mongoose'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { io as client } from 'socket.io-client'
import { localMongo } from '../scripts/mongo.js'
import { draft, row, runTests } from '../shared/request.js'
Object.assign(process.env, {
  NODE_ENV: 'development',
  AI_PROVIDER: 'openai',
  OPENAI_API_KEY: '',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_KEY: randomBytes(32).toString('hex'),
})
const { createApp } = await import('../server/app.js')
const { connect, Workspace } = await import('../server/database.js')
const { execute, publicIP, destination } = await import('../server/engine.js')
const { context } = await import('../server/ai.js')
const { server, io } = createApp()
const echo = http.createServer(async (req, res) => {
  if (req.url === '/bytes') return res.end(Buffer.from([0xff, 0xfa]))
  if (req.url === '/zip') return res.writeHead(200, { 'Content-Encoding': 'gzip' }).end(gzipSync('decoded'))
  if (req.url === '/compressed-limit')
    return res.writeHead(200, { 'Content-Encoding': 'gzip' }).end(gzipSync('x'.repeat(2100000)))
  if (req.url === '/next') return res.writeHead(303, { location: '/check' }).end()
  if (req.url === '/slow') return setTimeout(() => res.end('late'), 500)
  if (req.url === '/redirect') return res.writeHead(302, { location: 'http://localhost:9999/' }).end()
  if (req.url === '/large') return res.end('x'.repeat(2100000))
  let body = ''
  for await (const part of req) body += part
  if (req.url.startsWith('/check'))
    return res
      .writeHead(200, { 'X-Method': req.method })
      .end(JSON.stringify({ headers: req.headers, body, url: req.url }))
  res.writeHead(422, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ url: req.url, body, auth: req.headers.authorization }))
})
let db, base, local
before(async () => {
  db = await localMongo()
  await connect(db.getUri('tests'))
  server.listen(0, '127.0.0.1')
  echo.listen(0, '127.0.0.1')
  await Promise.all([once(server, 'listening'), once(echo, 'listening')])
  base = 'http://127.0.0.1:' + server.address().port
  process.env.LOCAL_TEST_PORT = String(echo.address().port)
  local = 'http://127.0.0.1:' + echo.address().port
})
after(async () => {
  io.close()
  server.close()
  echo.close()
  await mongoose.disconnect()
  await db?.stop()
})
function browser() {
  const state = {
    async call(path, method = 'GET', body, status = 200) {
      const res = await fetch(base + '/api/' + path, {
        method,
        headers: { Cookie: state.cookie || '', 'X-APIForge': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (res.headers.has('set-cookie')) state.cookie = res.headers.get('set-cookie').split(';')[0]
      const result = res.status === 204 ? null : await res.json()
      assert.equal(res.status, status, result?.error || path)
      return result
    },
  }
  return state
}
test('public addresses, mixed DNS, mapped IPv6, redirects and cancellation', async () => {
  for (const ip of [
    '::',
    '::1',
    '::ffff:127.0.0.1',
    'fc00::1',
    '169.254.169.254',
    '10.0.0.1',
    '100.64.3.1',
    '2001:db8::1',
    '192.168.1.1',
    '127.0.0.1',
  ])
    assert.ok(!publicIP(ip), ip)
  assert.ok(publicIP('8.8.8.8') && publicIP('2606:4700:4700::1111'))
  await assert.rejects(
    destination(new URL('https://example.org'), async () => [
      { address: '8.8.8.8' },
      { address: '192.168.1.1' },
    ]),
    /blocked/,
  )
  await assert.rejects(execute(draft({ url: 'file:///etc' })), /HTTP/)
  await assert.rejects(execute(draft({ url: local + '/redirect' })), /blocked/)
  assert.equal((await execute(draft({ url: local + '/redirect', follow: false }))).status, 302)
  await assert.rejects(execute(draft({ url: local + '/slow', timeout: 100 })), /timed out/)
  await assert.rejects(execute(draft({ url: local + '/slow' }), AbortSignal.timeout(20)), /canceled/)
  await assert.rejects(execute(draft({ url: local + '/large' })), /2 MiB/)
})
test('request body encoding and structured assertions', async () => {
  const r = await execute(
    draft({ method: 'POST', url: local, bodyType: 'multipart', fields: [row('foo', 'example')] }),
  )
  assert.match(JSON.parse(r.body).body, /example/)
  const tests = ['status', 'time', 'contains', 'exists', 'equals', 'type', 'header', 'content'].map(
    (kind, i) => ({
      kind,
      path: ['', '', '', 'url', 'url', 'url', 'content-type', ''][i],
      value: ['422', '10000', 'url', '', '/', 'string', '', 'json'][i],
    }),
  )
  assert.ok(runTests(tests, r).every((t) => t.pass))
})
test('seven HTTP methods, auth modes, query, content, files and redirects reach the fixture', async () => {
  const call = (opts) => execute(draft({ url: local + '/check', ...opts }))
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) {
    const result = await call({ method, headers: [row('X-Client', 'forge')] })
    assert.equal(result.headers['x-method'], method)
    if (method === 'HEAD') assert.equal(result.body, '')
    else assert.equal(JSON.parse(result.body).headers['x-client'], 'forge')
  }
  const inspect = async (opts) => JSON.parse((await call(opts)).body)
  assert.equal(
    (await inspect({ auth: { type: 'basic', username: 'a', password: 'b' } })).headers.authorization,
    'Basic YTpi',
  )
  const key = { type: 'apikey', key: 'x-token', value: 'a b' }
  assert.equal((await inspect({ auth: key })).headers['x-token'], 'a b')
  assert.equal((await inspect({ auth: { ...key, in: 'query' } })).url, '/check?x-token=a+b')
  const post = { method: 'POST', body: '{"ok":true}', bodyType: 'json' }
  assert.equal((await inspect(post)).body, post.body)
  assert.equal((await inspect({ ...post, bodyType: 'text', body: 'plain' })).body, 'plain')
  const fields = [{ ...row('file', Buffer.from('sample').toString('base64')), file: 'sample.txt' }]
  assert.match(
    (await inspect({ ...post, bodyType: 'multipart', fields })).body,
    /filename="sample.txt"[\s\S]*sample/,
  )
  const redirected = await call({ ...post, url: local + '/next' })
  assert.equal(redirected.headers['x-method'], 'GET')
  assert.equal(JSON.parse(redirected.body).body, '')
  assert.equal((await call({ url: local + '/zip' })).body, 'decoded')
  await assert.rejects(call({ url: local + '/compressed-limit' }), { status: 413 })
  const binary = await call({ url: local + '/bytes' })
  assert.ok(binary.binary)
  assert.deepEqual(Buffer.from(binary.body, 'base64'), Buffer.from([0xff, 0xfa]))
  await assert.rejects(call({ ...post, body: 'invalid' }), /Invalid JSON/)
})

test('dashboard, activity, private filtered history, origin checks and revisions', async () => {
  const user = browser(),
    outsider = browser()
  await user.call('auth/guest', 'POST')
  await outsider.call('auth/guest', 'POST')
  const [{ id }] = await user.call('workspaces')
  const path = 'workspaces/' + id
  await outsider.call(path + '/overview', 'GET', undefined, 404)
  await browser().call(path + '/execute', 'POST', { request: draft({ url: local }) }, 401)
  for (const source of [{ Origin: 'https://example.invalid', 'X-APIForge': '1' }, {}]) {
    const result = await fetch(base + '/api/' + path + '/change', {
      method: 'POST',
      headers: { Cookie: user.cookie, ...source },
    })
    assert.equal(result.status, 403)
  }
  const info = await user.call(path + '/overview')
  const ws = await user.call(path)
  assert.equal(info.requests, ws.nodes.filter((n) => n.kind === 'request').length)
  assert.equal(
    info.collections.reduce((a, b) => a + b.requests, 0),
    info.requests,
  )
  assert.equal(info.executions, 0)
  assert.doesNotMatch(JSON.stringify(info), /jsonplaceholder\.typicode\.com|base_url/)
  const edit = {
    resource: 'tree',
    action: 'add',
    kind: 'collection',
    name: 'Demo',
    base: info.revision,
    summaryOnly: true,
  }
  const result = await user.call(path + '/change', 'POST', edit)
  assert.equal(result.workspace, undefined)
  await user.call(path + '/change', 'POST', edit, 409)
  await user.call(path + '/execute', 'POST', {
    request: draft({
      name: 'Lookup [test]',
      url: local + '/check',
      auth: { type: 'bearer', token: 'secret-demo' },
    }),
  })
  const after = await user.call(path + '/overview')
  assert.equal(after.executions, 1)
  assert.equal(after.activity[0].subject, 'Demo')
  assert.equal(after.activity.length, info.activity.length + 1)
  assert.doesNotMatch(JSON.stringify(after), /secret-demo|authorization/)
  const rowId = after.recent[0]._id
  const history = path + '/history'
  assert.equal((await user.call(history + '?q=%5Btest%5D&status=2&method=GET&from=2020-01-01')).length, 1)
  assert.equal((await user.call(history + '?until=2020-01-01')).length, 0)
  await user.call(history + '?status=abc', 'GET', undefined, 400)
  await outsider.call(history + '/' + rowId, 'GET', undefined, 404)
  assert.doesNotMatch(JSON.stringify(await user.call(history + '/' + rowId)), /secret-demo/)
  await user.call(history + '/' + rowId, 'DELETE', {}, 204)
  assert.equal((await user.call(history)).length, 0)
})
test('sessions, invitation, socket isolation, revisions, encrypted variables, history and response persistence', async (t) => {
  const a = browser(),
    b = browser()
  await a.call('workspaces', 'GET', undefined, 401)
  const login = { name: 'Owner', email: 'test@example.com', password: 'testing123' }
  await a.call('auth/register', 'POST', login)
  await b.call('auth/register', 'POST', { ...login, email: 'team@example.com' })
  const ws = await a.call('workspaces', 'POST', { team: true, name: 'Test' }, 201)
  const path = 'workspaces/' + ws.id
  await b.call(path, 'GET', undefined, 404)
  const sock = client(base, { extraHeaders: { Cookie: a.cookie }, transports: ['websocket'] })
  t.after(() => sock.disconnect())
  await once(sock, 'connect')
  sock.emit('join', ws.id)
  const [members] = await once(sock, 'presence', { signal: AbortSignal.timeout(3000) })
  assert.equal(members.length, 1)
  const member = { resource: 'member', email: 'team@example.com', role: 'Viewer', base: 0 }
  await a.call(path + '/change', 'POST', member)
  const tree = { resource: 'tree', action: 'add', kind: 'collection', name: 'Demo', base: 1 }
  await b.call(path + '/change', 'POST', tree, 403)
  await a.call(path + '/change', 'POST', { ...member, role: 'Editor', base: 1 })
  await b.call(path + '/change', 'POST', { ...tree, base: 2 })
  await a.call(path + '/change', 'POST', { ...tree, base: 2 }, 409)
  const { target, workspace } = await a.call(path + '/change', 'POST', {
    resource: 'environment',
    name: 'dev',
    variables: [{ key: 'secret', value: 'hidden-value', sensitive: true }],
    base: 3,
  })
  assert.ok(!JSON.stringify(workspace).includes('hidden-value'))
  assert.ok(!JSON.stringify(await Workspace.findById(ws.id)).includes('hidden-value'))
  const request = draft({
    url: local,
    method: 'POST',
    params: [row('q', 'A B')],
    bodyType: 'urlencoded',
    fields: [row('a', 'b')],
    auth: { type: 'bearer', token: '{{secret}}' },
  })
  const response = await a.call(path + '/execute', 'POST', { request, environment: target })
  assert.equal(response.status, 422)
  assert.deepEqual(JSON.parse(response.body), { auth: 'Bearer hidden-value', body: 'a=b', url: '/?q=A+B' })
  const history = await a.call(path + '/history')
  assert.equal(history.length, 1)
  assert.ok(!JSON.stringify(history).includes('hidden-value'))
  assert.ok(!context(request, response, await Workspace.findById(ws.id)).includes('hidden-value'))
  const saved = await a.call(path + '/saved', 'POST', { request, response, name: 'Result' }, 201)
  await b.call(path + '/saved/' + saved.id, 'GET', undefined, 404)
  assert.equal((await a.call(path + '/saved/' + saved.id)).response.body, response.body)
  await a.call(path + '/ai', 'POST', { request, response, action: 'tests' }, 503)
  await a.call('auth/logout', 'POST', {}, 204)
  await a.call(path, 'GET', undefined, 401)
  await a.call('auth/login', 'POST', login)
  await a.call(path, 'DELETE', { base: 4 }, 204)
})

test('two clients receive invitation, edits, editing presence and immediate access revocation', async (t) => {
  const a = browser()
  const b = browser()
  const password = 'test-password'
  await a.call('auth/register', 'POST', { name: 'Admin', email: 'admin@example.org', password })
  const email = 'member@example.org'
  const person = await b.call('auth/register', 'POST', { name: 'Team', email, password })
  const { id } = await a.call('workspaces', 'POST', { team: true, name: 'Live team' }, 201)
  const path = 'workspaces/' + id
  const change = (agent, body) => agent.call(path + '/change', 'POST', body)
  const event = (socket, key) => once(socket, key, { signal: AbortSignal.timeout(4000) })
  const [owner, editor] = [a, b].map(({ cookie }) => {
    const socket = client(base, { extraHeaders: { Cookie: cookie }, transports: ['websocket'] })
    t.after(() => socket.disconnect())
    return socket
  })
  await Promise.all([event(owner, 'connect'), event(editor, 'connect')])
  const first = event(owner, 'presence')
  owner.emit('join', id)
  assert.equal((await first)[0].length, 1)
  const invite = event(editor, 'invited')
  await change(a, { base: 0, resource: 'member', email, role: 'Editor' })
  await invite
  const joined = event(owner, 'presence')
  editor.emit('join', id)
  assert.equal((await joined)[0].length, 2)
  const updated = event(owner, 'changed')
  const add = { resource: 'tree', action: 'add' }
  const folder = await change(b, { ...add, base: 1, name: 'Examples', kind: 'collection' })
  assert.equal((await updated)[0].user, person.id)
  const request = await change(b, {
    ...add,
    base: 2,
    name: 'Lookup',
    kind: 'request',
    parent: folder.target,
    config: draft(),
  })
  const editing = event(owner, 'presence')
  editor.emit('editing', request.target)
  assert.ok((await editing)[0].some((m) => m.id === person.id && m.editing === request.target))
  const revoked = event(editor, 'revoked')
  const left = event(owner, 'presence')
  await change(a, { base: 3, resource: 'member', email, remove: true })
  assert.equal((await revoked)[0], id)
  assert.equal((await left)[0].length, 1)
  assert.equal(io.sockets.adapter.rooms.get(id).has(editor.id), false)
  await b.call(path, 'GET', undefined, 404)
})

test('guest registration preserves the library and invalidates the earlier session and socket', async (t) => {
  const user = browser()
  const guest = await user.call('auth/guest', 'POST')
  const stale = browser()
  stale.cookie = user.cookie
  const [workspace] = await user.call('workspaces')
  const connection = client(base, { extraHeaders: { Cookie: stale.cookie }, transports: ['websocket'] })
  t.after(() => connection.disconnect())
  await once(connection, 'connect', { signal: AbortSignal.timeout(4000) })
  const ended = once(connection, 'disconnect', { signal: AbortSignal.timeout(4000) })
  const login = { name: 'Example', email: 'converted@example.org', password: 'temporary-pass' }
  const registered = await user.call('auth/register', 'POST', login)
  assert.equal((await ended)[0], 'io server disconnect')
  assert.equal(registered.id, guest.id)
  assert.equal(registered.guest, false)
  await stale.call('workspaces', 'GET', undefined, 401)
  const workspaces = await user.call('workspaces')
  assert.equal(workspaces.length, 1)
  assert.equal(workspaces[0].id, workspace.id)
  const updated = await user.call('auth/me', 'PATCH', { name: 'Updated' })
  assert.equal(updated.name, 'Updated')
  await user.call('auth/logout', 'POST', {}, 204)
  await user.call('auth/login', 'POST', login)
  assert.equal((await user.call('auth/me')).name, 'Updated')
})

test('password changes verify the current password and invalidate other browser sessions', async () => {
  const a = browser(),
    b = browser()
  const login = { name: 'Developer', email: 'profile@example.net', password: 'temporary-password' }
  await a.call('auth/register', 'POST', login)
  await b.call('auth/login', 'POST', login)
  const edit = { name: 'Updated', current: login.password, password: 'replacement-password' }
  await a.call('auth/me', 'PATCH', { ...edit, current: 'invalid-password' }, 403)
  assert.equal((await a.call('auth/me', 'PATCH', edit)).name, 'Updated')
  await b.call('workspaces', 'GET', undefined, 401)
  await b.call('auth/login', 'POST', login, 401)
  const result = await b.call('auth/login', 'POST', { email: login.email, password: edit.password })
  assert.equal(result.name, 'Updated')
  assert.equal((await a.call('workspaces')).length, 1)
  const changeEmail = { name: 'Updated', email: 'new-address@example.test' }
  await a.call('auth/me', 'PATCH', changeEmail, 403)
  await a.call('auth/me', 'PATCH', { ...changeEmail, current: edit.password })
  await b.call('workspaces', 'GET', undefined, 401)
  await b.call('auth/login', 'POST', { email: changeEmail.email, password: edit.password })
})
