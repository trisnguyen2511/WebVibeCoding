import { headerValue, type CurlRequest, type FormField, type Pair } from './curl'

// A parsed curl request written out as code. Bodies are kept byte for byte: signed APIs care.

export type CodeLang = 'fetch' | 'axios' | 'python' | 'go' | 'php' | 'java' | 'curl'

export const CODE_LANGS: readonly (readonly [CodeLang, string])[] = [
  ['fetch', 'fetch'], ['axios', 'axios'], ['python', 'Python'], ['go', 'Go'], ['php', 'PHP'], ['java', 'Java'], ['curl', 'curl'],
]

export const LANG_TITLES: Record<CodeLang, string> = {
  fetch: 'JavaScript — fetch', axios: 'JavaScript — axios', python: 'Python — requests', go: 'Go — net/http', php: 'PHP — cURL', java: 'Java 11+ — HttpClient', curl: 'curl gọn lại',
}

export interface Code { code: string; notes: string[] }

// ---------- String literals ----------

const hex = (n: number, len: number) => n.toString(16).padStart(len, '0')

/** Double-quoted, valid in JavaScript, Go and Java alike: only escapes all three read the same way. */
export function quoteDouble(text: string): string {
  let out = '"'
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i)
    const code = text.charCodeAt(i)
    if (c === '"') out += '\\"'
    else if (c === '\\') out += '\\\\'
    else if (c === '\n') out += '\\n'
    else if (c === '\r') out += '\\r'
    else if (c === '\t') out += '\\t'
    else if (code < 0x20 || code === 0x7f || code === 0x2028 || code === 0x2029) out += `\\u${hex(code, 4)}`
    else out += c
  }
  return `${out}"`
}

/** Single-quoted JavaScript. */
export function quoteJs(text: string): string {
  const inner = quoteDouble(text).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")
  return `'${inner}'`
}

/** Single-quoted Python 3. */
export function quotePython(text: string): string {
  let out = "'"
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i)
    const code = text.charCodeAt(i)
    if (c === "'") out += "\\'"
    else if (c === '\\') out += '\\\\'
    else if (c === '\n') out += '\\n'
    else if (c === '\r') out += '\\r'
    else if (c === '\t') out += '\\t'
    else if (code < 0x20 || code === 0x7f) out += `\\x${hex(code, 2)}`
    else out += c
  }
  return `${out}'`
}

/** Single-quoted PHP: nothing is interpreted inside except \\ and \'. */
export const quotePhp = (text: string): string => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

/** One shell word. Plain single quotes when possible; $'…' when the text has line breaks or control characters and must stay on one line. */
export function quoteShell(text: string, oneLine = false): string {
  if (text !== '' && /^[A-Za-z0-9_@%+=:,./-]+$/.test(text)) return text
  if (oneLine && /[\u0000-\u001f\u007f]/.test(text)) {
    let out = "$'"
    for (let i = 0; i < text.length; i++) {
      const c = text.charAt(i)
      const code = text.charCodeAt(i)
      if (c === "'") out += "\\'"
      else if (c === '\\') out += '\\\\'
      else if (c === '\n') out += '\\n'
      else if (c === '\r') out += '\\r'
      else if (c === '\t') out += '\\t'
      else if (code < 0x20 || code === 0x7f) out += `\\x${hex(code, 2)}`
      else out += c
    }
    return `${out}'`
  }
  return `'${text.replace(/'/g, "'\\''")}'`
}

// ---------- Shared ----------

const isAscii = (text: string) => /^[\u0000-\u007f]*$/.test(text)
const fileName = (path: string) => path.replace(/^.*[\\/]/, '') || 'file'
const isForm = (r: CurlRequest): FormField[] | null => (r.body.kind === 'form' ? r.body.fields : null)
const raw = (r: CurlRequest): string | null => (r.body.kind === 'raw' ? r.body.text : null)

/** The body as a JavaScript object literal, only when stringifying it gives back exactly the same bytes. */
function exactJson(r: CurlRequest): string | null {
  const text = raw(r)
  if (text === null || (headerValue(r.headers, 'Content-Type') ?? '').toLowerCase().indexOf('json') < 0) return null
  try {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null || JSON.stringify(parsed) !== text) return null
    // "__proto__" as a literal key would set the prototype instead of a property.
    if (text.indexOf('"__proto__"') >= 0) return null
    return JSON.stringify(parsed, null, 2)
  } catch { return null }
}

const indent = (text: string, pad: string) => text.split('\n').map((line, i) => (i === 0 ? line : pad + line)).join('\n')

