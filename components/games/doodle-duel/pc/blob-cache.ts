// In-memory cache of downloaded asset files (HDRIs, PBR maps; ~2 MB in all),
// kept for the life of the tab. The static files are served with
// "max-age=0, must-revalidate", so without it every match re-checked each file
// with the server before the arena could appear. With it, a second match (or a
// rematch) builds its textures straight from memory.
// One download per URL, shared by every caller; a failed one is forgotten so
// the next match retries. Aborting (leaving the match while it loads) only
// stops that caller from waiting: the shared download finishes for the next one.

const cache = new Map<string, Promise<Blob>>()

function download(url: string): Promise<Blob> {
  let p = cache.get(url)
  if (!p) {
    p = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`asset ${url}: ${res.status}`)
      return res.blob()
    })
    cache.set(url, p)
    p.catch(() => {
      if (cache.get(url) === p) cache.delete(url)
    })
  }
  return p
}

function abortError(): Error {
  const e = new Error('aborted')
  e.name = 'AbortError'
  return e
}

/** The file at `url` (downloaded once per tab). Rejects with an AbortError as soon as `signal` aborts. */
export function cachedBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  if (signal?.aborted) return Promise.reject(abortError())
  const p = download(url)
  if (!signal) return p
  return new Promise<Blob>((resolve, reject) => {
    const onAbort = () => reject(abortError())
    signal.addEventListener('abort', onAbort, { once: true })
    p.then(
      (b) => {
        signal.removeEventListener('abort', onAbort)
        resolve(b)
      },
      (e: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(e)
      },
    )
  })
}

/** Test hook: forget every cached file. */
export function clearBlobCache() {
  cache.clear()
}
