import { bodyView, cookiesOf, hasSecrets, headerValue, isSecretName, maskRequest, maskValue, parseCurl, parsePairs, queryOf, tokenize, type CurlRequest } from '@/lib/curl'
import { CODE_LANGS, generateCode, quoteDouble, quoteJs, quotePhp, quotePython, quoteShell, toCurl } from '@/lib/curl-code'

function words(input: string): string[] {
  const r = tokenize(input)
  if (!r.ok) throw new Error(r.error)
  return r.tokens
}
function req(input: string): CurlRequest {
  const r = parseCurl(input)
  if (!r.ok) throw new Error(r.error)
  return r.request
}
function failure(input: string): string {
  const r = parseCurl(input)
  if (r.ok) throw new Error('should fail')
  return r.error
}

const CHROME = `curl 'https://api.example.com/v1/orders?page=2&limit=20' \\
  -H 'accept: application/json, text/plain, */*' \\
  -H 'accept-language: vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7' \\
  -H 'authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U' \\
  -H 'content-type: application/json' \\
  -b '_ga=GA1.1.1234567890.1700000000; session=abc123def456ghi789' \\
  -H 'origin: https://app.example.com' \\
  -H 'priority: u=1, i' \\
  -H 'referer: https://app.example.com/' \\
  -H 'sec-ch-ua: "Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"' \\
  -H 'sec-ch-ua-mobile: ?0' \\
  -H 'sec-ch-ua-platform: "macOS"' \\
  -H 'user-agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' \\
  --data-raw $'{"note":"Giao gi\\u1EDD h\\u00E0nh ch\\u00EDnh, g\\u1ECDi O\\'Brien","items":[{"sku":"A-1","qty":2}]}'`

const FIREFOX = `curl 'https://example.com/api/login' --compressed -X POST -H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0' -H 'Accept: */*' -H 'Accept-Language: en-US,en;q=0.5' -H 'Accept-Encoding: gzip, deflate, br, zstd' -H 'Content-Type: application/x-www-form-urlencoded; charset=UTF-8' -H 'Origin: https://example.com' -H 'Connection: keep-alive' -H 'Cookie: csrftoken=Zx9Qm2Lp8Rt4Vw6Yb1Nc3Hd5Jf7Kg0Sa; theme=dark' -H 'Sec-Fetch-Dest: empty' -H 'Sec-Fetch-Mode: cors' -H 'Sec-Fetch-Site: same-origin' --data-raw 'username=lan%40example.com&password=S3cret%21Pass&remember=on'`