function commonNotes(r: CurlRequest, lang: CodeLang): string[] {
  const notes: string[] = []
  if (r.insecure && (lang === 'fetch' || lang === 'axios')) notes.push('-k (bỏ kiểm tra chứng chỉ) không có trong trình duyệt. Với Node, phải cấu hình agent riêng; đoạn code này không làm thay.')
  if (r.insecure && lang === 'java') notes.push('-k: HttpClient cần một SSLContext tự viết để bỏ kiểm tra chứng chỉ; đoạn code này vẫn kiểm tra.')
  if (!r.location && lang !== 'curl' && lang !== 'php' && lang !== 'java') notes.push('curl không tự đi theo chuyển hướng (thiếu -L), còn thư viện này thì có. Thường không sao, nhưng kết quả có thể khác khi server trả 301/302.')
  if (lang !== 'curl' && headerValue(r.headers, 'Accept-Encoding') !== null) notes.push('Lệnh có header Accept-Encoding (trình duyệt hay chép kèm): thư viện có thể nhận về dữ liệu nén mà không tự giải, nhất là br và zstd. Kết quả ra ký tự lạ thì bỏ header này đi.')
  if (isForm(r)?.some((f) => f.file)) notes.push('File trong -F được đọc theo đường dẫn ghi trong lệnh: sửa lại cho đúng chỗ file nằm trên máy chạy code.')
  return notes
}

// ---------- JavaScript ----------

function jsHeaders(headers: Pair[], pad: string): string {
  return `{\n${headers.map(([n, v]) => `${pad}  ${quoteJs(n)}: ${quoteJs(v)},`).join('\n')}\n${pad}}`
}

/** Repeated header names cannot live in an object literal: later ones win, as fetch would do with a plain object. */
function jsHeaderList(r: CurlRequest): Pair[] {
  const out = r.headers.slice()
  if (r.auth) out.push(['Authorization', ''])
  return out
}

function jsForm(fields: FormField[]): string[] {
  const lines = ['const form = new FormData();']
  for (const f of fields) {
    if (f.file) lines.push(`form.append(${quoteJs(f.name)}, await (await import('node:fs')).openAsBlob(${quoteJs(f.value)}), ${quoteJs(fileName(f.value))}); // Node 20+. Trình duyệt: dùng input.files[0]`)
    else lines.push(`form.append(${quoteJs(f.name)}, ${quoteJs(f.value)});`)
  }
  return lines
}

function toFetch(r: CurlRequest): Code {
  const lines: string[] = []
  const form = isForm(r)
  if (form) lines.push(...jsForm(form), '')
  const options: string[] = [`  method: ${quoteJs(r.method)},`]
  const headers = jsHeaderList(r)
  if (headers.length > 0) {
    const body = headers.map(([n, v]) => (n === 'Authorization' && v === '' && r.auth
      ? `    'Authorization': 'Basic ' + btoa(${quoteJs(`${r.auth.user}:${r.auth.password}`)}),`
      : `    ${quoteJs(n)}: ${quoteJs(v)},`)).join('\n')
    options.push(`  headers: {\n${body}\n  },`)
  }
  const json = exactJson(r)
  const text = raw(r)
  if (form) options.push('  body: form,')
  else if (json !== null) options.push(`  body: JSON.stringify(${indent(json, '  ')}),`)
  else if (text !== null) options.push(`  body: ${quoteJs(text)},`)
  lines.push(`const res = await fetch(${quoteJs(r.url)}, {`, ...options, '});', '', 'console.log(res.status);', 'console.log(await res.text());')
  const notes = commonNotes(r, 'fetch')
  if (r.auth && !isAscii(`${r.auth.user}:${r.auth.password}`)) notes.push('btoa() chỉ nhận ký tự Latin-1: tên hoặc mật khẩu có dấu cần mã hoá UTF-8 trước.')
  if (headerValue(r.headers, 'Cookie') !== null || headerValue(r.headers, 'User-Agent') !== null || headerValue(r.headers, 'Referer') !== null) notes.push('Trình duyệt không cho fetch tự đặt Cookie, User-Agent, Referer; chạy bằng Node thì các header này được gửi đúng.')
  return { code: lines.join('\n'), notes }
}

