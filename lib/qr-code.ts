// What goes into a QR code, and what one turns out to hold when scanned.
import { parseVietQr, type ScannedTransfer } from './vietqr'

/** Past this, phones struggle to read the code off a screen. */
export const DENSE_BYTES = 500
/** Fits the largest QR version at error level L (2953), with room to spare. */
export const MAX_BYTES = 2800

export const byteLength = (text: string) => new TextEncoder().encode(text).length

// ── Making ───────────────────────────────────────────────────────

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass'

export interface Wifi {
  ssid: string
  password: string
  security: WifiSecurity
  hidden: boolean
}

const escapeWifi = (s: string) => s.replace(/([\\;,:"])/g, '\\$1')

export function wifiPayload({ ssid, password, security, hidden }: Wifi): string | null {
  if (!ssid || (security !== 'nopass' && !password)) return null
  const secret = security === 'nopass' ? '' : `P:${escapeWifi(password)};`
  return `WIFI:T:${security};S:${escapeWifi(ssid)};${secret}${hidden ? 'H:true;' : ''};`
}

export interface Contact {
  name: string
  phone: string
  email: string
  org: string
}

const escapeCard = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n')

export function contactPayload(c: Contact): string | null {
  const [name, phone, email, org] = [c.name, c.phone, c.email, c.org].map((s) => s.trim())
  if (!name || !(phone || email)) return null
  return [
    'BEGIN:VCARD', 'VERSION:3.0', `N:${escapeCard(name)};;;;`, `FN:${escapeCard(name)}`,
    org && `ORG:${escapeCard(org)}`, phone && `TEL;TYPE=CELL:${phone.replace(/[^\d+]/g, '')}`, email && `EMAIL:${escapeCard(email)}`,
    'END:VCARD',
  ].filter(Boolean).join('\n')
}

/** "shop.vn/menu" → true: phones show it as plain text unless it starts with https://. */
export function missingScheme(text: string): boolean {
  return /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]\S*)?$/i.test(text.trim())
}

// ── Reading ──────────────────────────────────────────────────────

export type Scanned =
  | { kind: 'url'; url: string; host: string }
  | ({ kind: 'wifi' } & Wifi)
  | ({ kind: 'transfer' } & ScannedTransfer)
  | ({ kind: 'contact' } & Contact)
  | { kind: 'text' }

/** "A:x;B:y\;z;" → { A: 'x', B: 'y;z' } */
function readWifi(text: string): Wifi | null {
  const fields: Record<string, string> = {}
  for (const [, key, value] of Array.from(text.slice(5).matchAll(/([A-Z]+):((?:\\.|[^\\;])*);/gi))) fields[key.toUpperCase()] = value.replace(/\\(.)/g, '$1')
  if (!fields.S) return null
  const type = (fields.T ?? '').toUpperCase()
  const security: WifiSecurity = !fields.P || type === 'NOPASS' ? 'nopass' : type === 'WEP' ? 'WEP' : 'WPA'
  return { ssid: fields.S, password: fields.P ?? '', security, hidden: fields.H?.toLowerCase() === 'true' }
}

function readContact(text: string): Contact | null {
  const line = (name: string) => {
    const raw = text.match(new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*)$`, 'mi'))?.[1].trim() ?? ''
    return raw.replace(/\\n/gi, ' ').replace(/\\(.)/g, '$1')
  }
  const contact = { name: line('FN') || line('N').replace(/;+/g, ' ').trim(), phone: line('TEL'), email: line('EMAIL'), org: line('ORG') }
  return contact.name || contact.phone || contact.email ? contact : null
}

export function readScanned(text: string): Scanned {
  const t = text.trim()
  if (/^https?:\/\/\S+$/i.test(t)) {
    try {
      const { host } = new URL(t)
      return { kind: 'url', url: t, host }
    } catch { /* not a real address */ }
  }
  if (/^WIFI:/i.test(t)) {
    const wifi = readWifi(t)
    if (wifi) return { kind: 'wifi', ...wifi }
  }
  if (/^BEGIN:VCARD/i.test(t)) {
    const contact = readContact(t)
    if (contact) return { kind: 'contact', ...contact }
  }
  const transfer = parseVietQr(t)
  return transfer ? { kind: 'transfer', ...transfer } : { kind: 'text' }
}
