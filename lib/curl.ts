// Reads a `curl` command the way a shell and curl would, without running anything.

// ---------- Shell words ----------

export type Tokens = { ok: true; tokens: string[]; cutAt: string | null } | { ok: false; error: string }

const ANSI: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\u0007', b: '\b', f: '\f', v: '\u000b', e: '\u001b', '\\': '\\', "'": "'", '"': '"', '?': '?' }

/** Reads one `$'…'` string starting just after the opening quote. Returns the text and where the closing quote is. */
function ansiString(src: string, start: number): { text: string; end: number } | null {
  let out = ''
  let bytes: number[] = []
  const flush = () => {
    if (bytes.length === 0) return
    // \xHH runs are bytes of UTF-8 text.
    try { out += decodeURIComponent(bytes.map((b) => `%${b.toString(16).padStart(2, '0')}`).join('')) } catch { out += String.fromCharCode(...bytes) }
    bytes = []
  }
  for (let i = start; i < src.length; i++) {
    const c = src.charAt(i)
    if (c === "'") { flush(); return { text: out, end: i } }
    if (c !== '\\') { flush(); out += c; continue }
    const next = src.charAt(++i)
    const hex = (len: number) => new RegExp(`^[0-9a-fA-F]{1,${len}}`).exec(src.slice(i + 1, i + 1 + len))?.[0] ?? ''
    if (next === 'x') {
      const h = hex(2)
      if (h) { bytes.push(parseInt(h, 16)); i += h.length; continue }
    }
    flush()
    if (next === 'u' || next === 'U') {
      const h = hex(next === 'u' ? 4 : 8)
      if (h) { out += String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff)); i += h.length; continue }
    }
    if (/[0-7]/.test(next)) {
      const oct = /^[0-7]{1,3}/.exec(src.slice(i, i + 3))?.[0] ?? next
      out += String.fromCharCode(parseInt(oct, 8) & 0xff)
      i += oct.length - 1
      continue
    }
    if (next === '') return null
    out += next in ANSI ? ANSI[next] : `\\${next}`
  }
  return null
}

/**
 * Splits a command into words like a POSIX shell: single and double quotes, `$'…'`, backslash escapes
 * and line continuations. Nothing is expanded or executed; `$VAR` stays as written.
 * An unquoted `|`, `;`, `&` or `>` ends the command (the shell would too).
 */
export function tokenize(input: string): Tokens {
  const src = input
  const tokens: string[] = []
  let word = ''
  let open = false
  let cutAt: string | null = null
  const push = () => { if (open) tokens.push(word); word = ''; open = false }

  for (let i = 0; i < src.length; i++) {
    const c = src.charAt(i)
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { push(); continue }
    if (c === '\\') {
      const next = src.charAt(i + 1)
      i++
      if (next === '\n') continue
      if (next === '\r') { if (src.charAt(i + 1) === '\n') i++; continue }
      // Windows cmd copies end a line with ^; a lone trailing backslash is dropped.
      if (next === '') break
      word += next; open = true
      continue
    }
    if (c === "'") {
      const end = src.indexOf("'", i + 1)
      if (end < 0) return { ok: false, error: 'Thiếu dấu nháy đơn \' đóng lại.' }
      word += src.slice(i + 1, end); open = true; i = end
      continue
    }
    if (c === '$' && src.charAt(i + 1) === "'") {
      const read = ansiString(src, i + 2)
      if (!read) return { ok: false, error: 'Thiếu dấu nháy đơn \' đóng lại sau $\'.' }
      word += read.text; open = true; i = read.end
      continue
    }
    if (c === '"') {
      let j = i + 1
      let closed = false
      for (; j < src.length; j++) {
        const d = src.charAt(j)
        if (d === '"') { closed = true; break }
        if (d === '\\') {
          const next = src.charAt(j + 1)
          if (next === '\n') { j++; continue }
          if (next === '\r' && src.charAt(j + 2) === '\n') { j += 2; continue }
          if (next === '"' || next === '\\' || next === '$' || next === '`') { word += next; j++; continue }
        }
        word += d
      }
      if (!closed) return { ok: false, error: 'Thiếu dấu nháy kép " đóng lại.' }
      open = true; i = j
      continue
    }
    if (c === '|' || c === ';' || c === '&' || c === '>' || c === '<') { cutAt = c; break }
    if (c === '#' && !open) {
      // A comment runs to the end of the line.
      const end = src.indexOf('\n', i)
      if (end < 0) break
      i = end
      continue
    }
    word += c; open = true
  }
  push()
  return { ok: true, tokens, cutAt }
}