function toAxios(r: CurlRequest): Code {
  const lines: string[] = ["import axios from 'axios';", '']
  const form = isForm(r)
  if (form) lines.push(...jsForm(form), '')
  const options: string[] = [`  method: ${quoteJs(r.method.toLowerCase())},`, `  url: ${quoteJs(r.url)},`]
  if (r.headers.length > 0) options.push(`  headers: ${jsHeaders(r.headers, '  ')},`)
  if (r.auth) options.push(`  auth: { username: ${quoteJs(r.auth.user)}, password: ${quoteJs(r.auth.password)} },`)
  const text = raw(r)
  if (form) options.push('  data: form,')
  else if (text !== null) options.push(`  data: ${quoteJs(text)},`)
  if (text !== null) options.push('  transformRequest: [(data) => data], // gửi body đúng nguyên văn')
  lines.push('const res = await axios({', ...options, '});', '', 'console.log(res.status);', 'console.log(res.data);')
  const notes = commonNotes(r, 'axios')
  notes.push('axios ném lỗi khi server trả mã 4xx/5xx: bọc trong try/catch nếu bạn cần đọc cả phản hồi lỗi.')
  return { code: lines.join('\n'), notes }
}

// ---------- Python ----------

function toPython(r: CurlRequest): Code {
  const simple = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].indexOf(r.method) >= 0
  const args: string[] = []
  if (!simple) args.push(`    ${quotePython(r.method)},`)
  args.push(`    ${quotePython(r.url)},`)
  if (r.headers.length > 0) args.push(`    headers={\n${r.headers.map(([n, v]) => `        ${quotePython(n)}: ${quotePython(v)},`).join('\n')}\n    },`)
  if (r.auth) args.push(`    auth=(${quotePython(r.auth.user)}, ${quotePython(r.auth.password)}),`)
  const text = raw(r)
  const form = isForm(r)
  if (text !== null) args.push(`    data=${quotePython(text)}${isAscii(text) ? '' : ".encode('utf-8')"},`)
  if (form) {
    args.push(`    files=[\n${form.map((f) => (f.file
      ? `        (${quotePython(f.name)}, (${quotePython(fileName(f.value))}, open(${quotePython(f.value)}, 'rb'))),`
      : `        (${quotePython(f.name)}, (None, ${quotePython(f.value)})),`)).join('\n')}\n    ],`)
  }
  if (r.insecure) args.push('    verify=False,')
  const call = simple ? `requests.${r.method.toLowerCase()}(` : 'requests.request('
  const code = ['import requests', '', `response = ${call}`, ...args, ')', '', 'print(response.status_code)', 'print(response.text)'].join('\n')
  const notes = commonNotes(r, 'python')
  const dupes = r.headers.map(([n]) => n.toLowerCase())
  if (dupes.some((n, i) => dupes.indexOf(n) !== i)) notes.push('Có header lặp tên: dict của Python chỉ giữ cái sau cùng.')
  return { code, notes }
}

// ---------- Go ----------

function toGo(r: CurlRequest): Code {
  const imports = new Set<string>(['fmt', 'io', 'net/http'])
  const body: string[] = []
  const text = raw(r)
  const form = isForm(r)
  let reader = 'nil'
  if (text !== null) { imports.add('strings'); body.push(`\tbody := strings.NewReader(${quoteDouble(text)})`); reader = 'body' }
  if (form) {
    imports.add('bytes'); imports.add('mime/multipart')
    body.push('\tvar body bytes.Buffer', '\tform := multipart.NewWriter(&body)')
    for (const f of form) {
      if (f.file) {
        imports.add('os')
        body.push('\t{', `\t\tfile, err := os.Open(${quoteDouble(f.value)})`, '\t\tif err != nil {', '\t\t\tpanic(err)', '\t\t}',
          `\t\tpart, _ := form.CreateFormFile(${quoteDouble(f.name)}, ${quoteDouble(fileName(f.value))})`, '\t\tio.Copy(part, file)', '\t\tfile.Close()', '\t}')
      } else body.push(`\tform.WriteField(${quoteDouble(f.name)}, ${quoteDouble(f.value)})`)
    }
    body.push('\tform.Close()')
    reader = '&body'
  }
  let client = 'http.DefaultClient'
  if (r.insecure) {
    imports.add('crypto/tls')
    body.push('\tclient := &http.Client{', '\t\tTransport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}},', '\t}')
    client = 'client'
  }
  body.push(`\treq, err := http.NewRequest(${quoteDouble(r.method)}, ${quoteDouble(r.url)}, ${reader})`, '\tif err != nil {', '\t\tpanic(err)', '\t}')
  for (const [n, v] of r.headers) {
    if (n.toLowerCase() === 'host') body.push(`\treq.Host = ${quoteDouble(v)}`)
    else body.push(`\treq.Header.${r.headers.filter(([m]) => m.toLowerCase() === n.toLowerCase()).length > 1 ? 'Add' : 'Set'}(${quoteDouble(n)}, ${quoteDouble(v)})`)
  }
  if (form) body.push('\treq.Header.Set("Content-Type", form.FormDataContentType())')
  if (r.auth) body.push(`\treq.SetBasicAuth(${quoteDouble(r.auth.user)}, ${quoteDouble(r.auth.password)})`)
  body.push('', `\tresp, err := ${client}.Do(req)`, '\tif err != nil {', '\t\tpanic(err)', '\t}', '\tdefer resp.Body.Close()', '', '\tout, _ := io.ReadAll(resp.Body)', '\tfmt.Println(resp.StatusCode)', '\tfmt.Println(string(out))')
  const list = Array.from(imports).sort().map((i) => `\t"${i}"`)
  const code = ['package main', '', 'import (', ...list, ')', '', 'func main() {', ...body, '}'].join('\n')
  return { code, notes: commonNotes(r, 'go') }
}