describe('tokenize', () => {
  it('splits on spaces, tabs and new lines', () => {
    expect(words('curl  -X\tPOST\nhttp://a.vn')).toEqual(['curl', '-X', 'POST', 'http://a.vn'])
    expect(words('')).toEqual([])
    expect(words('   \n ')).toEqual([])
  })
  it('keeps single-quoted text literally', () => {
    expect(words(`curl -H 'A: b c' 'x\\ny' '$HOME "q"'`)).toEqual(['curl', '-H', 'A: b c', 'x\\ny', '$HOME "q"'])
  })
  it('reads double quotes with their four escapes only', () => {
    expect(words('"a \\"b\\" c" "back\\\\slash" "keep\\n" "\\$5 \\`x\\`"')).toEqual(['a "b" c', 'back\\slash', 'keep\\n', '$5 `x`'])
  })
  it('handles quotes inside quotes and glued pieces', () => {
    expect(words(`"it's" 'say "hi"' 'it'\\''s' a'b'"c"d`)).toEqual(["it's", 'say "hi"', "it's", 'abcd'])
    expect(words(`-d '{"a":"O'"'"'Brien"}'`)).toEqual(['-d', '{"a":"O\'Brien"}'])
  })
  it('keeps empty strings as words', () => {
    expect(words(`-H '' -d ""`)).toEqual(['-H', '', '-d', ''])
  })
  it('joins lines that end with a backslash, also with Windows line ends', () => {
    expect(words('curl \\\n  -X POST \\\r\n  http://a.vn')).toEqual(['curl', '-X', 'POST', 'http://a.vn'])
    expect(words('"a\\\nb"')).toEqual(['ab'])
    expect(words('curl http://a.vn \\')).toEqual(['curl', 'http://a.vn'])
  })
  it('unquoted backslash escapes one character', () => {
    expect(words('a\\ b \\"c\\" d\\&e')).toEqual(['a b', '"c"', 'd&e'])
  })
  it("reads $'…' the way bash does", () => {
    expect(words(`$'a\\nb\\tc' $'it\\'s' $'back\\\\slash' $'q\\"q'`)).toEqual(['a\nb\tc', "it's", 'back\\slash', 'q"q'])
    expect(words(`$'gi\\u1EDD' $'\\xe1\\xbb\\x9d' $'\\101\\x41' $'\\q'`)).toEqual(['giờ', 'ờ', 'AA', '\\q'])
    expect(words(`$'a'"b"$'c'`)).toEqual(['abc'])
  })
  it('does not expand anything', () => {
    expect(words('-H "Authorization: Bearer $TOKEN" $(whoami) `id` ~/x *')).toEqual(['-H', 'Authorization: Bearer $TOKEN', '$(whoami)', '`id`', '~/x', '*'])
  })
  it('reports a quote that is never closed', () => {
    expect(tokenize(`curl 'abc`)).toMatchObject({ ok: false })
    expect(tokenize('curl "abc')).toMatchObject({ ok: false })
    expect(tokenize(`curl $'abc`)).toMatchObject({ ok: false })
  })
  it('stops where the shell would start another command', () => {
    expect(tokenize('curl http://a.vn | jq .')).toMatchObject({ tokens: ['curl', 'http://a.vn'], cutAt: '|' })
    expect(tokenize('curl http://a.vn?a=1&b=2')).toMatchObject({ tokens: ['curl', 'http://a.vn?a=1'], cutAt: '&' })
    expect(tokenize(`curl 'http://a.vn?a=1&b=2' > out.txt`)).toMatchObject({ tokens: ['curl', 'http://a.vn?a=1&b=2'], cutAt: '>' })
    expect(tokenize(`curl 'a|b;c&d'`)).toMatchObject({ tokens: ['curl', 'a|b;c&d'], cutAt: null })
  })
  it('skips shell comments but not # inside a word', () => {
    expect(words('curl http://a.vn/#top # the home page\n-I')).toEqual(['curl', 'http://a.vn/#top', '-I'])
  })
  it('survives a very long command', () => {
    const big = 'x'.repeat(200_000)
    expect(words(`curl -d '${big}' http://a.vn`)[2]).toHaveLength(200_000)
  })
})

