import {
  draft,
  methods,
  bodyTypes,
  authTypes,
  validTest,
  sensitiveName,
  mapRequest,
  variables,
} from '../shared/request.js'
import { check, nameOf, open } from './config.js'

function string(val, max = 8192) {
  check(typeof val === 'string' && val.length <= max, 'Invalid or oversized request field.')
  return val
}
function pairs(rows, files = false) {
  check(Array.isArray(rows) && rows.length <= 150, 'Expected at most 150 key/value rows.')
  return rows.map((r) => {
    check(r && typeof r === 'object', 'Invalid parameter.')
    const item = {
      key: string(r.key, 256),
      value: string(r.value, r.file && files ? 1_400_000 : 32768),
      enabled: r.enabled !== false,
      description: string(r.description ?? '', 500),
    }
    if (files && r.file) item.file = string(r.file, 256)
    return item
  })
}
export function config(value) {
  check(value && typeof value === 'object' && !Array.isArray(value), 'A request configuration is required.')
  const r = draft(value)
  check(
    methods.includes(r.method) && bodyTypes.includes(r.bodyType) && authTypes.includes(r.auth?.type),
    'Invalid method, body or authorization type.',
  )
  check(
    Number.isInteger(r.timeout) && r.timeout >= 100 && r.timeout <= 60000,
    'Timeout must be between 100 and 60,000 ms.',
  )
  check(
    Array.isArray(r.tests) && r.tests.length <= 50 && r.tests.every(validTest),
    'Complete the assertion fields first. Maximum 50 tests.',
  )
  const auth = { type: r.auth.type }
  for (const key of {
    none: [],
    bearer: ['token'],
    basic: ['username', 'password'],
    apikey: ['key', 'value', 'in'],
  }[auth.type])
    auth[key] = string(r.auth[key] ?? '')
  return {
    name: nameOf(r.name),
    method: r.method,
    url: string(r.url),
    params: pairs(r.params),
    headers: pairs(r.headers),
    bodyType: r.bodyType,
    body: string(r.body, 1048576),
    fields: pairs(r.fields, r.bodyType === 'multipart'),
    auth,
    tests: r.tests.map(({ kind, path, value }) => ({ kind, path, value })),
    timeout: r.timeout,
    follow: r.follow !== false,
  }
}
export function resolveRequest(request, workspace, environmentId, member) {
  const env = workspace.environments.find((e) => e.id === environmentId)
  check(!environmentId || env, 'Environment was removed.')
  const values = new Map(env?.variables.filter((v) => v.enabled).map((v) => [v.key, v]))
  let expandedBytes = 0
  const resolved = new Map()
  return mapRequest(request, (text) =>
    text.replace(variables, (_, key) => {
      const variable = values.get(key)
      check(variable && variable.value, 'Unresolved variable {{' + key + '}}.')
      check(!variable.sensitive || member.role !== 'Viewer', 'Viewers cannot use shared secrets.', 403)
      if (!resolved.has(key)) resolved.set(key, variable.sensitive ? open(variable.value) : variable.value)
      const val = resolved.get(key)
      check(val, 'Empty variable {{' + key + '}}.')
      expandedBytes += Buffer.byteLength(val)
      check(expandedBytes <= 2 * 1024 * 1024, 'Variable expansion exceeds 2 MiB.', 413)
      return val
    }),
  )
}
// Retain symbolic values and numeric pagination. Other values are omitted.
export function requestSecrets(r) {
  const rawQuery = new URLSearchParams(r.url.split('?')[1]?.split('#')[0])
  const credentials = [
    ...r.headers,
    ...r.params,
    ...r.fields,
    ...Array.from(rawQuery, ([key, value]) => ({ key, value })),
  ]
    .filter((x) => !x.file && sensitiveName.test(x.key))
    .map((x) => x.value)
  return new Set(
    [
      r.auth.username,
      r.auth.token,
      r.auth.password,
      r.auth.value,
      ...credentials,
      ...credentials.map((v) => v.replace(/^(?:Bearer|Basic)\s+/i, '')),
    ].filter((value) => value && !/^{{\s*[\w.-]+\s*}}$/.test(value)),
  )
}

export function historyRequest(r) {
  const secrets = requestSecrets(r)
  const redact = (text) => {
    for (const secret of secrets) text = text.replaceAll(secret, '\0')
    return text.replace(/\0|(?:Bearer\s+|Basic\s+|sk-)[\w.+/=-]+/gi, '[redacted]')
  }
  const clean = (rows) =>
    rows
      .filter((x) => !x.file && !sensitiveName.test(x.key) && !secrets.has(x.key))
      .map((x) => ({
        key: x.key,
        value:
          /^{{[\w.-]+}}$/.test(x.value) ||
          (!secrets.has(x.value) && /^_?(page|limit|offset|size)$/i.test(x.key) && /^\d{1,7}$/.test(x.value))
            ? x.value
            : '',
        enabled: x.enabled,
        description: '',
      }))
  return draft({
    method: r.method,
    name: redact(r.name),
    url: redact(safeEndpoint(r.url)),
    params: clean(r.params),
    headers: clean(r.headers),
    timeout: r.timeout,
    follow: r.follow,
  })
}
export function safeEndpoint(raw) {
  const base = raw.trim().replaceAll('\\', '/').split(/[?#]/)[0]
  const match = base.match(/^(https?:\/\/)([^/]+)(.*)$/i)
  const origin = match ? match[1] + match[2].split('@').at(-1) : ''
  const path = match ? match[3] : base
  return (
    origin +
    path
      .replace(/\/(?:[A-Za-z0-9._~%+=-]{24,}|[^/]*@[^/]*)(?=\/|$)/g, '/[redacted]')
      .replace(
        /(\/(?:(?:access[-_]?|refresh[-_]?)?token|key|password|secret|api[-_]?key|signature|authorization)\/)[^/]+/gi,
        '$1[redacted]',
      )
  )
}
