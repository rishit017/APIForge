import { lookup } from 'node:dns/promises'
import { isUtf8 } from 'node:buffer'
import { gunzip, brotliDecompress, inflate } from 'node:zlib'
import { promisify } from 'node:util'
import http from 'node:http'
import https from 'node:https'
import ipaddr from 'ipaddr.js'
import { check, development } from './config.js'
import { runTests } from '../shared/request.js'

const MAX_BODY = 1024 * 1024
const MAX_RESPONSE = 2 * MAX_BODY
const decompress = new Map([
  ['gzip', promisify(gunzip)],
  ['br', promisify(brotliDecompress)],
  ['deflate', promisify(inflate)],
])
const forbidden =
  /^(?:host|content-length|transfer-encoding|connection|keep-alive|upgrade|expect|trailer|te|via|forwarded|proxy-.*|x-forwarded-.*|accept-encoding)$/i
const enabled = (rows) => rows.filter((r) => r.enabled && r.key)
const bad = (message, status = 400) => check(false, message, status)
const allowedV6 = ipaddr.parseCIDR('2000::/3')
const specialV6 = ['2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20'].map((cidr) =>
  ipaddr.parseCIDR(cidr),
)
export function publicIP(address) {
  if (!ipaddr.isValid(address)) return false
  const ip = ipaddr.parse(address)
  if (ip.range() !== 'unicast') return false
  if (ip.kind() === 'ipv6') return ip.match(allowedV6) && !specialV6.some((cidr) => ip.match(cidr))
  return !['192.0.0.0/24', '192.88.99.0/24', '168.63.129.16/32'].some((cidr) =>
    ip.match(ipaddr.parseCIDR(cidr)),
  )
}

function parseUrl(input, base) {
  let url
  try {
    url = new URL(input, base)
  } catch {
    bad('Invalid URL. Include http:// or https:// and a hostname.')
  }
  check(
    ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password,
    'Use HTTP or HTTPS without embedded credentials.',
  )
  check(url.href.length <= 16384, 'The URL is too long.')
  return url
}
export async function destination(url, resolveHost = lookup) {
  const host = url.hostname
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
    .toLowerCase()
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80))
  const local = Number(process.env.LOCAL_TEST_PORT)
  if (
    development &&
    local >= 1024 &&
    local <= 65535 &&
    local !== 5173 &&
    local !== Number(process.env.PORT || 4100) &&
    url.protocol === 'http:' &&
    host === '127.0.0.1' &&
    port === local
  )
    return { address: host, family: 4 }
  check(
    !/(^|\.)(localhost|local|internal|home\.arpa|metadata\.google|instance-data)$/.test(host),
    'Local and metadata destinations are blocked.',
    403,
  )
  check(port > 0, 'Invalid port.')
  const addresses = ipaddr.isValid(host)
    ? [{ address: host, family: ipaddr.parse(host).kind() === 'ipv4' ? 4 : 6 }]
    : await resolveHost(host, { all: true, verbatim: false })
  check(
    addresses.length && addresses.every((a) => publicIP(a.address)),
    'Private, reserved and metadata addresses are blocked.',
    403,
  )
  return addresses.find((a) => a.family === 4) || addresses[0]
}

function header(headers, key, value) {
  check(!forbidden.test(key), 'This connection header is managed by APIForge.')
  try {
    http.validateHeaderName(key)
    http.validateHeaderValue(key, value)
  } catch {
    bad('Invalid header name or value.')
  }
  headers[key.toLowerCase()] = value
}

async function prepare(r) {
  const url = parseUrl(r.url)
  const headers = Object.create(null)
  headers['accept-encoding'] = 'identity'
  for (const pair of enabled(r.params)) url.searchParams.append(pair.key, pair.value)
  for (const pair of enabled(r.headers)) header(headers, pair.key, pair.value)
  headers['user-agent'] ??= 'APIForge/1.0'
  const auth = r.auth
  if (auth.type === 'bearer') {
    check(auth.token?.trim(), 'Provide a Bearer token or choose No Authentication.')
    header(headers, 'authorization', 'Bearer ' + auth.token)
  }
  if (auth.type === 'basic')
    header(
      headers,
      'authorization',
      'Basic ' + Buffer.from(auth.username + ':' + auth.password).toString('base64'),
    )
  if (auth.type === 'apikey') {
    check(auth.key && auth.value, 'Provide an API key name and value.')
    if (auth.in === 'query') url.searchParams.set(auth.key, auth.value)
    else header(headers, auth.key, auth.value)
  }
  check(url.href.length <= 16384, 'Query parameters exceed the URL size limit.')
  let body
  if (r.bodyType !== 'none') {
    check(!['GET', 'HEAD'].includes(r.method), 'Select No body for GET and HEAD requests.')
    if (r.bodyType === 'json' || r.bodyType === 'text') {
      if (r.bodyType === 'json') {
        try {
          JSON.parse(r.body)
        } catch {
          bad('Invalid JSON request body.')
        }
      }
      headers['content-type'] ??= r.bodyType === 'json' ? 'application/json' : 'text/plain'
      body = Buffer.from(r.body)
    } else if (r.bodyType === 'urlencoded') {
      headers['content-type'] ??= 'application/x-www-form-urlencoded'
      body = Buffer.from(new URLSearchParams(enabled(r.fields).map((r) => [r.key, r.value])).toString())
    } else {
      const form = new FormData()
      for (const row of enabled(r.fields)) {
        if (row.file) form.append(row.key, new Blob([Buffer.from(row.value, 'base64')]), row.file)
        else form.append(row.key, row.value)
      }
      const payload = new Response(form)
      headers['content-type'] = payload.headers.get('content-type')
      body = Buffer.from(await payload.arrayBuffer())
    }
    check(body.length <= MAX_BODY, 'Request body exceeds 1 MiB.', 413)
    headers['content-length'] = String(body.length)
  }
  check(Buffer.byteLength(JSON.stringify(headers)) <= 32768, 'Request headers exceed 32 KiB.', 413)
  return { url, headers, body }
}