// ---------- curl options ----------

export type Pair = [name: string, value: string]
export interface FormField { name: string; value: string; file: boolean }
export type CurlBody = { kind: 'none' } | { kind: 'raw'; text: string } | { kind: 'form'; fields: FormField[] }

export interface CurlRequest {
  method: string
  url: string
  /** Headers as they go out, including the ones curl adds for -d, --json, -A, -e and -b. */
  headers: Pair[]
  body: CurlBody
  auth: { user: string; password: string } | null
  insecure: boolean
  location: boolean
  compressed: boolean
  /** Options that were recognised as not affecting the request, or not recognised at all. */
  ignored: string[]
  warnings: string[]
}

export type CurlResult = { ok: true; request: CurlRequest } | { ok: false; error: string }

type Action = 'method' | 'header' | 'data' | 'data-raw' | 'data-urlencode' | 'json' | 'form' | 'form-string' | 'user' | 'cookie' | 'agent' | 'referer' | 'url' | 'skip'
  | 'head' | 'get' | 'insecure' | 'location' | 'compressed' | 'noop'

const WITH_VALUE: Record<string, Action> = {
  '-X': 'method', '--request': 'method', '-H': 'header', '--header': 'header',
  '-d': 'data', '--data': 'data', '--data-ascii': 'data', '--data-binary': 'data', '--data-raw': 'data-raw', '--data-urlencode': 'data-urlencode',
  '--json': 'json', '-F': 'form', '--form': 'form', '--form-string': 'form-string',
  '-u': 'user', '--user': 'user', '-b': 'cookie', '--cookie': 'cookie', '-A': 'agent', '--user-agent': 'agent', '-e': 'referer', '--referer': 'referer', '--url': 'url',
  // Take a value but do not change what is sent.
  '-o': 'skip', '--output': 'skip', '-m': 'skip', '--max-time': 'skip', '--connect-timeout': 'skip', '-x': 'skip', '--proxy': 'skip', '-w': 'skip', '--write-out': 'skip',
  '--retry': 'skip', '--retry-delay': 'skip', '--retry-max-time': 'skip', '-c': 'skip', '--cookie-jar': 'skip', '--cacert': 'skip', '--capath': 'skip', '-E': 'skip', '--cert': 'skip', '--key': 'skip',
  '-T': 'skip', '--upload-file': 'skip', '--resolve': 'skip', '--max-redirs': 'skip', '-D': 'skip', '--dump-header': 'skip', '-K': 'skip', '--config': 'skip',
  '--limit-rate': 'skip', '-r': 'skip', '--range': 'skip', '-C': 'skip', '--continue-at': 'skip', '--interface': 'skip', '--proxy-user': 'skip', '-U': 'skip', '--oauth2-bearer': 'skip',
  '--aws-sigv4': 'skip', '--unix-socket': 'skip', '--connect-to': 'skip', '--ciphers': 'skip', '--tls-max': 'skip', '--cert-type': 'skip', '--key-type': 'skip', '--pass': 'skip',
  '--trace': 'skip', '--trace-ascii': 'skip', '--stderr': 'skip', '-z': 'skip', '--time-cond': 'skip', '--noproxy': 'skip', '--proto': 'skip', '--request-target': 'skip', '--dns-servers': 'skip',
}

