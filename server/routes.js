import { Router } from 'express'
import { Workspace, History, Saved, User } from './database.js'
import { authenticated, limit } from './auth.js'
import { check, nameOf, seal, open } from './config.js'
import { createWorkspace, summary, snapshot, updateEnvironment, updateTree, bounds } from './library.js'
import { config, historyRequest, resolveRequest } from './validation.js'
import { execute } from './engine.js'
import { assistant } from './ai.js'
import { overview, recordChange, historyFilter } from './overview.js'

function cancellation(res) {
  const controller = new AbortController()
  res.once('close', () => {
    if (!res.writableEnded) controller.abort()
  })
  return controller.signal
}
const owner = (req) => check(req.member.role === 'Owner', 'Only the workspace owner can do that.', 403)
const matchVersion = (req) =>
  check(req.body.base === req.ws.__v, 'Workspace changed. Refresh and try again.', 409)

export function workspaceRouter(events) {
  const router = Router()
  router.use(authenticated)
  router.get('/', async (req, res) => {
    const all = await Workspace.find({ 'members.user': req.user.id })
      .select('name team members updatedAt __v')
      .sort({ createdAt: 1 })
    res.json(
      all.map((ws) => ({
        ...summary(ws, req.user.id),
        updatedAt: ws.updatedAt,
        revision: ws.__v,
        members: ws.members.length,
      })),
    )
  })
  router.post('/', limit(20), async (req, res) => {
    const ws = await createWorkspace(req.user, req.body.name, req.body.team)
    res.status(201).json(summary(ws, req.user.id))
  })
  router.use('/:workspace', async (req, res, next) => {
    const find = Workspace.findOne({ _id: req.params.workspace, 'members.user': req.user.id })
    if (req.path === '/overview') find.select('-nodes.config -nodes.doc -environments.variables')
    else if (/^\/(history|saved)(\/|$)/.test(req.path)) find.select('members')
    else if (['/execute', '/ai'].includes(req.path)) find.select('members environments')
    req.ws = await find
    check(req.ws, 'Workspace unavailable.', 404)
    req.member = req.ws.members.find((m) => m.user === req.user.id)
    req.scope = { workspace: req.ws.id, user: req.user.id }
    next()
  })
  router.get('/:w', async (req, res) => res.json(await snapshot(req.ws, req.user.id)))
  router.get('/:w/overview', async (req, res) => res.json(await overview(req.ws, req.scope)))
  router.delete('/:w', async (req, res) => {
    owner(req)
    matchVersion(req)
    const result = await Workspace.deleteOne({ _id: req.ws.id, __v: req.body.base })
    check(result.deletedCount, 'Workspace changed. Try again.', 409)
    events.revoke(req.ws.id)
    await Promise.all([History, Saved].map((model) => model.deleteMany({ workspace: req.ws.id })))
    res.sendStatus(204)
  })
  router.post('/:w/change', async (req, res) => {
    const { ws, user, body } = req
    check(req.member.role !== 'Viewer', 'Editors or owners only.', 403)
    matchVersion(req)
    let target, removed, invited, previous
    switch (body.resource) {
      case 'tree':
        previous = ws.nodes.find((n) => n.id === body.id)
        target = updateTree(ws, body)
        break
      case 'environment':
        target = updateEnvironment(ws, body)
        break
      case 'workspace':
        owner(req)
        ws.name = nameOf(body.name)
        break
      case 'member': {
        owner(req)
        check(ws.team && !user.guest, 'Register an account and use a team workspace to invite members.')
        check(typeof body.email === 'string', 'Enter a registered email.')
        const person = await User.findOne({ email: body.email.trim().toLowerCase(), guest: false })
        check(person, 'No registered user with that email.', 404)
        check(person.id !== user.id, 'The workspace owner cannot be changed.')
        const member = ws.members.find((m) => m.user === person.id)
        previous = member
        if (body.remove) {
          check(member, 'Member not found.')
          removed = person.id
          ws.members = ws.members.filter((m) => m.user !== person.id)
        } else {
          check(['Editor', 'Viewer'].includes(body.role), 'Select Editor or Viewer.')
          if (member) member.role = body.role
          else {
            ws.members.push({ user: person.id, role: body.role })
            invited = person.id
          }
        }
        break
      }
      default:
        check(false, 'Unknown change.')
    }
    recordChange(ws, user, body, target, previous)
    bounds(ws)
    await ws.save()
    if (removed) events.revoke(ws.id, removed)
    if (invited) events.invited(invited)
    events.changed(ws, user, body.resource)
    if (body.summaryOnly === true) return res.json({ target, revision: ws.__v })
    res.json({ workspace: await snapshot(ws, user.id), target })
  })
  router.post('/:w/execute', limit(60), async (req, res) => {
    const request = config(req.body.request)
    const resolved = resolveRequest(request, req.ws, req.body.environment, req.member)
    const response = await execute(resolved, cancellation(res))
    const template = historyRequest(request)
    await History.create({
      ...req.scope,
      method: request.method,
      url: template.url,
      request: template,
      status: response.status,
      duration: response.duration,
    })
    res.json(response)
  })
  router.get('/:w/history', async (req, res) => {
    res.json(await History.find(historyFilter(req.scope, req.query)).sort({ createdAt: -1 }).limit(500))
  })
  router.get('/:w/history/:id', async (req, res) => {
    const record = await History.findOne({ ...req.scope, _id: req.params.id })
    check(record, 'History entry unavailable.', 404)
    res.json(record)
  })
  router.delete('/:w/history', async (req, res) => {
    await History.deleteMany(req.scope)
    res.sendStatus(204)
  })
  router.delete('/:w/history/:id', async (req, res) => {
    await History.deleteOne({ ...req.scope, _id: req.params.id })
    res.sendStatus(204)
  })
  router.get('/:w/saved', async (req, res) => {
    res.json(await Saved.find(req.scope).select('-payload').sort({ createdAt: -1 }).limit(500))
  })
  router.get('/:w/saved/:id', async (req, res) => {
    const record = await Saved.findOne({ ...req.scope, _id: req.params.id })
    check(record, 'Saved response unavailable.', 404)
    res.json(open(record.payload))
  })
  router.post('/:w/saved', limit(30), async (req, res) => {
    const { name, response } = req.body
    check(
      Number.isInteger(response?.status) &&
        typeof response.body === 'string' &&
        response.body.length <= 3000000,
      'Invalid response.',
    )
    const request = historyRequest(config(req.body.request))
    const saved = await Saved.create({
      ...req.scope,
      name: nameOf(name),
      url: request.url,
      method: request.method,
      status: response.status,
      payload: seal({ request, response }),
    })
    res.status(201).json({ id: saved.id })
  })
  router.patch('/:w/saved/:id', async (req, res) => {
    await Saved.updateOne({ ...req.scope, _id: req.params.id }, { name: nameOf(req.body.name) })
    res.sendStatus(204)
  })
  router.delete('/:w/saved/:id', async (req, res) => {
    await Saved.deleteOne({ ...req.scope, _id: req.params.id })
    res.sendStatus(204)
  })
  router.post('/:w/ai', limit(10), async (req, res) => {
    const { action, request, response } = req.body
    res.json(await assistant(action, config(request), response, req.ws, cancellation(res)))
  })
  return router
}