async function oneHop(url, method, headers, body, signal) {
  const pinned = await destination(url)
  signal.throwIfAborted()
  const client = url.protocol === 'https:' ? https : http
  // Use the validated IP for this socket, preserving the original HTTP Host and TLS name.
  return new Promise((resolve, reject) => {
    const req = client.request(
      url,
      {
        method,
        headers,
        signal,
        agent: false,
        family: pinned.family,
        autoSelectFamily: false,
        lookup: (_host, _opts, done) => done(null, pinned.address, pinned.family),
        maxHeaderSize: 32768,
      },
      (res) => {
        const chunks = []
        let size = 0
        res.on('error', reject)
        res.on('data', (chunk) => {
          size += chunk.length
          if (size > MAX_RESPONSE) {
            reject(Object.assign(new Error('Response exceeds 2 MiB.'), { expose: true, status: 413 }))
            res.destroy()
          } else chunks.push(chunk)
        })
        res.on('end', async () => {
          let bytes = Buffer.concat(chunks)
          const encoding = res.headers['content-encoding']?.toLowerCase()
          const decode = decompress.get(encoding)
          if (decode && size) {
            try {
              bytes = await decode(bytes, { maxOutputLength: MAX_RESPONSE })
            } catch (err) {
              const oversized = err.code === 'ERR_BUFFER_TOO_LARGE'
              return reject(
                Object.assign(
                  new Error(oversized ? 'Decoded response exceeds 2 MiB.' : 'Invalid compressed response.'),
                  { expose: true, status: oversized ? 413 : 502 },
                ),
              )
            }
          }
          const binary =
            bytes.includes(0) || !isUtf8(bytes) || !!(encoding && encoding !== 'identity' && !decode)
          resolve({
            status: res.statusCode,
            statusText: res.statusMessage,
            headers: res.headers,
            size,
            binary,
            body: bytes.toString(binary ? 'base64' : 'utf8'),
          })
        })
      },
    )
    req.on('error', reject)
    req.end(body)
  })
}

export async function execute(r, cancel = new AbortController().signal) {
  const start = performance.now()
  const timeout = AbortSignal.timeout(r.timeout)
  const signal = AbortSignal.any([cancel, timeout])
  async function send() {
    let { url, headers, body } = await prepare(r)
    let method = r.method
    for (let hops = 0; hops <= 5; hops++) {
      const response = await oneHop(url, method, headers, body, signal)
      const {
        status,
        headers: { location },
      } = response
      if (!r.follow || !location || ![301, 302, 303, 307, 308].includes(status)) {
        response.duration = Math.round(performance.now() - start)
        response.results = runTests(r.tests, response)
        return response
      }
      const next = parseUrl(location, url)
      if ((status === 303 && method !== 'HEAD') || ([301, 302].includes(status) && method === 'POST')) {
        method = 'GET'
        body = undefined
        delete headers['content-type']
        delete headers['content-length']
      }
      if (next.origin !== url.origin) {
        check(
          !body && !(url.protocol === 'https:' && next.protocol === 'http:'),
          'Refusing to forward a body or downgrade TLS across origins.',
        )
        headers = { 'accept-encoding': 'identity' }
      }
      url = next
    }
    bad('Too many redirects (maximum 5).')
  }
  let abort
  try {
    return await Promise.race([
      send(),
      new Promise((_, reject) => {
        abort = () => reject(signal.reason)
        if (signal.aborted) abort()
        else signal.addEventListener('abort', abort, { once: true })
      }),
    ])
  } catch (err) {
    if (timeout.aborted) bad('Request timed out after ' + r.timeout + ' ms.', 504)
    if (cancel.aborted) bad('Request canceled.', 499)
    if (err.expose) throw err
    if (['ENOTFOUND', 'EAI_AGAIN', 'ENODATA'].includes(err.code))
      bad('DNS lookup failed. Check the hostname.', 502)
    if (err.code === 'ECONNREFUSED') bad('The destination refused the connection.', 502)
    if (/CERT|TLS|SSL/.test(err.code)) bad('TLS negotiation or certificate verification failed.', 502)
    bad('Connection failed. The server was unreachable or closed the connection.', 502)
  } finally {
    signal.removeEventListener('abort', abort)
  }
}