describe('parseCurl — options', () => {
  it('a bare URL is a GET', () => {
    expect(req('curl https://a.vn/x')).toMatchObject({ method: 'GET', url: 'https://a.vn/x', headers: [], body: { kind: 'none' }, auth: null })
    expect(req('curl a.vn/x').url).toBe('http://a.vn/x')
    expect(req('$ curl https://a.vn').url).toBe('https://a.vn')
    expect(req('curl --url https://a.vn/y').url).toBe('https://a.vn/y')
    expect(req('curl --url=https://a.vn/y').url).toBe('https://a.vn/y')
  })
  it('-X sets the method, also glued and in any case', () => {
    expect(req('curl -X DELETE https://a.vn').method).toBe('DELETE')
    expect(req('curl -XPUT https://a.vn').method).toBe('PUT')
    expect(req('curl --request patch https://a.vn').method).toBe('PATCH')
  })
  it('-H collects headers in order', () => {
    const r = req(`curl https://a.vn -H 'Accept: application/json' -H "X-Trace:  abc " --header 'X-Empty;' -H 'X-Gone:'`)
    expect(r.headers).toEqual([['Accept', 'application/json'], ['X-Trace', 'abc'], ['X-Empty', '']])
    expect(r.warnings.join(' ')).toContain('X-Gone')
    expect(headerValue(r.headers, 'accept')).toBe('application/json')
  })
  it('-d makes it a POST with a form content type', () => {
    const r = req(`curl https://a.vn -d 'a=1' -d 'b=2'`)
    expect(r.method).toBe('POST')
    expect(r.body).toEqual({ kind: 'raw', text: 'a=1&b=2' })
    expect(r.headers).toEqual([['Content-Type', 'application/x-www-form-urlencoded']])
    expect(bodyView(r)).toEqual({ kind: 'pairs', pairs: [['a', '1'], ['b', '2']] })
  })
  it('--data, --data-raw, --data-binary and --data-ascii all carry the body', () => {
    for (const opt of ['--data', '--data-raw', '--data-binary', '--data-ascii']) expect(req(`curl https://a.vn ${opt} 'x=1'`).body).toEqual({ kind: 'raw', text: 'x=1' })
    expect(req(`curl https://a.vn --data-raw '@not-a-file'`).warnings).toEqual([])
    expect(req(`curl https://a.vn -d @body.json`).warnings.join(' ')).toContain('body.json')
  })
  it('keeps a JSON body exactly and shows it pretty', () => {
    const r = req(`curl https://a.vn -H 'Content-Type: application/json' -d '{"tên":"Nguyễn Văn A","số":12345678901234567890}'`)
    expect(r.body).toEqual({ kind: 'raw', text: '{"tên":"Nguyễn Văn A","số":12345678901234567890}' })
    expect(r.headers).toEqual([['Content-Type', 'application/json']])
    expect(bodyView(r)).toMatchObject({ kind: 'json' })
  })
  it('--data-urlencode encodes the value, not the name', () => {
    expect(req(`curl https://a.vn --data-urlencode 'q=cà phê & trà' --data-urlencode 'tiếng việt' --data-urlencode '=a=b'`).body)
      .toEqual({ kind: 'raw', text: 'q=c%C3%A0+ph%C3%AA+%26+tr%C3%A0&ti%E1%BA%BFng+vi%E1%BB%87t&a%3Db' })
  })
  it('--json sets body, Content-Type and Accept', () => {
    const r = req(`curl https://a.vn --json '{"a":1}'`)
    expect(r.method).toBe('POST')
    expect(r.headers).toEqual([['Content-Type', 'application/json'], ['Accept', 'application/json']])
    expect(req(`curl https://a.vn -H 'Accept: text/plain' --json '{}'`).headers).toEqual([['Accept', 'text/plain'], ['Content-Type', 'application/json']])
  })
  it('-F builds a multipart form, with files', () => {
    const r = req(`curl https://a.vn/upload -F 'name=Trần Thị B' -F 'avatar=@./ảnh.png;type=image/png' -F 'note="hi there"' --form-string 'raw=@not-a-file' -H 'Content-Type: multipart/form-data; boundary=----x'`)
    expect(r.method).toBe('POST')
    expect(r.body).toEqual({ kind: 'form', fields: [
      { name: 'name', value: 'Trần Thị B', file: false }, { name: 'avatar', value: './ảnh.png', file: true },
      { name: 'note', value: 'hi there', file: false }, { name: 'raw', value: '@not-a-file', file: false },
    ] })
    expect(headerValue(r.headers, 'Content-Type')).toBeNull()
  })
  it('-u is basic auth; the password may hold colons', () => {
    expect(req('curl -u lan:p:a:s https://a.vn').auth).toEqual({ user: 'lan', password: 'p:a:s' })
    expect(req('curl --user lan https://a.vn').auth).toEqual({ user: 'lan', password: '' })
  })
  it('-b, -A and -e become headers', () => {
    const r = req(`curl https://a.vn -b 'sid=abc; theme=dark' -A 'MyApp/1.0' -e 'https://ref.vn/'`)
    expect(r.headers).toEqual([['Cookie', 'sid=abc; theme=dark'], ['User-Agent', 'MyApp/1.0'], ['Referer', 'https://ref.vn/']])
    expect(cookiesOf(r)).toEqual([['sid', 'abc'], ['theme', 'dark']])
    expect(req('curl https://a.vn -b cookies.txt').warnings.join(' ')).toContain('cookies.txt')
  })
  it('-I is HEAD; -G moves the data to the query', () => {
    expect(req('curl -I https://a.vn').method).toBe('HEAD')
    expect(req('curl --head https://a.vn').method).toBe('HEAD')
    const g = req(`curl -G https://a.vn/search -d 'q=cron' --data-urlencode 'tag=a b'`)
    expect(g).toMatchObject({ method: 'GET', url: 'https://a.vn/search?q=cron&tag=a+b', body: { kind: 'none' }, headers: [] })
    expect(req(`curl -G 'https://a.vn/s?x=1#top' -d 'q=2'`).url).toBe('https://a.vn/s?x=1&q=2#top')
    expect(queryOf(g.url)).toEqual([['q', 'cron'], ['tag', 'a b']])
  })
  it('-X wins over what the data implies', () => {
    expect(req(`curl -X PUT https://a.vn -d 'a=1'`).method).toBe('PUT')
    expect(req(`curl -X GET https://a.vn -d 'a=1'`).method).toBe('GET')
  })
  it('notes -k, -L and --compressed', () => {
    expect(req('curl -k -L --compressed https://a.vn')).toMatchObject({ insecure: true, location: true, compressed: true })
    expect(req('curl --insecure --location https://a.vn')).toMatchObject({ insecure: true, location: true, compressed: false })
    expect(req('curl -sSLk https://a.vn')).toMatchObject({ insecure: true, location: true, ignored: [] })
  })
  it('sets unknown options aside instead of failing', () => {
    const r = req(`curl --frobnicate -o out.json --max-time 30 -v --retry=3 -Z https://a.vn -H 'A: b'`)
    expect(r.url).toBe('https://a.vn')
    expect(r.headers).toEqual([['A', 'b']])
    expect(r.ignored).toEqual(['--frobnicate', '-o out.json', '--max-time 30', '-v', '--retry 3', '-Z'])
  })
  it('warns when the shell would have cut the URL', () => {
    const r = req('curl https://a.vn/s?a=1&b=2')
    expect(r.url).toBe('https://a.vn/s?a=1')
    expect(r.warnings.join(' ')).toContain('&')
  })
  it('refuses what is not a curl command', () => {
    expect(failure('')).toContain('curl')
    expect(failure('wget https://a.vn')).toContain('curl')
    expect(failure('curl -X POST')).toContain('URL')
    expect(failure(`curl 'https://a.vn`)).toContain('nháy')
    expect(req('/usr/bin/curl https://a.vn').url).toBe('https://a.vn')
    expect(req('curl.exe https://a.vn').url).toBe('https://a.vn')
    expect(req('curl https://a.vn -H').warnings.join(' ')).toContain('-H')
    expect(req('curl https://a.vn https://b.vn').warnings.join(' ')).toContain('2 URL')
  })
})

