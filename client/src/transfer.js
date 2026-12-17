import { draft, fullUrl, row, splitUrl, methods, sensitiveName } from '../../shared/request.js'
function pairs(list = []) {
  if (!Array.isArray(list)) throw Error('Expected a Postman key/value array.')
  return list
    .filter((p) => p.type !== 'file')
    .map((p) => ({
      ...row(
        String(p.key || ''),
        String(p.value || ''),
        typeof p.description === 'string' ? p.description : '',
      ),
      enabled: !p.disabled,
    }))
}
function auth(raw) {
  const type = raw?.type
  if (!['bearer', 'apikey', 'basic'].includes(type)) return { type: 'none' }
  return { type, ...Object.fromEntries(pairs(raw[type]).map((p) => [p.key, p.value])) }
}
export async function readCollection(file) {
  if (file.size > 5000000) throw Error('Import files under 5 MB.')
  return importPostman(JSON.parse(await file.text()))
}
export function importPostman(json) {
  if (!json.info?.name || !Array.isArray(json.item)) throw Error('Select a Postman Collection v2.1 file.')
  const entries = []
  function visit(item, parent, level, inherited) {
    if (level > 20 || entries.length >= 500) throw Error('Import at most 500 items and 20 levels at a time.')
    const id = String(entries.length)
    const name = item.name || 'Untitled'
    if (item.item) {
      entries.push({ id, parent, name, kind: parent ? 'folder' : 'collection' })
      item.item.forEach((child) => visit(child, id, level + 1, item.auth || inherited))
    } else {
      const r = typeof item.request === 'string' ? { url: item.request } : item.request
      const u = r.url
      const url =
        typeof u === 'string'
          ? u
          : u.raw ||
            (u.protocol || 'https') +
              '://' +
              [u.host].flat().join('.') +
              (u.port ? ':' + u.port : '') +
              '/' +
              [u.path || ''].flat().join('/')
      const body = r.body || {}
      const bodyType =
        {
          raw: body.options?.raw?.language === 'json' ? 'json' : 'text',
          formdata: 'multipart',
          urlencoded: 'urlencoded',
        }[body.mode] || 'none'
      const config = draft({
        ...splitUrl(url),
        ...(u.query ? { params: pairs(u.query) } : {}),
        name,
        method: r.method || 'GET',
        auth: auth(r.auth || inherited),
        headers: pairs(r.header),
        bodyType,
        body: body.raw || '',
        fields: pairs(body.formdata || body.urlencoded),
        tests: r['x-forge-tests'] || [],
      })
      entries.push({ id, parent, name, kind: 'request', config })
    }
  }
  visit({ ...json, name: json.info.name }, null, 0)
  return entries
}
function scrub(value) {
  if (Array.isArray(value)) return value.map(scrub)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, sensitiveName.test(k) ? '' : scrub(v)]),
    )
  return value
}
export function exportPostman(ws, collection) {
  const pairs = (rows) =>
    rows
      .filter((p) => !p.file)
      .map((p) => ({
        key: p.key,
        value: sensitiveName.test(p.key) ? '' : p.value,
        disabled: !p.enabled,
        description: p.description,
      }))
  const children = (id) =>
    ws.nodes
      .filter((n) => n.parent === id)
      .map((n) => {
        const r = n.config
        if (!r) return { name: n.name, item: children(n.id) }
        let body
        if (r.bodyType === 'json') {
          try {
            body = {
              mode: 'raw',
              raw: JSON.stringify(scrub(JSON.parse(r.body)), null, 2),
              options: { raw: { language: 'json' } },
            }
          } catch {}
        } else if (['multipart', 'urlencoded'].includes(r.bodyType)) {
          const mode = r.bodyType === 'multipart' ? 'formdata' : 'urlencoded'
          body = { mode, [mode]: pairs(r.fields) }
        }
        const url = r.url.split(/[?#]/)[0].replace(/^(https?:\/\/)[^/]*@/i, '$1')
        return {
          name: n.name,
          request: {
            method: r.method,
            url: { raw: url, query: pairs(r.params) },
            header: pairs(r.headers),
            body,
            auth: { type: r.auth.type === 'none' ? 'noauth' : r.auth.type },
            'x-forge-tests': r.tests.filter((t) => !sensitiveName.test(t.path)),
          },
        }
      })
  return {
    info: {
      name: collection.name,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: children(collection.id),
  }
}
const quote = (s) => "'" + s.replaceAll("'", "'\\''") + "'"
export function asCurl(r) {
  const args = ['curl', '-X', r.method, quote(fullUrl(r))]
  const headers = r.headers.filter((p) => p.enabled && p.key)
  if (r.bodyType === 'json' && !headers.some((p) => p.key.toLowerCase() === 'content-type'))
    args.push('-H', quote('Content-Type: application/json'))
  if (r.auth.type === 'bearer') args.push('-H', quote('Authorization: Bearer {{token}}'))
  if (r.auth.type === 'basic') args.push('-u', quote('{{username}}:{{password}}'))
  if (r.auth.type === 'apikey' && r.auth.in !== 'query') args.push('-H', quote(r.auth.key + ': {{api_key}}'))
  for (const p of headers)
    args.push('-H', quote(p.key + ': ' + (sensitiveName.test(p.key) ? '{{secret}}' : p.value)))
  if (['json', 'text'].includes(r.bodyType)) args.push('--data-raw', quote(r.body))
  if (r.bodyType === 'urlencoded')
    args.push(
      '-H',
      quote('Content-Type: application/x-www-form-urlencoded'),
      '--data-raw',
      quote(new URLSearchParams(r.fields.filter((p) => p.enabled).map((p) => [p.key, p.value])).toString()),
    )
  if (r.bodyType === 'multipart')
    for (const f of r.fields.filter((p) => p.enabled && !p.file))
      args.push('--form-string', quote(f.key + '=' + f.value))
  if (r.follow) args.push('-L')
  return args.join(' ')
}
export function parseCurl(command) {
  const parts = []
  let buf = '',
    quoteChar = ''
  for (const c of command.replace(/\\\r?\n/g, ' ')) {
    if (quoteChar) {
      if (c === quoteChar) quoteChar = ''
      else buf += c
    } else if (c === "'" || c === '"') quoteChar = c
    else if (/\s/.test(c)) {
      if (buf) parts.push(buf)
      buf = ''
    } else if ('|;&<>$\x60\\'.includes(c)) throw Error('Shell syntax is not supported.')
    else buf += c
  }
  if (quoteChar) throw Error('Unclosed quote.')
  if (buf) parts.push(buf)
  if (parts.shift() !== 'curl') throw Error('Expected a curl command.')
  const r = draft({ name: 'Imported request', follow: false })
  let method
  const next = () => {
    if (!parts.length) throw Error('Missing cURL argument.')
    return parts.shift()
  }
  while (parts.length) {
    const flag = next()
    if (['-X', '--request'].includes(flag)) method = next().toUpperCase()
    else if (['-L', '--location'].includes(flag)) r.follow = true
    else if (['-H', '--header'].includes(flag)) {
      const [key, ...value] = next().split(':')
      r.headers.push(row(key, value.join(':').trim()))
    } else if (['-u', '--user'].includes(flag)) {
      const [username, ...pass] = next().split(':')
      r.auth = { type: 'basic', username, password: pass.join(':') }
    } else if (['-d', '--data', '--data-raw', '--json'].includes(flag)) {
      r.body = next()
      if (r.body.startsWith('@')) throw Error('File access is not supported.')
      r.bodyType = 'text'
      try {
        JSON.parse(r.body)
        r.bodyType = 'json'
      } catch {}
    } else if (['-F', '--form', '--form-string'].includes(flag)) {
      const [key, ...value] = next().split('=')
      if (value[0]?.startsWith('@')) throw Error('File access is not supported.')
      r.bodyType = 'multipart'
      r.fields.push(row(key, value.join('=')))
    } else if (flag === '--url' || !flag.startsWith('-'))
      Object.assign(r, splitUrl(flag === '--url' ? next() : flag))
    else throw Error('Unsupported option ' + flag)
  }
  r.method = method || (r.bodyType !== 'none' ? 'POST' : 'GET')
  if (!methods.includes(r.method) || !r.url) throw Error('Unsupported method or missing URL.')
  return r
}
