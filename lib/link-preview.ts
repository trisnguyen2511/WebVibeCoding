export type LinkPreview = {
  url: string
  title: string
  description: string | null
  image: string | null
  siteName: string | null
}

const FETCH_TIMEOUT_MS = 4000
const MAX_HTML_BYTES = 500_000

function extractMeta(html: string, ...keys: string[]): string | null {
  for (const key of keys) {
    // Matches <meta property="og:title" content="..."> in either attribute order.
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']*)["']`, 'i')
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${key}["']`, 'i')
    const match = html.match(re1) || html.match(re2)
    if (match) return match[1]
  }
  return null
}

/** http(s) addresses out on the internet. Not this server, its network, or a bare IP in a private range. */
export function isPublicUrl(url: URL): boolean {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (host.startsWith('[')) return false // IPv6 literal: nobody shares such links
  if (!host.includes('.') || /\.(localhost|local|internal|lan|home|corp)$/.test(host)) return false
  const ip = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host) // new URL() already turned 0x7f.1, 2130706433… into this form
  if (!ip) return true
  const [a, b] = [Number(ip[1]), Number(ip[2])]
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168))
}

const MAX_REDIRECTS = 5

/** The start of an HTML page (at most 500 kB) and where it was found, or null. Checks every redirect on the way. */
export async function fetchPage(rawUrl: string): Promise<{ html: string; url: URL } | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    let url = new URL(rawUrl)
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isPublicUrl(url)) return null
      const res = await fetch(url.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WebVibeLinkPreview/1.0)' },
      })
      const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
      if (next) {
        res.body?.cancel().catch(() => {})
        url = new URL(next, url)
        continue
      }
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) return null
      const reader = res.body?.getReader()
      if (!reader) return { html: (await res.text()).slice(0, MAX_HTML_BYTES), url }
      let html = ''
      const decoder = new TextDecoder()
      while (html.length < MAX_HTML_BYTES) {
        const { done, value } = await reader.read()
        if (done) break
        html += decoder.decode(value, { stream: true })
      }
      reader.cancel().catch(() => {})
      return { html, url }
    }
    return null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

// Only ever called server-side, best-effort — a failed/slow fetch must never
// block or fail the message send it's attached to.
export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreview | null> {
  const page = await fetchPage(rawUrl)
  if (!page) return null
  const { html, url } = page
  try {
    const title = extractMeta(html, 'og:title') || html.match(/<title>([^<]*)<\/title>/i)?.[1] || url.hostname
    const description = extractMeta(html, 'og:description', 'description')
    const image = extractMeta(html, 'og:image')
    const siteName = extractMeta(html, 'og:site_name') || url.hostname

    return {
      url: new URL(rawUrl).toString(),
      title: title.trim().slice(0, 200),
      description: description ? description.trim().slice(0, 300) : null,
      image: image ? new URL(image, url).toString() : null,
      siteName,
    }
  } catch {
    return null
  }
}

const URL_RE = /https?:\/\/[^\s]+/i

export function findFirstUrl(text: string | null | undefined): string | null {
  if (!text) return null
  const match = text.match(URL_RE)
  return match ? match[0].replace(/[),.!?]+$/, '') : null
}
