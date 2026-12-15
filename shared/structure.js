import { sensitiveName } from './request.js'

// Preserve structure while withholding response values from prompts and example docs.
export function shape(body) {
  let budget = 100
  function visit(v, depth = 0) {
    if (depth > 5 || --budget < 0) return '[truncated]'
    if (Array.isArray(v)) return v.slice(0, 2).map((x) => visit(x, depth + 1))
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v)
          .slice(0, 25)
          .filter(([k]) => !sensitiveName.test(k) && /^[a-zA-Z_][\w-]{0,45}$/.test(k))
          .map(([k, x]) => [k, visit(x, depth + 1)]),
      )
    if (v === null || typeof v === 'boolean') return v
    return '<' + typeof v + '>'
  }
  try {
    return visit(JSON.parse(body))
  } catch {
    return body ? '[non-JSON body withheld]' : null
  }
}