const FLAGS: Record<string, Action> = {
  '-I': 'head', '--head': 'head', '-G': 'get', '--get': 'get', '-k': 'insecure', '--insecure': 'insecure', '-L': 'location', '--location': 'location', '--compressed': 'compressed',
  '-s': 'noop', '--silent': 'noop', '-S': 'noop', '--show-error': 'noop', '-v': 'noop', '--verbose': 'noop', '-i': 'noop', '--include': 'noop', '-f': 'noop', '--fail': 'noop',
  '-#': 'noop', '--progress-bar': 'noop', '-N': 'noop', '--no-buffer': 'noop', '-O': 'noop', '--remote-name': 'noop', '-J': 'noop', '--remote-header-name': 'noop',
  '-g': 'noop', '--globoff': 'noop', '-q': 'noop', '--disable': 'noop', '-4': 'noop', '-6': 'noop', '-0': 'noop', '--http1.0': 'noop', '--http1.1': 'noop', '--http2': 'noop', '--http3': 'noop',
  '--tlsv1.2': 'noop', '--tlsv1.3': 'noop', '--no-keepalive': 'noop', '--location-trusted': 'location', '--fail-with-body': 'noop', '--no-progress-meter': 'noop', '--path-as-is': 'noop',
}

/** Options left out without a note: they only change what curl prints. */
const QUIET_FLAGS = ['-s', '--silent', '-S', '--show-error']

const encode = (text: string) => encodeURIComponent(text).replace(/%20/g, '+').replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

export const headerValue = (headers: Pair[], name: string): string | null => {
  const lower = name.toLowerCase()
  for (let i = headers.length - 1; i >= 0; i--) if (headers[i][0].toLowerCase() === lower) return headers[i][1]
  return null
}

function setHeader(headers: Pair[], name: string, value: string) {
  const lower = name.toLowerCase()
  const at = headers.findIndex(([n]) => n.toLowerCase() === lower)
  if (at >= 0) headers[at] = [headers[at][0], value]
  else headers.push([name, value])
}

