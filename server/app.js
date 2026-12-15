import http from 'node:http'
import { resolve } from 'node:path'
import express from 'express'
import { Server } from 'socket.io'
import { origin, development } from './config.js'
import { authRouter } from './auth.js'
import { workspaceRouter } from './routes.js'
import { collaboration } from './realtime.js'

export function createApp() {
  const app = express()
  const server = http.createServer(app)
  const io = new Server(server, {
    maxHttpBufferSize: 8192,
    allowRequest: (req, done) => done(null, !req.headers.origin || req.headers.origin === origin),
  })
  const events = collaboration(io)
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; frame-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'",
    })
    next()
  })
  app.use(
    '/api',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      if (req.headers.origin && req.headers.origin !== origin)
        return res.status(403).json({ error: 'Origin not allowed. Check APP_ORIGIN.' })
      if (!['GET', 'HEAD'].includes(req.method) && req.get('X-APIForge') !== '1')
        return res.status(403).json({ error: 'APIForge client header required.' })
      next()
    },
    express.json({ limit: '6mb', strict: true }),
  )
  app.use('/api/auth', authRouter(io))
  app.use('/api/workspaces', workspaceRouter(events))
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found.' }))
  if (!development) {
    app.use(express.static(resolve('dist')))
    app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')))
  }
  app.use((err, req, res, _next) => {
    if (res.headersSent || res.destroyed) return
    if (err.code === 11000) return res.status(409).json({ error: 'Email already registered.' })
    if (err.name === 'VersionError')
      return res.status(409).json({ error: 'Another edit was saved first. Reload to continue.' })
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Payload exceeds 6 MiB.' })
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON.' })
    if (err.expose && err.status) return res.status(err.status).json({ error: err.message })
    res.status(500).json({ error: 'Unexpected server error. Check your database and configuration.' })
  })
  return { server, io }
}
