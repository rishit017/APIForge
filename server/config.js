import dotenv from 'dotenv'
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

dotenv.config({ quiet: true })
const env = process.env
export const development = env.NODE_ENV === 'development'
export const production = env.NODE_ENV === 'production'
if (development && !existsSync('.env') && !env.JWT_SECRET && !env.ENCRYPTION_KEY) {
  const content =
    'JWT_SECRET=' +
    randomBytes(48).toString('hex') +
    '\nENCRYPTION_KEY=' +
    randomBytes(32).toString('hex') +
    '\n'
  writeFileSync('.env', content, { mode: 0o600, flag: 'wx' })
  dotenv.config({ quiet: true })
}
export const port = Number(env.PORT || 4100)
export const origin = new URL(
  env.APP_ORIGIN || (development ? 'http://localhost:5173' : 'http://localhost:' + port),
).origin
export const jwtKey = env.JWT_SECRET
if (
  !jwtKey ||
  jwtKey.length < 32 ||
  !/^[\da-f]{64}$/i.test(env.ENCRYPTION_KEY || '') ||
  jwtKey === env.ENCRYPTION_KEY
)
  throw new Error('Configure a unique JWT_SECRET (32+ characters) and ENCRYPTION_KEY (64 hex characters).')
if (production && !origin.startsWith('https://')) throw new Error('Production APP_ORIGIN must be HTTPS')
const key = Buffer.from(env.ENCRYPTION_KEY, 'hex')
export function seal(value) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}
export function open(value) {
  const buf = Buffer.from(value, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12))
  decipher.setAuthTag(buf.subarray(12, 28))
  return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]))
}
export function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status, expose: true })
}
export function nameOf(value) {
  check(
    typeof value === 'string' && value.trim() && value.trim().length <= 100,
    'Use a name of 1–100 characters.',
  )
  return value.trim()
}
export function aiProvider() {
  const provider = (env.AI_PROVIDER || 'openai').toLowerCase()
  if (provider === 'gemini') return { name: 'Gemini', key: env.GEMINI_API_KEY, model: env.GEMINI_MODEL }
  if (provider === 'openai')
    return { name: 'OpenAI', key: env.OPENAI_API_KEY, model: env.OPENAI_MODEL || 'gpt-4.1-mini' }
  return {}
}
