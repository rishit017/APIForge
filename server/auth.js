import { Router } from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import { randomUUID } from 'node:crypto'
import { User } from './database.js'
import { development, production, check, jwtKey, nameOf, aiProvider } from './config.js'
import { createWorkspace } from './library.js'

export const session = 'forge_session'
const cookie = { httpOnly: true, sameSite: 'strict', secure: production, path: '/' }
export const profile = (u) => ({
  id: u.id,
  name: u.name,
  email: u.guest ? '' : u.email,
  guest: !!u.guest,
  ai: !!(aiProvider().key && aiProvider().model),
  provider: aiProvider().name,
})
const emailOf = (value) => {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length < 255, 'Enter a valid email address.')
  return email
}
async function hash(password) {
  check(
    typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72,
    'Choose a password of at least 8 characters and at most 72 bytes.',
  )
  return bcrypt.hash(password, 12)
}
function issue(res, user) {
  const token = jwt.sign({ sub: user.id, v: user.sessionVersion }, jwtKey, {
    expiresIn: '7d',
    issuer: 'apiforge',
    algorithm: 'HS256',
  })
  res.cookie(session, token, { ...cookie, maxAge: 604800000 }).json(profile(user))
}
export async function identify(headers) {
  const token = headers.cookie
    ?.split(/;\s*/)
    .find((pair) => pair.startsWith(session + '='))
    ?.slice(session.length + 1)
  if (!token) return
  let claim
  try {
    claim = jwt.verify(token, jwtKey, { algorithms: ['HS256'], issuer: 'apiforge' })
  } catch {
    return
  }
  return User.findOne({ _id: claim.sub, sessionVersion: claim.v })
}
export async function authenticated(req, res, next) {
  req.user = await identify(req.headers)
  check(req.user, 'Please sign in again.', 401)
  next()
}
export function limit(max, period = 60000) {
  const counts = new Map()
  setInterval(() => {
    for (const [key, c] of counts) if (c.end <= Date.now()) counts.delete(key)
  }, period).unref()
  return (req, res, next) => {
    const key = req.user?.id || req.ip
    let count = counts.get(key)
    if (!count || count.end <= Date.now()) counts.set(key, (count = { end: Date.now() + period, n: 0 }))
    check(++count.n <= max, 'Too many attempts. Please try again shortly.', 429)
    next()
  }
}
export function authRouter(io) {
  const router = Router()
  const gate = limit(24, 5 * 60000)
  router.get('/me', async (req, res) => {
    const user = await identify(req.headers)
    res.json(user ? profile(user) : null)
  })
  if (development)
    router.post('/guest', gate, async (req, res) => {
      const user = await User.create({
        email: randomUUID() + '@guest.invalid',
        name: 'Local Developer',
        guest: true,
      })
      await createWorkspace(user, 'Personal Workspace', false, true)
      issue(res, user)
    })
  router.post('/register', gate, async (req, res) => {
    const { name, email, password } = req.body
    const guest = await identify(req.headers)
    const data = { name: nameOf(name), email: emailOf(email), hash: await hash(password), guest: false }
    const user = guest?.guest ? Object.assign(guest, data) : new User(data)
    if (user === guest) user.sessionVersion++
    await user.save()
    if (user === guest) io.in('user:' + user.id).disconnectSockets()
    else await createWorkspace(user, 'Personal Workspace', false, true)
    issue(res, user)
  })
  router.post('/login', gate, async (req, res) => {
    const { email, password } = req.body
    const user = await User.findOne({ email: emailOf(email), guest: false })
    check(
      user &&
        typeof password === 'string' &&
        Buffer.byteLength(password) <= 72 &&
        (await bcrypt.compare(password, user.hash)),
      'Incorrect email or password.',
      401,
    )
    issue(res, user)
  })
  router.post('/logout', authenticated, async (req, res) => {
    await User.updateOne({ _id: req.user.id }, { $inc: { sessionVersion: 1 } })
    io.in('user:' + req.user.id).disconnectSockets()
    res.clearCookie(session, cookie).sendStatus(204)
  })
  router.patch('/me', authenticated, gate, async (req, res) => {
    const user = req.user
    user.name = nameOf(req.body.name)
    const email = req.body.email === undefined ? user.email : emailOf(req.body.email)
    const rotate = email !== user.email || !!req.body.password
    if (rotate) {
      check(
        !user.guest &&
          typeof req.body.current === 'string' &&
          Buffer.byteLength(req.body.current) <= 72 &&
          (await bcrypt.compare(req.body.current, user.hash)),
        'Current password is incorrect.',
        403,
      )
      user.email = email
      if (req.body.password) user.hash = await hash(req.body.password)
      user.sessionVersion++
    }
    await user.save()
    if (rotate) io.in('user:' + user.id).disconnectSockets()
    issue(res, user)
  })
  return router
}
