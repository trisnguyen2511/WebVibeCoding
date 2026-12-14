// Search helpers for Task Queue clusters (server-side only).
// `nameSearch` is a lowercase, accent-free copy of the cluster name stored
// inside the snapshot's `data`, so the DB can match "dac biet" → "Đặc biệt".

export function toSearchKey(s: string): string {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().trim()
}

/** Split into PostgREST-safe tokens (letters/digits only), joined by `*` wildcards. */
export function toLikePattern(s: string): string | null {
  // Built at runtime: the `u` flag isn't allowed in literals with the ES5 TS target
  const tokens = s.toLowerCase().match(new RegExp('[\\p{L}\\p{N}]+', 'gu'))
  return tokens && tokens.length ? `*${tokens.join('*')}*` : null
}