/** A whole command → the request it would send. Unknown options are set aside, not fatal. */
export function parseCurl(input: string): CurlResult {
  if (!input.trim()) return { ok: false, error: 'Dán một lệnh curl vào để bắt đầu.' }
  const split = tokenize(input)
  if (!split.ok) return split
  let words = split.tokens
  // "$ curl …" pasted from docs, or "sudo curl".
  while (words.length > 0 && (words[0] === '$' || words[0] === 'sudo' || words[0] === 'time')) words = words.slice(1)
  if (words.length === 0 || !/^curl(\.exe)?$/i.test(words[0].replace(/^.*[\\/]/, ''))) return { ok: false, error: 'Lệnh phải bắt đầu bằng “curl”.' }

  const headers: Pair[] = []
  const data: string[] = []
  const fields: FormField[] = []
  const ignored: string[] = []
  const warnings: string[] = []
  const urls: string[] = []
  let method = ''
  let json = false
  let head = false
  let get = false
  let auth: CurlRequest['auth'] = null
  let insecure = false
  let location = false
  let compressed = false
  if (split.cutAt) warnings.push(`Lệnh bị cắt ở dấu “${split.cutAt}” nằm ngoài dấu nháy: shell coi phần sau là lệnh khác. Nếu đó là một phần của URL, hãy bọc URL trong nháy.`)

  const apply = (action: Action, option: string, value: string) => {
    switch (action) {
      case 'method': method = value.toUpperCase(); break
      case 'header': {
        const colon = value.indexOf(':')
        // "Name;" sends the header with an empty value.
        if (colon < 0) { if (value.slice(-1) === ';') headers.push([value.slice(0, -1).trim(), '']); else warnings.push(`Header “${value}” thiếu dấu hai chấm nên bị bỏ qua.`) }
        else if (value.slice(colon + 1).trim() === '') warnings.push(`Header “${value.slice(0, colon)}:” rỗng: curl dùng cách này để gỡ header mặc định, nên không gửi đi.`)
        else headers.push([value.slice(0, colon).trim(), value.slice(colon + 1).trim()])
        break
      }
      case 'data': case 'json':
        if (value.charAt(0) === '@') warnings.push(`${option} ${value}: nội dung nằm trong file “${value.slice(1)}” trên máy bạn, trang này không đọc được nên giữ nguyên chữ “${value}”.`)
        if (action === 'json') json = true
        data.push(value)
        break
      case 'data-raw': data.push(value); break
      case 'data-urlencode': {
        const eq = value.indexOf('=')
        const at = value.indexOf('@')
        if (at >= 0 && (eq < 0 || at < eq)) { warnings.push(`--data-urlencode ${value}: nội dung nằm trong file, trang này không đọc được nên giữ nguyên.`); data.push(value) }
        else if (eq < 0) data.push(encode(value))
        else data.push(eq === 0 ? encode(value.slice(1)) : `${value.slice(0, eq)}=${encode(value.slice(eq + 1))}`)
        break
      }
      case 'form': case 'form-string': {
        const eq = value.indexOf('=')
        if (eq < 0) { warnings.push(`-F “${value}” thiếu dấu = nên bị bỏ qua.`); break }
        const name = value.slice(0, eq)
        let content = value.slice(eq + 1)
        const file = action === 'form' && (content.charAt(0) === '@' || content.charAt(0) === '<')
        if (file) content = content.slice(1)
        // ";type=image/png" and ";filename=x" after the content are curl's, not the value's.
        if (action === 'form') content = content.replace(/;(type|filename|headers)=[^;]*/g, '')
        if (action === 'form' && !file && content.length >= 2 && content.charAt(0) === '"' && content.slice(-1) === '"') content = content.slice(1, -1)
        fields.push({ name, value: content, file })
        break
      }
      case 'user': {
        const colon = value.indexOf(':')
        auth = colon < 0 ? { user: value, password: '' } : { user: value.slice(0, colon), password: value.slice(colon + 1) }
        break
      }
      case 'cookie':
        if (value.indexOf('=') >= 0) setHeader(headers, 'Cookie', value)
        else warnings.push(`-b ${value}: đây là file cookie trên máy bạn, trang này không đọc được nên bỏ qua.`)
        break
      case 'agent': setHeader(headers, 'User-Agent', value); break
      case 'referer': setHeader(headers, 'Referer', value.replace(/;auto$/, '')); break
      case 'url': urls.push(value); break
      case 'skip': ignored.push(`${option} ${value}`); break
      case 'head': head = true; break
      case 'get': get = true; break
      case 'insecure': insecure = true; break
      case 'location': location = true; break
      case 'compressed': compressed = true; break
      case 'noop': if (QUIET_FLAGS.indexOf(option) < 0) ignored.push(option); break
    }
  }

  let onlyUrls = false
  for (let i = 1; i < words.length; i++) {
    const w = words[i]
    if (onlyUrls || w.charAt(0) !== '-' || w === '-') { urls.push(w); continue }
    if (w === '--') { onlyUrls = true; continue }
    if (w.slice(0, 2) === '--') {
      const eq = w.indexOf('=')
      const name = eq > 0 && !(w in WITH_VALUE) ? w.slice(0, eq) : w
      if (name in WITH_VALUE) {
        if (eq > 0 && name !== w) apply(WITH_VALUE[name], name, w.slice(eq + 1))
        else if (i + 1 < words.length) apply(WITH_VALUE[name], name, words[++i])
        else warnings.push(`${name} cần một giá trị đi sau nhưng lệnh đã hết.`)
      } else if (name in FLAGS) apply(FLAGS[name], name, '')
      else ignored.push(w)
      continue
    }
    // Short options can be glued together (-sSL) and carry their value without a space (-XPOST).
    for (let j = 1; j < w.length; j++) {
      const opt = `-${w.charAt(j)}`
      if (opt in WITH_VALUE) {
        const glued = w.slice(j + 1)
        if (glued) apply(WITH_VALUE[opt], opt, glued)
        else if (i + 1 < words.length) apply(WITH_VALUE[opt], opt, words[++i])
        else warnings.push(`${opt} cần một giá trị đi sau nhưng lệnh đã hết.`)
        break
      }
      if (opt in FLAGS) apply(FLAGS[opt], opt, '')
      else ignored.push(opt)
    }
  }

  if (urls.length === 0) return { ok: false, error: 'Chưa thấy URL trong lệnh.' }
  if (urls.length > 1) warnings.push(`Lệnh có ${urls.length} URL; chỉ URL đầu tiên được dùng.`)
  let url = urls[0]
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `http://${url}`

  let body: CurlBody = { kind: 'none' }
  if (fields.length > 0) {
    body = { kind: 'form', fields }
    if (data.length > 0) warnings.push('Lệnh vừa có -F vừa có -d: curl không cho dùng chung, ở đây giữ phần -F.')
  } else if (data.length > 0) {
    const text = json ? data.join('') : data.join('&')
    if (get) {
      const hash = url.indexOf('#')
      const base = hash < 0 ? url : url.slice(0, hash)
      url = `${base}${base.indexOf('?') < 0 ? '?' : '&'}${text}${hash < 0 ? '' : url.slice(hash)}`
    } else {
      body = { kind: 'raw', text }
      if (json) {
        if (headerValue(headers, 'Content-Type') === null) headers.push(['Content-Type', 'application/json'])
        if (headerValue(headers, 'Accept') === null) headers.push(['Accept', 'application/json'])
      } else if (headerValue(headers, 'Content-Type') === null) headers.push(['Content-Type', 'application/x-www-form-urlencoded'])
    }
  }
  // The boundary in a copied multipart header belongs to the old body; every client writes its own.
  if (body.kind === 'form') {
    const at = headers.findIndex(([n]) => n.toLowerCase() === 'content-type')
    if (at >= 0) headers.splice(at, 1)
  }

  if (!method) method = head ? 'HEAD' : body.kind !== 'none' ? 'POST' : 'GET'
  return { ok: true, request: { method, url, headers, body, auth, insecure, location, compressed, ignored, warnings } }
}