describe('real “Copy as cURL” output', () => {
  it('Chrome', () => {
    const r = req(CHROME)
    expect(r.method).toBe('POST')
    expect(r.url).toBe('https://api.example.com/v1/orders?page=2&limit=20')
    expect(queryOf(r.url)).toEqual([['page', '2'], ['limit', '20']])
    expect(r.headers).toHaveLength(12)
    expect(headerValue(r.headers, 'sec-ch-ua')).toBe('"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"')
    expect(cookiesOf(r)).toEqual([['_ga', 'GA1.1.1234567890.1700000000'], ['session', 'abc123def456ghi789']])
    expect(r.body).toEqual({ kind: 'raw', text: '{"note":"Giao giờ hành chính, gọi O\'Brien","items":[{"sku":"A-1","qty":2}]}' })
    expect(bodyView(r)).toMatchObject({ kind: 'json' })
    expect(r.ignored).toEqual([])
    expect(r.warnings).toEqual([])
  })
  it('Firefox', () => {
    const r = req(FIREFOX)
    expect(r).toMatchObject({ method: 'POST', url: 'https://example.com/api/login', compressed: true })
    expect(r.headers).toHaveLength(11)
    expect(cookiesOf(r)).toEqual([['csrftoken', 'Zx9Qm2Lp8Rt4Vw6Yb1Nc3Hd5Jf7Kg0Sa'], ['theme', 'dark']])
    expect(bodyView(r)).toEqual({ kind: 'pairs', pairs: [['username', 'lan@example.com'], ['password', 'S3cret!Pass'], ['remember', 'on']] })
    expect(r.headers.filter(([n]) => n.toLowerCase() === 'content-type')).toHaveLength(1)
  })
})

