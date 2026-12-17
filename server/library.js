import { randomUUID } from 'node:crypto'
import { Workspace, User } from './database.js'
import { config } from './validation.js'
import { check, nameOf, seal, open } from './config.js'
import { draft, row } from '../shared/request.js'

function starter(ws) {
  const add = (name, kind, parent, req) => {
    const id = randomUUID()
    ws.nodes.push({ id, name, kind, parent, config: req && seal(draft({ ...req, name })) })
    return id
  }
  const collection = add('JSONPlaceholder', 'collection')
  const users = add('Users', 'folder', collection)
  const base = 'https://jsonplaceholder.typicode.com'
  add('List users', 'request', users, {
    url: base + '/users',
    params: [row('_page', '1', 'Page number'), row('_limit', '10', 'Users per page')],
    headers: [row('Accept', 'application/json')],
    tests: [
      { kind: 'status', path: '', value: '200' },
      { kind: 'exists', path: '[0].id', value: '' },
    ],
  })
  add('Get user by ID', 'request', users, { url: base + '/users/1' })
  add('Create user', 'request', users, {
    method: 'POST',
    url: base + '/users',
    bodyType: 'json',
    body: '{\n  "name": "Alex",\n  "email": "alex@example.com"\n}',
  })
  add('Update user', 'request', users, {
    method: 'PUT',
    url: base + '/users/1',
    bodyType: 'json',
    body: '{\n  "name": "Alex"\n}',
  })
  add('Delete user', 'request', users, { method: 'DELETE', url: base + '/users/1' })
  for (const type of ['Posts', 'Comments', 'Albums']) {
    const folder = add(type, 'folder', collection)
    const url = base + '/' + type.toLowerCase()
    add('List ' + type.toLowerCase(), 'request', folder, { url })
    add('Get by ID', 'request', folder, { url: url + '/1' })
  }
  const git = add('GitHub API', 'collection')
  add('Public repositories', 'request', git, {
    url: 'https://api.github.com/repositories',
    headers: [row('User-Agent', 'APIForge')],
  })
  const echo = add('HTTPBin', 'collection')
  add('Echo JSON', 'request', echo, {
    url: 'https://httpbin.org/post',
    method: 'POST',
    bodyType: 'json',
    body: '{\n  "message": "Hello"\n}',
  })
  ws.environments.push({ name: 'Development', variables: [{ ...row('base_url', base), sensitive: false }] })
}
export async function createWorkspace(user, name, team, seed = false) {
  const ws = new Workspace({
    name: nameOf(name),
    team: team === true,
    members: [{ user: user.id, role: 'Owner' }],
    activity: [{ actor: user.name, action: 'created the workspace', at: new Date() }],
  })
  if (seed) starter(ws)
  return ws.save()
}
export const summary = (ws, id) => ({
  id: ws.id,
  name: ws.name,
  team: ws.team,
  role: ws.members.find((m) => m.user === id)?.role,
})
export async function snapshot(ws, id) {
  const users = await User.find({ _id: { $in: ws.members.map((m) => m.user) } }).select('name email guest')
  const members = ws.members.map((m) => {
    const user = users.find((u) => u.id === m.user)
    return { id: m.user, role: m.role, name: user?.name, email: user?.guest ? '' : user?.email }
  })
  return {
    ...summary(ws, id),
    revision: ws.__v,
    members,
    nodes: ws.nodes.map((node) => ({
      ...node.toObject(),
      config: node.config ? open(node.config) : undefined,
    })),
    environments: ws.environments.map((env) => ({
      ...env.toObject(),
      variables: env.variables.map((v) => ({
        ...v.toObject(),
        value: v.sensitive ? '' : v.value,
        stored: !!(v.sensitive && v.value),
      })),
    })),
  }
}
function branch(ws, id) {
  const ids = new Set([id])
  for (let i = 0; i < 25; i++) for (const n of ws.nodes) if (ids.has(n.parent)) ids.add(n.id)
  return ws.nodes.filter((n) => ids.has(n.id))
}
function find(ws, id) {
  const n = ws.nodes.find((x) => x.id === id)
  check(n, 'Item no longer exists.', 404)
  return n
}
function parentFor(ws, kind, parent) {
  if (kind === 'collection') return null
  const container = find(ws, parent)
  check(container.kind !== 'request', 'Select a folder or collection.')
  return container.id
}
export function updateTree(ws, data) {
  const { action, id } = data
  if (action === 'add' || action === 'import') {
    const entries = action === 'import' ? data.entries : [data]
    check(
      Array.isArray(entries) && entries.length && entries.length <= 500 && entries[0],
      'Invalid collection.',
    )
    const ids = new Map()
    for (const item of entries) {
      check(['collection', 'folder', 'request'].includes(item?.kind), 'Unknown resource type.')
      const nodeId = randomUUID()
      const name = nameOf(item.name)
      const parent = parentFor(ws, item.kind, action === 'import' ? ids.get(item.parent) : item.parent)
      ws.nodes.push({
        id: nodeId,
        kind: item.kind,
        name,
        parent,
        config: item.kind === 'request' ? seal(config({ ...item.config, name })) : undefined,
      })
      ids.set(item.id, nodeId)
    }
    return ids.get(entries[0].id)
  }
  const node = find(ws, id)
  if (action === 'remove') {
    const removed = new Set(branch(ws, id).map((n) => n.id))
    ws.nodes = ws.nodes.filter((n) => !removed.has(n.id))
    return
  }
  if (action === 'duplicate') {
    const nodes = branch(ws, id)
    const ids = new Map(nodes.map((n) => [n.id, randomUUID()]))
    for (const n of nodes) {
      const name = n.id === id ? n.name.slice(0, 93) + ' copy' : n.name
      ws.nodes.push({
        ...n.toObject(),
        id: ids.get(n.id),
        revision: 1,
        name,
        parent: ids.get(n.parent) || n.parent,
        config: n.config ? seal({ ...open(n.config), name }) : undefined,
      })
    }
    return ids.get(id)
  }
  if (action === 'move') {
    check(
      node.kind !== 'collection' && !branch(ws, id).some((n) => n.id === data.parent),
      'Invalid destination.',
    )
    node.parent = parentFor(ws, node.kind, data.parent)
  } else if (action === 'rename') {
    node.name = nameOf(data.name)
    if (node.config) node.config = seal({ ...open(node.config), name: node.name })
  } else if (action === 'save' || action === 'doc') {
    check(
      node.kind === 'request' && data.revision === node.revision,
      'Request changed elsewhere. Reload or save a copy.',
      409,
    )
    if (action === 'save') {
      const req = config(data.config)
      node.name = req.name
      node.config = seal(req)
    } else {
      check(
        typeof data.doc === 'string' && data.doc.length <= 100000,
        'Documentation is limited to 100,000 characters.',
      )
      node.doc = data.doc
    }
  } else check(false, 'Unknown action.')
  node.revision++
  return id
}
export function updateEnvironment(ws, data) {
  const existing = ws.environments.find((e) => e.id === data.id)
  check(!data.id || existing, 'Environment was removed.', 404)
  if (data.remove) {
    check(existing, 'Select an environment.')
    ws.environments = ws.environments.filter((e) => e !== existing)
    return
  }
  check(Array.isArray(data.variables) && data.variables.length <= 150, 'Maximum 150 variables.')
  const keys = new Set()
  const variables = data.variables.map((v) => {
    check(
      typeof v?.key === 'string' && /^[\w.-]{1,100}$/.test(v.key) && !keys.has(v.key),
      'Variable keys must be unique. Use letters, digits, dots, dashes or underscores.',
    )
    keys.add(v.key)
    check(typeof v.value === 'string' && v.value.length <= 8192, 'Variable value is too long.')
    const previous = existing?.variables.find((p) => p.key === v.key && p.sensitive)
    const sensitive = v.sensitive === true
    if (sensitive && !v.stored) check(v.value.length, 'Enter a value for each sensitive variable.')
    if (v.stored && !v.value)
      check(previous && sensitive, 'Re-enter the secret after renaming or unmasking it.')
    const value = sensitive ? (v.stored && !v.value ? previous.value : seal(v.value)) : v.value
    return { key: v.key, value, sensitive, enabled: v.enabled !== false }
  })
  const env = { name: nameOf(data.name), variables, id: existing?.id || randomUUID() }
  if (existing) Object.assign(existing, env)
  else ws.environments.push(env)
  return env.id
}
export function bounds(ws) {
  check(
    ws.nodes.length <= 1000 &&
      ws.environments.length <= 100 &&
      Buffer.byteLength(JSON.stringify(ws)) < 10 * 1024 * 1024,
    'Workspace limit reached (1,000 items, 100 environments or 10 MiB).',
    413,
  )
  const parents = new Map(ws.nodes.map((n) => [n.id, n.parent]))
  for (const n of ws.nodes) {
    let p = n.parent,
      depth = 0
    while (p) {
      check(++depth <= 20 && parents.has(p), 'Folder depth exceeds 20 or contains an invalid parent.')
      p = parents.get(p)
    }
  }
}