// ---------- Looking inside ----------

const decode = (text: string) => { try { return decodeURIComponent(text.replace(/\+/g, ' ')) } catch { return text } }

/** "a=1&b=x%20y" → pairs, decoded for reading. */
export function parsePairs(text: string, separator = '&'): Pair[] {
  return text.split(separator).map((p) => p.trim()).filter((p) => p !== '').map((p): Pair => {
    const eq = p.indexOf('=')
    return eq < 0 ? [decode(p), ''] : [decode(p.slice(0, eq)), decode(p.slice(eq + 1))]
  })
}

export function queryOf(url: string): Pair[] {
  const q = url.indexOf('?')
  if (q < 0) return []
  const hash = url.indexOf('#', q)
  return parsePairs(url.slice(q + 1, hash < 0 ? undefined : hash))
}

export const cookiesOf = (request: CurlRequest): Pair[] => {
  const cookie = headerValue(request.headers, 'Cookie')
  if (cookie === null) return []
  return cookie.split(';').map((p) => p.trim()).filter((p) => p !== '').map((p): Pair => {
    const eq = p.indexOf('=')
    return eq < 0 ? [p, ''] : [p.slice(0, eq), p.slice(eq + 1)]
  })
}

export type BodyView = { kind: 'none' } | { kind: 'json'; pretty: string } | { kind: 'pairs'; pairs: Pair[] } | { kind: 'form'; fields: FormField[] } | { kind: 'text'; text: string }

/** The body the way a person wants to read it. */
export function bodyView(request: CurlRequest): BodyView {
  const { body } = request
  if (body.kind === 'none') return { kind: 'none' }
  if (body.kind === 'form') return { kind: 'form', fields: body.fields }
  const type = (headerValue(request.headers, 'Content-Type') ?? '').toLowerCase()
  const trimmed = body.text.trim()
  if (type.indexOf('json') >= 0 || /^[[{]/.test(trimmed)) {
    try { return { kind: 'json', pretty: JSON.stringify(JSON.parse(trimmed), null, 2) } } catch { /* not JSON after all */ }
  }
  if (type.indexOf('x-www-form-urlencoded') >= 0 && /^[^=&\s]+=/.test(trimmed)) return { kind: 'pairs', pairs: parsePairs(trimmed) }
  return { kind: 'text', text: body.text }
}

// ---------- Hiding secrets ----------

/** Words that mean "secret" wherever they sit in a name (csrftoken, X-Auth-Token, clientSecret). */
const SECRET_ANYWHERE = /token|secret|passw|api[-_]?key|access[-_]?key|private[-_]?key|signature|credential|authorization|session|cookie|csrf|xsrf|jwt|bearer/i
/** Short words that only count as a whole word: "pin" yes, "spin" no. A bare "key" (?key=…) too, but not "Idempotency-Key". */
const SECRET_WORD = /^key$|(^|[^a-z])(auth|sig|sid|pwd|otp|pin|cvv|cvc|pan|card[-_]?number)([^a-z]|$)/i

export const isSecretName = (name: string): boolean => SECRET_ANYWHERE.test(name) || SECRET_WORD.test(name.replace(/([a-z])([A-Z])/g, '$1_$2'))

/** Keeps the first and last few characters so two values can still be told apart: "sk_l***9xYz". */
export function maskValue(value: string): string {
  const chars = Array.from(value)
  if (chars.length === 0) return ''
  if (chars.length <= 8) return '***'
  const keep = chars.length >= 16 ? 4 : 2
  return `${chars.slice(0, keep).join('')}***${chars.slice(-keep).join('')}`
}

/** "Bearer abc…" keeps its scheme word. */
function maskAuthorization(value: string): string {
  const m = /^(\S+)\s+(.+)$/.exec(value)
  return m ? `${m[1]} ${maskValue(m[2])}` : maskValue(value)
}

function maskJson(value: unknown, secret: boolean): unknown {
  if (Array.isArray(value)) return value.map((v) => maskJson(v, secret))
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value)) out[key] = maskJson((value as Record<string, unknown>)[key], secret || isSecretName(key))
    return out
  }
  if (!secret || value === null || typeof value === 'boolean') return value
  return maskValue(String(value))
}