// ---------- PHP ----------

function toPhp(r: CurlRequest): Code {
  const options: string[] = [`    CURLOPT_URL => ${quotePhp(r.url)},`, '    CURLOPT_RETURNTRANSFER => true,']
  if (r.method === 'HEAD') options.push('    CURLOPT_NOBODY => true,')
  else options.push(`    CURLOPT_CUSTOMREQUEST => ${quotePhp(r.method)},`)
  if (r.headers.length > 0) options.push(`    CURLOPT_HTTPHEADER => [\n${r.headers.map(([n, v]) => `        ${quotePhp(`${n}: ${v}`)},`).join('\n')}\n    ],`)
  const text = raw(r)
  const form = isForm(r)
  if (text !== null) options.push(`    CURLOPT_POSTFIELDS => ${quotePhp(text)},`)
  if (form) {
    options.push(`    CURLOPT_POSTFIELDS => [\n${form.map((f) => `        ${quotePhp(f.name)} => ${f.file ? `new CURLFile(${quotePhp(f.value)}, '', ${quotePhp(fileName(f.value))})` : quotePhp(f.value)},`).join('\n')}\n    ],`)
  }
  if (r.auth) options.push(`    CURLOPT_USERPWD => ${quotePhp(`${r.auth.user}:${r.auth.password}`)},`)
  if (r.location) options.push('    CURLOPT_FOLLOWLOCATION => true,')
  if (r.insecure) options.push('    CURLOPT_SSL_VERIFYPEER => false,', '    CURLOPT_SSL_VERIFYHOST => 0,')
  if (r.compressed) options.push("    CURLOPT_ENCODING => '',")
  const code = ['<?php', '', '$ch = curl_init();', 'curl_setopt_array($ch, [', ...options, ']);', '', '$response = curl_exec($ch);', 'if ($response === false) {', '    throw new RuntimeException(curl_error($ch));', '}',
    '', 'echo curl_getinfo($ch, CURLINFO_HTTP_CODE), "\\n";', 'echo $response, "\\n";', 'curl_close($ch);'].join('\n')
  const notes = commonNotes(r, 'php')
  const names = form ? form.map((f) => f.name) : []
  if (names.some((n, i) => names.indexOf(n) !== i)) notes.push('Có ô form lặp tên: mảng PHP chỉ giữ cái sau cùng.')
  if (form && form.some((f) => !f.file && f.value.charAt(0) === '@')) notes.push('Giá trị bắt đầu bằng @ có thể bị PHP cũ hiểu là file.')
  return { code, notes }
}

// ---------- Java ----------

/** Headers java.net.http refuses to let you set. */
const JAVA_RESTRICTED = ['connection', 'content-length', 'expect', 'host', 'upgrade']

