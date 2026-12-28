// Tools the user pinned to the front of the home grid (localStorage, per browser).
export const PINNED_KEY = 'wv-pinned-tools'

export function getPinned(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PINNED_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : []
  } catch {
    return []
  }
}

/** Pin / unpin and return the new list (newest pin last, so pins keep their place). */
export function togglePinned(key: string): string[] {
  const current = getPinned()
  const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key]
  try {
    localStorage.setItem(PINNED_KEY, JSON.stringify(next))
  } catch {
    /* storage blocked — the pin lasts until reload */
  }
  return next
}
