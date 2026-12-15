export const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
export const authTypes = ['none', 'bearer', 'basic', 'apikey']
export const bodyTypes = ['none', 'json', 'text', 'urlencoded', 'multipart']
export const row = (key = '', value = '', description = '') => ({ key, value, description, enabled: true })
export function draft(data = {}) {
  return {
    name: 'Untitled request',
    method: 'GET',
    url: '',
    params: [],
    headers: [],
    auth: { type: 'none' },
    bodyType: 'none',
    body: '',
    fields: [],
    tests: [],
    timeout: 15000,
    follow: true,
    ...data,
  }
}
export const assertions = {
  status: 'Status code equals',
  time: 'Response time below (ms)',
  contains: 'Body contains',
  exists: 'JSON property exists',
  equals: 'JSON property equals',
  type: 'JSON property type is',
  header: 'Header exists',
  content: 'Content type includes',
}
export const jsonTypes = ['string', 'number', 'boolean', 'array', 'object', 'null']
export const needsPath = (kind) => ['exists', 'equals', 'type', 'header'].includes(kind)
export function validTest(test) {
  if (!test || !Object.hasOwn(assertions, test.kind)) return false
  const { kind, path, value } = test
  if (typeof path !== 'string' || typeof value !== 'string' || path.length > 250 || value.length > 1000)
    return false
  if (needsPath(kind) && !path.trim()) return false
  if (kind === 'status') return /^[1-5]\d\d$/.test(value)
  if (kind === 'time') return Number.isFinite(+value) && +value > 0
  if (kind === 'type') return jsonTypes.includes(value)
  return ['header', 'exists'].includes(kind) || !!value
}
export function runTests(tests, response) {
  let json
  try {
    json = JSON.parse(response.body)
  } catch {
    /* Not JSON */
  }
  return tests.map((test) => {
    if (!validTest(test)) throw new Error('Invalid assertion')
    const { kind, path, value } = test
    const prop = path
      .replace(/^\$\.?/, '')
      .replace(/\[(\d+)\]/g, '.$1')
      .split('.')
      .filter(Boolean)
      .reduce(
        (obj, key) =>
          obj != null && typeof obj === 'object' && Object.hasOwn(obj, key) ? obj[key] : undefined,
        json,
      )
    let expected = value
    if (kind === 'equals') {
      try {
        expected = JSON.parse(value)
      } catch {
        /* Plain string */
      }
    }
    const actual = {
      status: response.status,
      time: response.duration,
      contains: response.body,
      exists: prop,
      equals: prop,
      type: prop === null ? 'null' : Array.isArray(prop) ? 'array' : typeof prop,
      header: Object.hasOwn(response.headers, path.toLowerCase())
        ? response.headers[path.toLowerCase()]
        : undefined,
      content: response.headers['content-type'] || '',
    }[kind]
    let pass
    switch (kind) {
      case 'time':
        pass = actual < +value
        break
      case 'exists':
      case 'header':
        pass = actual !== undefined
        break
      case 'contains':
        pass = actual.includes(value)
        break
      case 'content':
        pass = actual.toLowerCase().includes(value.toLowerCase())
        break
      case 'equals':
        pass = JSON.stringify(actual) === JSON.stringify(expected)
        break
      default:
        pass = String(actual) === value
    }
    const reason =
      kind === 'contains'
        ? 'Text was not found'
        : actual === undefined
          ? 'Property or header missing'
          : 'Received ' + String(JSON.stringify(actual)).slice(0, 150)
    return {
      name: [assertions[kind], path, value].filter(Boolean).join(' '),
      pass,
      reason: pass ? '' : reason,
    }
  })
}

export const sensitiveName =
  /auth|cookie|token|secret|pass(word|wd)?|credential|private|api[-_ ]?key|signature|session|access[-_ ]?key|(^|[-_ ])(key|jwt|sig|code)($|[-_ ])/i
export const variables = /{{\s*([^{}\s]+)\s*}}/g

export function mapRequest(req, fn) {
  const mapRows = (rows) =>
    rows.map((item) =>
      item.enabled && item.key
        ? { ...item, key: fn(item.key), value: item.file ? item.value : fn(item.value) }
        : item,
    )
  return {
    ...req,
    url: fn(req.url),
    headers: mapRows(req.headers),
    params: mapRows(req.params),
    fields: ['multipart', 'urlencoded'].includes(req.bodyType) ? mapRows(req.fields) : [],
    body: ['json', 'text'].includes(req.bodyType) ? fn(req.body) : '',
    auth: Object.fromEntries(Object.entries(req.auth).map(([key, value]) => [key, fn(value)])),
  }
}
export function missingVars(req, env) {
  const keys = new Set(env?.variables.filter((x) => x.enabled && (x.value || x.stored)).map((x) => x.key))
  const missing = new Set()
  mapRequest(req, (value) =>
    value.replace(variables, (match, key) => {
      if (!keys.has(key)) missing.add(key)
      return match
    }),
  )
  return [...missing]
}

export function splitUrl(raw) {
  const [url, ...rest] = raw.split('?')
  const params = [...new URLSearchParams(rest.join('?'))].map(([key, value]) => row(key, value))
  return { url, params }
}
export function fullUrl(req) {
  const query = new URLSearchParams(
    req.params.filter((p) => p.enabled && p.key).map((p) => [p.key, p.value]),
  ).toString()
  return req.url + (query ? (req.url.includes('?') ? '&' : '?') + query : '')
}
