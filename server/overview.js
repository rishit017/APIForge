import { History, Saved } from './database.js'
import { check } from './config.js'
import { methods } from '../shared/request.js'
import { summary } from './library.js'

// Commit activity with the versioned change. Do not store request data, emails or variable values.
export function recordChange(ws, actor, data, target, previous) {
  const item = ws.nodes.find((n) => n.id === target) || previous
  const verbs = {
    add: 'created',
    import: 'imported',
    save: 'updated',
    duplicate: 'duplicated',
    remove: 'deleted',
    rename: 'renamed',
    move: 'moved',
  }
  let action
  let subject = ''
  if (data.resource === 'tree') {
    action = data.action === 'doc' ? 'edited documentation for' : verbs[data.action] + ' a ' + item.kind
    subject = item.name
  } else if (data.resource === 'environment') {
    action = data.remove
      ? 'deleted an environment'
      : data.id
        ? 'edited an environment'
        : 'created an environment'
  } else if (data.resource === 'member') {
    action = data.remove ? 'removed a member' : previous ? 'changed a member’s role' : 'added a member'
  } else action = 'renamed the workspace'
  ws.activity.unshift({ actor: actor.name, action, subject, at: new Date() })
  if (ws.activity.length > 40) ws.activity.splice(40)
}

export async function overview(ws, scope) {
  const byId = new Map(ws.nodes.map((n) => [n.id, n]))
  const collections = new Map(
    ws.nodes
      .filter((n) => n.kind === 'collection')
      .map((n) => [n.id, { id: n.id, name: n.name, requests: 0, folders: 0 }]),
  )
  let requests = 0
  for (const node of ws.nodes) {
    if (!node.parent) continue
    let root = node
    while (root?.parent) root = byId.get(root.parent)
    const collection = collections.get(root?.id)
    if (!collection) continue
    if (node.kind === 'request') {
      requests++
      collection.requests++
    }
    if (node.kind === 'folder') collection.folders++
  }
  const [recent, executions, saved] = await Promise.all([
    History.find(scope)
      .sort({ createdAt: -1 })
      .select('method url duration status createdAt request.name')
      .limit(6)
      .lean(),
    History.countDocuments({ ...scope, createdAt: { $gte: new Date(Date.now() - 7 * 86400000) } }),
    Saved.find(scope).sort({ createdAt: -1 }).select('name method status').limit(4).lean(),
  ])
  return {
    ...summary(ws, scope.user),
    revision: ws.__v,
    collections: [...collections.values()],
    requests,
    environments: ws.environments.length,
    members: ws.members.length,
    saved,
    environmentList: ws.environments.map(({ id, name }) => ({ id, name })),
    executions,
    recent,
    activity: ws.activity.slice(0, 10),
  }
}

export function historyFilter(scope, query) {
  const filter = { ...scope }
  const { method, status, from, until, q } = query
  if (method) {
    check(methods.includes(method), 'Invalid method.')
    filter.method = method
  }
  if (status) {
    check(
      typeof status === 'string' && /^[1-5]\d{0,2}$/.test(status),
      'Enter a status prefix such as 2 or 404.',
    )
    filter.status = { $gte: +status.padEnd(3, '0'), $lte: +status.padEnd(3, '9') }
  }
  for (const [key, date] of [
    ['$gte', from],
    ['$lt', until],
  ]) {
    if (!date) continue
    check(typeof date === 'string' && Number.isFinite(Date.parse(date)), 'Invalid date filter.')
    filter.createdAt = { ...filter.createdAt, [key]: new Date(date) }
  }
  if (q) {
    check(typeof q === 'string' && q.length <= 150, 'Search is limited to 150 characters.')
    const term = new RegExp(q.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), 'i')
    filter.$or = [{ url: term }, { 'request.name': term }]
  }
  return filter
}
