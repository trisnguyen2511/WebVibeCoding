// A URL taken apart for reading and editing: where it points, and every query parameter decoded.
// Editing goes back through buildUrl, so what is shown and what is copied are always the same address.

export interface UrlParam { key: string; value: string }

export interface UrlParts {
  /** "https://example.com:8080", or empty when only a query string was pasted. */
  origin: string
  /** The path exactly as written, still percent-encoded: decoding and re-encoding it could change what it points to. */
  path: string
  /** Keys and values decoded, ready to read and edit. */
  params: UrlParam[]
  /** As written, without the #. */
  hash: string
}

const safe = (code: (s: string) => string, s: string): string => { try { return code(s) } catch { return s } }

/** A path or hash for reading: percent codes turned back into letters where that is possible. */
export const readable = (encoded: string): string => safe(decodeURI, encoded)

/** Query text into pairs, the way a server reads a form: + is a space, a broken %xx is kept as written. */
function readQuery(query: string): UrlParam[] {
  return Array.from(new URLSearchParams(query), ([key, value]) => ({ key, value }))
}

/** Throws an Error whose message is ready to show. */
export function parseUrl(input: string): UrlParts {
  const text = input.trim()
  if (!text) throw new Error('Chưa có gì để phân tích.')
  if (/\s/.test(text)) throw new Error('Đây không phải một URL: bên trong có dấu cách hoặc xuống dòng.')

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    let url: URL
    try { url = new URL(text) } catch { throw new Error('Không đọc được URL này. Kiểm tra lại phần tên miền.') }
    return {
      origin: `${url.protocol}//${url.username ? `${url.username}${url.password ? `:${url.password}` : ''}@` : ''}${url.host}`,
      path: url.pathname,
      params: readQuery(url.search),
      hash: url.hash.slice(1),
    }
  }
  // No scheme: a bare query string such as "a=1&b=2", with or without the leading ? and a path before it.
  const [beforeHash, ...hash] = text.split('#')
  const at = beforeHash.indexOf('?')
  const query = at >= 0 ? beforeHash.slice(at + 1) : beforeHash.includes('=') ? beforeHash : ''
  const path = at >= 0 ? beforeHash.slice(0, at) : beforeHash.includes('=') ? '' : beforeHash
  if (!query && !/^[\w.-]+\.[a-z]{2,}(?:[:/]|$)/i.test(path) && !path.startsWith('/')) throw new Error('Không thấy URL hay tham số nào. Dán cả địa chỉ, ví dụ https://example.com/pay?amount=100000')
  return { origin: '', path, params: readQuery(query), hash: hash.join('#') }
}

/** Characters that would end the path or break the address if typed into it. */
const tidy = (s: string) => s.replace(/\s/g, '%20').replace(/\?/g, '%3F').replace(/#/g, '%23')

/** The address these parts spell. Parameters are percent-encoded (a space becomes %20, never +); path and hash stay as written. */
export function buildUrl(p: UrlParts): string {
  const query = p.params.map(({ key, value }) => `${safe(encodeURIComponent, key)}=${safe(encodeURIComponent, value)}`).join('&')
  const path = tidy(p.path)
  const bare = !p.origin && !path
  return `${p.origin}${p.origin && path && !path.startsWith('/') ? '/' : ''}${path}${query ? `${bare ? '' : '?'}${query}` : ''}${p.hash ? `#${p.hash.replace(/\s/g, '%20')}` : ''}`
}