const maskPairsText = (text: string): string => text.split('&').map((p) => {
  const eq = p.indexOf('=')
  return eq > 0 && isSecretName(decode(p.slice(0, eq))) ? `${p.slice(0, eq)}=${maskValue(decode(p.slice(eq + 1)))}` : p
}).join('&')

function maskUrl(url: string): string {
  let out = url.replace(/^([a-z][a-z0-9+.-]*:\/\/[^/@:?#]*):([^/@?#]*)@/i, (_, user: string, pass: string) => `${user}:${maskValue(pass)}@`)
  const q = out.indexOf('?')
  if (q < 0) return out
  const hash = out.indexOf('#', q)
  const end = hash < 0 ? out.length : hash
  out = `${out.slice(0, q + 1)}${maskPairsText(out.slice(q + 1, end))}${out.slice(end)}`
  return out
}

function maskedBody(request: CurlRequest): CurlBody {
  const { body } = request
  if (body.kind === 'none') return body
  if (body.kind === 'form') return { kind: 'form', fields: body.fields.map((f) => (!f.file && isSecretName(f.name) ? { ...f, value: maskValue(f.value) } : f)) }
  const view = bodyView(request)
  if (view.kind === 'json') {
    try {
      const parsed: unknown = JSON.parse(body.text)
      const masked = maskJson(parsed, false)
      // Keep the original spacing when nothing was hidden.
      if (JSON.stringify(masked) === JSON.stringify(parsed)) return body
      return { kind: 'raw', text: /\n/.test(body.text.trim()) ? JSON.stringify(masked, null, 2) : JSON.stringify(masked) }
    } catch { return body }
  }
  if (view.kind === 'pairs') return { kind: 'raw', text: maskPairsText(body.text) }
  return body
}

/** The same request with tokens, cookies, keys and passwords replaced, safe to paste into a ticket. */
export function maskRequest(request: CurlRequest): CurlRequest {
  const headers = request.headers.map(([name, value]): Pair => {
    const lower = name.toLowerCase()
    if (lower === 'authorization' || lower === 'proxy-authorization') return [name, maskAuthorization(value)]
    if (lower === 'cookie') return [name, value.split(';').map((p) => { const eq = p.indexOf('='); return eq < 0 ? p : `${p.slice(0, eq)}=${maskValue(p.slice(eq + 1).trim())}` }).join(';')]
    return isSecretName(name) ? [name, maskValue(value)] : [name, value]
  })
  return {
    ...request,
    url: maskUrl(request.url),
    headers,
    body: maskedBody(request),
    auth: request.auth ? { user: request.auth.user, password: maskValue(request.auth.password) } : null,
  }
}

/** True when masking would change something: there is a secret to hide. */
export function hasSecrets(request: CurlRequest): boolean {
  const masked = maskRequest(request)
  return JSON.stringify([masked.url, masked.headers, masked.body, masked.auth]) !== JSON.stringify([request.url, request.headers, request.body, request.auth])
}