describe('masking', () => {
  it('knows which names hold secrets', () => {
    for (const n of ['Authorization', 'X-Api-Key', 'api_key', 'apikey', 'access_token', 'accessToken', 'refresh-token', 'client_secret', 'password', 'X-Signature', 'sessionId', 'key', 'csrftoken', 'cvv']) expect(isSecretName(n)).toBe(true)
    for (const n of ['Accept', 'Content-Type', 'author', 'page', 'amount', 'keyboard', 'description', 'Idempotency-Key', 'monkey', 'spin']) expect(isSecretName(n)).toBe(false)
  })
  it('keeps the ends of long values and nothing of short ones', () => {
    expect(maskValue('demo-token-51Nv8xKq2mPz7RtYcW9aBdEf')).toBe('demo***BdEf')
    expect(maskValue('abcdefghij')).toBe('ab***ij')
    expect(maskValue('hunter2')).toBe('***')
    expect(maskValue('')).toBe('')
    expect(maskValue('mậtkhẩuđặcbiệtcủatôi')).toBe('mậtk***atôi')
  })
  it('hides the token, cookies and password fields of the Chrome and Firefox samples', () => {
    const chrome = maskRequest(req(CHROME))
    expect(headerValue(chrome.headers, 'authorization')).toBe('Bearer eyJh***sR8U')
    expect(headerValue(chrome.headers, 'Cookie')).toBe('_ga=GA1.***0000; session=abc1***i789')
    expect(headerValue(chrome.headers, 'accept')).toBe('application/json, text/plain, */*')
    expect(JSON.stringify(chrome)).not.toContain('dozjgNryP4J3')
    const firefox = maskRequest(req(FIREFOX))
    expect(firefox.body).toEqual({ kind: 'raw', text: 'username=lan%40example.com&password=S3***ss&remember=on' })
    expect(JSON.stringify(firefox)).not.toContain('S3cret')
    expect(JSON.stringify(firefox)).not.toContain('Zx9Qm2Lp8Rt4Vw6Yb1Nc3Hd5Jf7Kg0Sa')
  })
  it('hides basic auth, secret query parameters, JSON and form fields', () => {
    const r = maskRequest(req(`curl -u admin:correct-horse-battery 'https://u:pw12345678@a.vn/x?api_key=AKIAIOSFODNN7EXAMPLE&page=2' -H 'X-Api-Key: 0123456789abcdef0123' -H 'Content-Type: application/json' -d '{"user":"lan","password":"hunter2hunter2","nested":{"client_secret":"shhhhhhhhhhhhhhhhhh","n":5},"tokens":["aaaaaaaaaaaa"]}'`))
    expect(r.auth).toEqual({ user: 'admin', password: 'corr***tery' })
    expect(r.url).toBe('https://u:pw***78@a.vn/x?api_key=AKIA***MPLE&page=2')
    expect(headerValue(r.headers, 'X-Api-Key')).toBe('0123***0123')
    expect(r.body).toEqual({ kind: 'raw', text: '{"user":"lan","password":"hu***r2","nested":{"client_secret":"shhh***hhhh","n":5},"tokens":["aa***aa"]}' })
    const form = maskRequest(req(`curl https://a.vn -F 'token=abcdefghijklmnopqrstuvwxyz' -F 'name=Lan' -F 'secret=@key.pem'`))
    expect(form.body).toEqual({ kind: 'form', fields: [{ name: 'token', value: 'abcd***wxyz', file: false }, { name: 'name', value: 'Lan', file: false }, { name: 'secret', value: 'key.pem', file: true }] })
  })
  it('says whether there is anything to hide, and leaves a clean request alone', () => {
    expect(hasSecrets(req(CHROME))).toBe(true)
    expect(hasSecrets(req(FIREFOX))).toBe(true)
    const clean = req(`curl https://a.vn/x?page=2 -H 'Accept: */*' -d '{"amount": 5}'`)
    expect(hasSecrets(clean)).toBe(false)
    expect(maskRequest(clean)).toEqual(clean)
  })
  it('does not change the original request', () => {
    const r = req(CHROME)
    const before = JSON.stringify(r)
    maskRequest(r)
    expect(JSON.stringify(r)).toBe(before)
  })
})

