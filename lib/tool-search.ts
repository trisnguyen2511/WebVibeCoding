// One search used by both the home grid and the "/" command palette, so they
// always agree. Accent-insensitive ("xi dach" finds "Xì Dách"), every word of
// the query must match, and games inside the two hub pages are findable too.
import { boardGames } from '@/lib/board-games-registry'
import { games } from '@/lib/games-registry'
import type { QuickAnswer } from '@/lib/quick-answer'
import { tools, type Tool, type ToolCategory } from '@/lib/tools-registry'

export interface SearchItem {
  key: string
  name: string
  icon: string
  description: string
  category: ToolCategory
  href: string
  keywords?: string
  added?: string
  updated?: string
}

export function toolItem(t: Tool): SearchItem {
  return { key: t.slug, name: t.name, icon: t.icon, description: t.description, category: t.category, href: `/tools/${t.slug}`, keywords: t.keywords, added: t.added, updated: t.updated }
}

export const TOOL_ITEMS: SearchItem[] = tools.map(toolItem)

/** Games reachable only through a hub page — listed when searching, not on the bare grid. */
export const NESTED_ITEMS: SearchItem[] = [
  ...games.map((g) => ({ key: `games/${g.slug}`, name: g.name, icon: g.icon, description: g.description, category: 'game' as const, href: `/tools/games/${g.slug}` })),
  ...boardGames.map((g) => ({ key: g.slug, name: g.name, icon: g.icon, description: g.description, category: 'game' as const, href: g.href })),
]

const FRESH_DAYS = 14

/** What a card should announce at `now`: a tool that just arrived, or one that just got better. */
export function freshTag(item: Pick<SearchItem, 'added' | 'updated'>, now: number): 'Mới' | 'Nâng cấp' | null {
  const recent = (day?: string) => {
    const at = day ? Date.parse(`${day}T00:00:00Z`) : NaN
    return !Number.isNaN(at) && now >= at - 86_400_000 && now - at < FRESH_DAYS * 86_400_000
  }
  return recent(item.added) ? 'Mới' : recent(item.updated) ? 'Nâng cấp' : null
}

/** Lowercase, no Vietnamese diacritics. */
export function normalizeText(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim()
}

function wordScore(item: SearchItem, word: string): number {
  const name = normalizeText(item.name)
  if (name.startsWith(word)) return 4
  if (name.split(/\s+/).some((w) => w.startsWith(word))) return 3
  if (name.includes(word)) return 2
  if (normalizeText(`${item.keywords ?? ''} ${item.description} ${item.category}`).includes(word)) return 1
  return 0
}

/** Items matching every word of the query, best match first (ties keep their order). */
export function searchItems(items: SearchItem[], query: string): SearchItem[] {
  const words = normalizeText(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return items
  return items
    .map((item) => {
      const scores = words.map((w) => wordScore(item, w))
      return { item, score: scores.some((s) => s === 0) ? 0 : scores.reduce((a, b) => a + b, 0) }
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.item)
}

/** Stable re-order: items whose key is in `order` first, in that order. */
export function rankBy(items: SearchItem[], order: string[]): SearchItem[] {
  const rank = (i: SearchItem) => {
    const r = order.indexOf(i.key)
    return r === -1 ? Infinity : r
  }
  return items.slice().sort((a, b) => {
    const ra = rank(a)
    const rb = rank(b)
    return ra === rb ? 0 : ra - rb
  })
}

/** Where to go on from the answers shown, each opened with the question filled in when the tool can take it. */
export const toolsFor = (answers: QuickAnswer[]): SearchItem[] =>
  answers.flatMap((a) => TOOL_ITEMS.filter((t) => t.key === a.slug).map((t) => ({ ...t, href: a.href })))
