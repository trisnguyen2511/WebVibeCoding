/** UTF-8 text → Base64. */
export function encodeBase64(text: string): string {
  let bin = ''
  new TextEncoder().encode(text).forEach((b) => { bin += String.fromCharCode(b) })
  return btoa(bin)
}

/** Base64 or Base64URL (padding optional) → UTF-8 text. Throws on anything else. */
export function decodeBase64(code: string): string {
  const bin = atob(code.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''))
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}
