import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'

Object.assign(process.env, {
  NODE_ENV: 'production',
  APP_ORIGIN: 'https://app.example.test',
  JWT_SECRET: randomBytes(32).toString('hex'),
  ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  LOCAL_TEST_PORT: '8888',
})
const { createApp } = await import('../server/app.js')
const { destination } = await import('../server/engine.js')

test('production disables guest creation and local execution, including with a development port set', async (t) => {
  await assert.rejects(destination(new URL('http://127.0.0.1:8888/')), /blocked/)
  const { server, io } = createApp()
  t.after(() => io.close())
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const guest = await fetch(base + '/api/auth/guest', { method: 'POST', headers: { 'X-APIForge': '1' } })
  assert.equal(guest.status, 404)
  assert.equal((await fetch(base + '/api/workspaces')).status, 401)
  const anonymous = await fetch(base + '/api/auth/me')
  assert.equal(await anonymous.json(), null)
  assert.equal(anonymous.headers.get('cache-control'), 'no-store')
})

test(
  'Express serves the built client on public and protected deep links, with JSON errors under /api',
  {
    skip: existsSync('dist/index.html') ? false : 'Build the frontend first to verify production assets',
  },
  async (t) => {
    const { server, io } = createApp()
    t.after(() => io.close())
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + server.address().port
    const html = readFileSync('dist/index.html', 'utf8')
    for (const path of [
      '/',
      '/features',
      '/docs/requests',
      '/login',
      '/register',
      '/app',
      '/app/workspaces',
      '/app/settings',
      '/app/workspace/example/history',
    ]) {
      const res = await fetch(base + path)
      assert.equal(res.status, 200, path)
      assert.match(res.headers.get('content-type'), /text\/html/)
      assert.equal(await res.text(), html)
    }
    const script = html.match(/src="(\/assets\/[^"]+\.js)"/)[1]
    const asset = await fetch(base + script)
    assert.equal(asset.status, 200)
    assert.match(asset.headers.get('content-type'), /javascript/)
    await asset.arrayBuffer()
    const api = await fetch(base + '/api/not-found')
    assert.equal(api.status, 404)
    assert.match(api.headers.get('content-type'), /application\/json/)
  },
)