describe('parsePairs', () => {
  it('decodes for reading and survives bad escapes', () => {
    expect(parsePairs('a=1&b=x%20y&c=%E0%A4%A&d&=e&q=c%C3%A0+ph%C3%AA')).toEqual([['a', '1'], ['b', 'x y'], ['c', '%E0%A4%A'], ['d', ''], ['', 'e'], ['q', 'cà phê']])
    expect(parsePairs('')).toEqual([])
  })
})

// ---------- Code ----------

const NASTY = ['plain', `it's "quoted"`, 'back\\slash \\n not a newline', 'line1\nline2\r\n\ttabbed', 'Tiếng Việt: Nguyễn Thị Ánh — 100.000₫ 🎉', '$HOME `id` ${x} %s {{y}}', '\u0000\u0001\u001f\u007f', '\u2028\u2029', "'''", '"""', '\\', '']

describe('string literals', () => {
  it('JavaScript literals evaluate back to the same text', () => {
    // eslint-disable-next-line no-new-func
    for (const s of NASTY) expect(new Function(`return ${quoteJs(s)}`)()).toBe(s)
    // eslint-disable-next-line no-new-func
    for (const s of NASTY) expect(new Function(`return ${quoteDouble(s)}`)()).toBe(s)
  })
  it('double-quoted literals are plain enough to be JSON too (Go and Java read the same escapes)', () => {
    for (const s of NASTY) expect(JSON.parse(quoteDouble(s))).toBe(s)
    expect(quoteDouble('a"b\\c\nd')).toBe('"a\\"b\\\\c\\nd"')
    expect(quoteDouble('Tiếng Việt')).toBe('"Tiếng Việt"')
  })
  it('Python, PHP and shell quoting', () => {
    expect(quotePython(`it's "x"\\\n`)).toBe(`'it\\'s "x"\\\\\\n'`)
    expect(quotePython('Việt\u0001')).toBe("'Việt\\x01'")
    expect(quotePhp(`it's \\n $x "q"`)).toBe(`'it\\'s \\\\n $x "q"'`)
    expect(quoteShell('simple-word_1.0')).toBe('simple-word_1.0')
    expect(quoteShell('')).toBe("''")
    expect(quoteShell(`it's $HOME`)).toBe(`'it'\\''s $HOME'`)
    expect(quoteShell('a\nb')).toBe("'a\nb'")
    expect(quoteShell("a\nb's", true)).toBe("$'a\\nb\\'s'")
  })
  it('what the shell quoting writes, the tokenizer reads back', () => {
    for (const s of NASTY.filter((x) => x.indexOf('\u0000') < 0)) {
      expect(words(`x ${quoteShell(s)}`)[1]).toBe(s)
      expect(words(`x ${quoteShell(s, true)}`)[1]).toBe(s)
    }
  })
})