function toJava(r: CurlRequest): Code {
  const notes = commonNotes(r, 'java')
  const imports = new Set<string>(['java.net.URI', 'java.net.http.HttpClient', 'java.net.http.HttpRequest', 'java.net.http.HttpResponse'])
  const pre: string[] = []
  const text = raw(r)
  const form = isForm(r)
  let publisher = 'HttpRequest.BodyPublishers.noBody()'
  if (text !== null) publisher = `HttpRequest.BodyPublishers.ofString(${quoteDouble(text)})`
  if (form) {
    imports.add('java.nio.charset.StandardCharsets'); imports.add('java.util.ArrayList'); imports.add('java.util.List')
    pre.push('        String boundary = "----WebVibe" + System.nanoTime();', '        List<byte[]> parts = new ArrayList<>();')
    for (const f of form) {
      const name = f.name.replace(/"/g, '%22')
      if (f.file) {
        imports.add('java.nio.file.Files'); imports.add('java.nio.file.Path')
        pre.push(`        parts.add(("--" + boundary + "\\r\\nContent-Disposition: form-data; name=" + ${quoteDouble(`"${name}"`)} + "; filename=" + ${quoteDouble(`"${fileName(f.value).replace(/"/g, '%22')}"`)} + "\\r\\nContent-Type: application/octet-stream\\r\\n\\r\\n").getBytes(StandardCharsets.UTF_8));`,
          `        parts.add(Files.readAllBytes(Path.of(${quoteDouble(f.value)})));`, '        parts.add("\\r\\n".getBytes(StandardCharsets.UTF_8));')
      } else {
        pre.push(`        parts.add(("--" + boundary + "\\r\\nContent-Disposition: form-data; name=" + ${quoteDouble(`"${name}"`)} + "\\r\\n\\r\\n" + ${quoteDouble(f.value)} + "\\r\\n").getBytes(StandardCharsets.UTF_8));`)
      }
    }
    pre.push('        parts.add(("--" + boundary + "--\\r\\n").getBytes(StandardCharsets.UTF_8));', '')
    publisher = 'HttpRequest.BodyPublishers.ofByteArrays(parts)'
  }
  const chain: string[] = [`            .uri(URI.create(${quoteDouble(r.url)}))`]
  for (const [n, v] of r.headers) {
    if (JAVA_RESTRICTED.indexOf(n.toLowerCase()) >= 0) { notes.push(`Header ${n} do HttpClient tự đặt, không cho ghi đè nên bị lược khỏi code.`); continue }
    chain.push(`            .header(${quoteDouble(n)}, ${quoteDouble(v)})`)
  }
  if (form) chain.push('            .header("Content-Type", "multipart/form-data; boundary=" + boundary)')
  if (r.auth) {
    imports.add('java.util.Base64'); imports.add('java.nio.charset.StandardCharsets')
    chain.push(`            .header("Authorization", "Basic " + Base64.getEncoder().encodeToString(${quoteDouble(`${r.auth.user}:${r.auth.password}`)}.getBytes(StandardCharsets.UTF_8)))`)
  }
  chain.push(`            .method(${quoteDouble(r.method)}, ${publisher})`, '            .build();')
  const client = r.location ? 'HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build()' : 'HttpClient.newHttpClient()'
  const code = [...Array.from(imports).sort().map((i) => `import ${i};`), '', 'public class Main {', '    public static void main(String[] args) throws Exception {',
    `        HttpClient client = ${client};`, ...pre, '        HttpRequest request = HttpRequest.newBuilder()', ...chain, '',
    '        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());', '        System.out.println(response.statusCode());', '        System.out.println(response.body());', '    }', '}'].join('\n')
  return { code, notes }
}

// ---------- curl, tidied ----------

/** The same request as a clean command. Headers curl adds by itself for -d are left out again. */
export function toCurl(r: CurlRequest, oneLine = false): string {
  const q = (text: string) => quoteShell(text, oneLine)
  const parts: string[] = []
  const text = raw(r)
  const form = isForm(r)
  const inferred = r.method === (form || text !== null ? 'POST' : 'GET')
  if (r.method === 'HEAD') parts.push('-I')
  else if (!inferred) parts.push(`-X ${q(r.method)}`)
  if (r.location) parts.push('-L')
  if (r.insecure) parts.push('-k')
  if (r.compressed) parts.push('--compressed')
  if (r.auth) parts.push(`-u ${q(`${r.auth.user}:${r.auth.password}`)}`)
  for (const [n, v] of r.headers) {
    if (text !== null && n.toLowerCase() === 'content-type' && v === 'application/x-www-form-urlencoded') continue
    parts.push(`-H ${q(v === '' ? `${n};` : `${n}: ${v}`)}`)
  }
  if (text !== null) parts.push(`${text.charAt(0) === '@' ? '-d' : '--data-raw'} ${q(text)}`)
  if (form) for (const f of form) parts.push(f.file ? `-F ${q(`${f.name}=@${f.value}`)}` : `--form-string ${q(`${f.name}=${f.value}`)}`)
  const head = `curl ${q(r.url)}`
  return oneLine ? [head, ...parts].join(' ') : [head, ...parts].join(' \\\n  ')
}

export function generateCode(lang: CodeLang, r: CurlRequest): Code {
  switch (lang) {
    case 'fetch': return toFetch(r)
    case 'axios': return toAxios(r)
    case 'python': return toPython(r)
    case 'go': return toGo(r)
    case 'php': return toPhp(r)
    case 'java': return toJava(r)
    case 'curl': return { code: toCurl(r), notes: [] }
  }
}