describe('generated code', () => {
  const post = req(`curl https://api.vn/v1/pay -H 'Content-Type: application/json' -H 'X-Note: it'"'"'s "ok"' -u 'lan:p@ss' -d '{"tên":"Nguyễn \\"A\\"","path":"C:\\\\tmp","n":1}' -k -L`)
  it('round-trips through its own curl output, one line or many', () => {
    for (const source of [CHROME, FIREFOX, `curl -X PUT https://a.vn -d $'a\\nb\\'c'`, `curl -I https://a.vn -u a:b -k -L --compressed`, `curl https://a.vn -F 'a=1;x' -F 'f=@a b.png'`, `curl https://a.vn -H 'X-Empty;' -d @file.json`]) {
      const first = req(source)
      for (const oneLine of [false, true]) {
        const again = req(toCurl(first, oneLine))
        expect({ ...again, warnings: [], ignored: [] }).toEqual({ ...first, warnings: [], ignored: [] })
      }
      expect(toCurl(first, true)).not.toContain('\n')
    }
  })
  it('fetch keeps the exact JSON body and builds basic auth', () => {
    const { code } = generateCode('fetch', post)
    expect(code).toContain(`await fetch('https://api.vn/v1/pay', {`)
    expect(code).toContain(`method: 'POST'`)
    expect(code).toContain(`'X-Note': 'it\\'s "ok"'`)
    expect(code).toContain(`'Authorization': 'Basic ' + btoa('lan:p@ss')`)
    expect(code).toContain('body: JSON.stringify({')
    expect(code).toContain('"tên": "Nguyễn \\"A\\""')
  })
  it('fetch falls back to a string when re-stringifying would change a byte', () => {
    const spaced = req(`curl https://a.vn -H 'Content-Type: application/json' -d '{"a": 1, "big": 12345678901234567890}'`)
    expect(generateCode('fetch', spaced).code).toContain(`body: '{"a": 1, "big": 12345678901234567890}'`)
    const big = req(`curl https://a.vn -H 'Content-Type: application/json' -d '{"big":12345678901234567890}'`)
    expect(generateCode('fetch', big).code).toContain(`body: '{"big":12345678901234567890}'`)
  })
  it('each language carries method, URL, headers, body and auth', () => {
    const want: Record<string, string[]> = {
      axios: [`method: 'post'`, `url: 'https://api.vn/v1/pay'`, `auth: { username: 'lan', password: 'p@ss' }`, `data: '{"tên":"Nguyễn \\\\"A\\\\"","path":"C:\\\\\\\\tmp","n":1}'`],
      python: ['requests.post(', `'https://api.vn/v1/pay'`, `auth=('lan', 'p@ss')`, `data='{"tên":"Nguyễn \\\\"A\\\\"","path":"C:\\\\\\\\tmp","n":1}'.encode('utf-8')`, 'verify=False', `'X-Note': 'it\\'s "ok"'`],
      go: ['http.NewRequest("POST", "https://api.vn/v1/pay", body)', 'req.SetBasicAuth("lan", "p@ss")', 'strings.NewReader("{\\"tên\\":\\"Nguyễn \\\\\\"A\\\\\\"\\",\\"path\\":\\"C:\\\\\\\\tmp\\",\\"n\\":1}")', 'InsecureSkipVerify: true', 'req.Header.Set("X-Note", "it\'s \\"ok\\"")'],
      php: [`CURLOPT_URL => 'https://api.vn/v1/pay'`, `CURLOPT_CUSTOMREQUEST => 'POST'`, `CURLOPT_USERPWD => 'lan:p@ss'`, `'X-Note: it\\'s "ok"'`, 'CURLOPT_FOLLOWLOCATION => true', 'CURLOPT_SSL_VERIFYPEER => false', `CURLOPT_POSTFIELDS => '{"tên":"Nguyễn \\\\"A\\\\"","path":"C:\\\\\\\\tmp","n":1}'`],
      java: ['URI.create("https://api.vn/v1/pay")', '.header("X-Note", "it\'s \\"ok\\"")', 'Base64.getEncoder().encodeToString("lan:p@ss".getBytes(StandardCharsets.UTF_8))', '.method("POST", HttpRequest.BodyPublishers.ofString(', 'HttpClient.Redirect.NORMAL'],
      curl: [`curl https://api.vn/v1/pay`, `-u lan:p@ss`, `-H 'X-Note: it'\\''s "ok"'`, '--data-raw'],
    }
    for (const lang of Object.keys(want)) {
      const { code } = generateCode(lang as 'axios', post)
      for (const piece of want[lang]) expect(code).toContain(piece)
    }
  })
  it('writes multipart forms in every language', () => {
    const form = req(`curl https://a.vn/up -F 'name=Trần "B"' -F 'avatar=@./a b.png'`)
    expect(generateCode('fetch', form).code).toContain(`form.append('name', 'Trần "B"');`)
    expect(generateCode('fetch', form).code).toContain(`openAsBlob('./a b.png'), 'a b.png')`)
    expect(generateCode('fetch', form).code).not.toContain('Content-Type')
    expect(generateCode('python', form).code).toContain(`('name', (None, 'Trần "B"')),`)
    expect(generateCode('python', form).code).toContain(`('avatar', ('a b.png', open('./a b.png', 'rb'))),`)
    expect(generateCode('go', form).code).toContain('form.WriteField("name", "Trần \\"B\\"")')
    expect(generateCode('go', form).code).toContain('form.FormDataContentType()')
    expect(generateCode('php', form).code).toContain(`'avatar' => new CURLFile('./a b.png', '', 'a b.png'),`)
    expect(generateCode('java', form).code).toContain('BodyPublishers.ofByteArrays(parts)')
    expect(generateCode('curl', form).code).toContain(`-F 'avatar=@./a b.png'`)
    for (const [lang] of CODE_LANGS) expect(generateCode(lang, form).notes.join(' ') + generateCode(lang, form).code).toBeTruthy()
  })
  it('a GET has no body anywhere, and odd methods still work', () => {
    const get = req(`curl 'https://a.vn/x?a=1' -H 'Accept: */*'`)
    expect(generateCode('fetch', get).code).not.toContain('body')
    expect(generateCode('python', get).code).toContain('requests.get(')
    expect(generateCode('python', get).code).not.toContain('data=')
    expect(generateCode('go', get).code).toContain('http.NewRequest("GET", "https://a.vn/x?a=1", nil)')
    expect(generateCode('go', get).code).not.toContain('"strings"')
    expect(generateCode('java', get).code).toContain('.method("GET", HttpRequest.BodyPublishers.noBody())')
    expect(generateCode('curl', get).code).toBe(`curl 'https://a.vn/x?a=1' \\\n  -H 'Accept: */*'`)
    const purge = req('curl -X PURGE https://a.vn/cache')
    expect(generateCode('python', purge).code).toContain(`requests.request(\n    'PURGE',`)
    expect(generateCode('php', req('curl -I https://a.vn')).code).toContain('CURLOPT_NOBODY => true')
  })
  it('masked requests give masked code in every language', () => {
    const masked = maskRequest(req(CHROME))
    for (const [lang] of CODE_LANGS) {
      const { code } = generateCode(lang, masked)
      expect(code).not.toContain('dozjgNryP4J3')
      expect(code).not.toContain('abc123def456ghi789')
      expect(code).toContain('eyJh***sR8U')
    }
  })
  it('Java leaves out headers HttpClient refuses, and says so', () => {
    const out = generateCode('java', req(FIREFOX))
    expect(out.code).not.toContain('"Connection"')
    expect(out.notes.join(' ')).toContain('Connection')
    expect(out.notes.join(' ')).toContain('Accept-Encoding')
    expect(generateCode('curl', req(FIREFOX)).notes).toEqual([])
    expect(generateCode('java', req('curl --compressed https://a.vn')).notes.join(' ')).not.toContain('Accept-Encoding')
  })
})
