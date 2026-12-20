// 📖 Kho đồ (codex): which items to list, how to search / filter them and the
// plain-Vietnamese explanations shown in an item's detail sheet. Pure data +
// helpers (no React / DOM) so every rule here is unit-tested. Numbers are read
// from the weapon catalogue and DUEL_CONFIG — never copied — so a balance
// change shows up in the codex by itself.

import { DUEL_CONFIG as C } from './config'
import { heldLifetimeMs } from './engine'
import { GLYPHS } from './glyphs'
import {
  BAD_STATUSES,
  CATEGORY_LABEL,
  FUSIONS,
  SIGN_HINT,
  StatusId,
  USE_LABEL,
  UseMode,
  WEAPONS,
  Weapon,
  fusionPartners,
  getWeapon,
} from './weapons'

// ── Entries ──

export interface CodexEntry {
  weapon: Weapon
  /** A Hợp Thể result (never dealt as a card). */
  fusion: boolean
  /** Times the player has drawn / made it (profile.weapons). */
  used: number
  /** A fusion never made yet: name and stats stay hidden, only the recipe shows. */
  locked: boolean
}

/** Every item in the codex (cards first, then fusions), with the player's usage. */
export function codexEntries(usage: Readonly<Record<string, number>>): CodexEntry[] {
  const n = (id: string) => Math.max(0, usage[id] ?? 0)
  return [
    ...WEAPONS.map((weapon) => ({ weapon, fusion: false, used: n(weapon.id), locked: false })),
    ...FUSIONS.map((weapon) => ({ weapon, fusion: true, used: n(weapon.id), locked: n(weapon.id) === 0 })),
  ]
}

/** "đã dùng x/y" across the whole codex. */
export function codexProgress(entries: readonly CodexEntry[]): { used: number; total: number } {
  return { used: entries.filter((e) => e.used > 0).length, total: entries.length }
}

// ── Filters ──

export type CodexFilter = 'all' | 'ranged' | 'melee' | 'shield' | 'eat' | 'summon' | 'fusion'

export const CODEX_FILTERS: { id: CodexFilter; emoji: string; label: string }[] = [
  { id: 'all', emoji: '📚', label: 'Tất cả' },
  { id: 'ranged', emoji: '🎯', label: 'Ném & bắn' },
  { id: 'melee', emoji: '🔨', label: 'Cận chiến' },
  { id: 'shield', emoji: '🛡️', label: 'Khiên' },
  { id: 'eat', emoji: '🍜', label: 'Ăn uống' },
  { id: 'summon', emoji: '🐉', label: 'Triệu hồi' },
  { id: 'fusion', emoji: '⚗️', label: 'Hợp thể' },
]

const USE_GROUP: Record<UseMode, Exclude<CodexFilter, 'all' | 'fusion'>> = {
  throw: 'ranged',
  bow: 'ranged',
  gun: 'ranged',
  beam: 'ranged',
  slam: 'melee',
  slash: 'melee',
  shield: 'shield',
  eat: 'eat',
  summon: 'summon',
  blast: 'ranged',
  snap: 'melee',
}

/** The use-type chip an item belongs to (fusions also belong to 'fusion'). */
export const codexGroup = (w: Weapon): Exclude<CodexFilter, 'all' | 'fusion'> => USE_GROUP[w.use]

export function inFilter(e: CodexEntry, filter: CodexFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'fusion') return e.fusion
  return codexGroup(e.weapon) === filter
}

/** Lower-case, no Vietnamese diacritics (đ → d), single spaces: "Cầu Lửa" → "cau lua". */
export function foldVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

const groupLabel = (w: Weapon) => CODEX_FILTERS.find((f) => f.id === codexGroup(w))?.label ?? ''

/** Text a query is matched against. A locked fusion only gives away its recipe. */
export function searchText(e: CodexEntry): string {
  const w = e.weapon
  const own = FUSIONS.find((f) => f.id === w.id)
  const recipe = own ? own.fusion.map((id) => getWeapon(id).name).join(' ') : ''
  const parts = e.locked
    ? [recipe, 'hop the']
    : [w.name, w.howTo, USE_LABEL[w.use], CATEGORY_LABEL[w.category], groupLabel(w), GLYPHS[w.glyph].label, recipe, e.fusion ? 'hop the' : '']
  return foldVi(parts.join(' '))
}

/** Every word of the query must appear (in any order, diacritics ignored). Empty query matches all. */
export function matchesQuery(e: CodexEntry, query: string): boolean {
  const words = foldVi(query).split(' ').filter(Boolean)
  if (words.length === 0) return true
  const text = searchText(e)
  return words.every((w) => text.includes(w))
}

/** Search ranking: name hits first, then the item's type, then anything in its description. */
export function matchRank(e: CodexEntry, query: string): number {
  const q = foldVi(query)
  if (!q || e.locked) return 2
  if (foldVi(e.weapon.name).includes(q)) return 0
  if (foldVi(`${groupLabel(e.weapon)} ${USE_LABEL[e.weapon.use]} ${CATEGORY_LABEL[e.weapon.category]}`).includes(q)) return 1
  return 2
}

export function filterCodex(
  entries: readonly CodexEntry[],
  opts: { filter: CodexFilter; query: string; unusedOnly?: boolean },
): CodexEntry[] {
  const hits = entries.filter((e) => inFilter(e, opts.filter) && (!opts.unusedOnly || e.used === 0) && matchesQuery(e, opts.query))
  if (!foldVi(opts.query)) return hits
  // Stable: equal ranks keep catalogue order.
  return hits.map((e, i) => ({ e, i, r: matchRank(e, opts.query) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.e)
}

/** How many items each chip would show (ignoring the chip itself, honouring the search). */
export function filterCounts(entries: readonly CodexEntry[], query: string, unusedOnly = false): Record<CodexFilter, number> {
  const out = {} as Record<CodexFilter, number>
  for (const f of CODEX_FILTERS) out[f.id] = filterCodex(entries, { filter: f.id, query, unusedOnly }).length
  return out
}

// ── Numbers ──

/** "1,5 s" — Vietnamese decimal comma, at most one decimal. */
export function fmtSeconds(ms: number): string {
  const s = Math.round(ms / 100) / 10
  return `${String(s).replace('.', ',')} s`
}

/** One-line stat summary used on compact cards. */
export function weaponSummary(w: Weapon): string | null {
  if (w.snap) return `${w.snap.damage} dmg · đánh rơi đồ / khiên`
  if (w.shield?.portal) return 'nuốt đòn · thả lên đầu kẻ ném'
  if (w.shield?.throws) return `${w.shield.charges} lần đỡ · phóng ${w.shield.throws} lần, tự bay về`
  if (w.use === 'blast' && w.projectile) return `${w.projectile.damage} dmg × ${w.ammo ?? 1} · nạp rồi bắn`
  if (w.projectile?.onHit?.id === 'webbed') return `${w.projectile.damage} dmg × ${w.ammo ?? 1} · dính tơ`
  if (w.selfStatus && w.ground) return `${w.ground.damage} dmg · sóng đất + nhanh tay`
  if (w.projectile?.split) return `nổ ${w.projectile.split.count} tia × ${w.projectile.split.damage} dmg`
  if (w.projectile?.returns) return `${w.projectile.damage} dmg · trượt thì bay về`
  if (w.shield?.autoReflect) return 'tự phản đòn · 1 lần'
  if (w.shield?.catch) return 'hút dính đồ ném · ném trả'
  if (w.projectile?.bounces) return `${w.projectile.damage} dmg · nảy khỏi khiên ${w.projectile.bounces} lần`
  if (w.projectile?.pierce) return `${w.projectile.damage} dmg · xuyên khiên`
  if (w.projectile?.onHit?.id === 'soaked') return `${w.projectile.damage} dmg · ướt sũng`
  if (w.projectile?.onHit?.id === 'chill') return `${w.projectile.damage} dmg · lạnh cóng`
  if (w.projectile?.onHit?.id === 'stun') return `${w.projectile.damage} dmg · choáng ${(w.projectile.onHit.durationMs / 1000).toFixed(1)}s`
  if (w.shield?.chillOnBlock) return `${w.shield.charges} lần đỡ · đóng băng kẻ đánh`
  if (w.shield?.healOnBlock) return `${w.shield.charges} lần đỡ · +${w.shield.healOnBlock} mỗi lần`
  if (w.creature?.guardHeal) return `+${w.creature.guardHeal} máu / ${w.creature.fireEveryMs / 1000}s · ${w.creature.lifeMs / 1000}s`
  if (w.lucky) return 'hên xui: Hợp Thể / +máu / nhanh tay'
  if (w.cleanse) return `+${w.heal ?? 0} · giải hiệu ứng xấu`
  if (w.heal && w.status?.id === 'spicy') return `+${w.heal} · đánh +30%`
  if (w.heal && w.status?.id === 'regen') return `+${w.heal} rồi hồi dần`
  if (w.projectile) return `${w.projectile.damage} dmg${w.ammo ? ` × ${w.ammo}` : ''}`
  if (w.ground) return `${w.ground.damage} dmg · sóng đất`
  if (w.beamDps) return `${w.beamDps} dmg/s`
  if (w.shield) return `${w.shield.charges} lần đỡ${w.shield.reflect ? ' · phản đòn' : ''}`
  if (w.heal) return `+${w.heal} máu`
  if (w.creature) return `${w.creature.hp} máu · bắn mỗi ${(w.creature.fireEveryMs / 1000).toFixed(1)}s`
  return null
}

export interface CodexStat {
  label: string
  value: string
  /** 0..1 compared with the strongest item in the codex for this stat (bar), when it makes sense. */
  rel?: number
}

const ALL = [...WEAPONS, ...FUSIONS]

/** Damage one use can deal at most (before drawing quality / combo). */
export function totalDamage(w: Weapon): number {
  if (w.snap) return w.snap.damage
  if (w.projectile) {
    const p = w.projectile
    const shots = w.use === 'gun' || w.use === 'blast' ? w.ammo ?? 1 : w.use === 'slash' ? C.slash.waves : 1
    return p.damage * shots + (p.split ? p.split.count * p.split.damage : 0)
  }
  if (w.ground) return w.ground.damage
  if (w.beamDps && w.ammo) return Math.round((w.beamDps * w.ammo) / 1000)
  if (w.creature && !w.creature.guardHeal) return w.creature.fire.damage * Math.floor(w.creature.lifeMs / w.creature.fireEveryMs)
  return 0
}

/** Healing one use can give at most. */
export function totalHeal(w: Weapon): number {
  let h = w.heal ?? 0
  if (w.status?.id === 'regen') h += C.regen.perTick * Math.floor(w.status.durationMs / C.regen.everyMs)
  if (w.shield?.healOnBlock) h += w.shield.healOnBlock * w.shield.charges
  if (w.creature?.guardHeal) h += w.creature.guardHeal * Math.floor(w.creature.lifeMs / w.creature.fireEveryMs)
  return h
}

const MAX_DAMAGE = Math.max(...ALL.map(totalDamage))
const MAX_HEAL = Math.max(...ALL.map(totalHeal))
const MAX_SPEED = Math.max(...ALL.map((w) => w.projectile?.speed ?? w.ground?.speed ?? 0))

const rel = (v: number, max: number) => (max > 0 ? Math.min(1, v / max) : 0)

/** Detail-sheet stats, in reading order. Values are short and meant for font-mono. */
export function codexStats(w: Weapon): CodexStat[] {
  const out: CodexStat[] = []
  const dmg = totalDamage(w)
  const p = w.projectile
  if (p) {
    let value = `${p.damage}`
    if ((w.use === 'gun' || w.use === 'blast') && w.ammo) value = `${p.damage} × ${w.ammo} phát`
    else if (w.use === 'slash') value = `${p.damage} × ${C.slash.waves} vết`
    if (p.split) value = `${p.damage} + ${p.split.count}×${p.split.damage}`
    out.push({ label: 'Sát thương', value, rel: rel(dmg, MAX_DAMAGE) })
  } else if (w.ground) out.push({ label: 'Sát thương', value: `${w.ground.damage}`, rel: rel(dmg, MAX_DAMAGE) })
  else if (w.beamDps) out.push({ label: 'Sát thương', value: `${w.beamDps}/giây`, rel: rel(dmg, MAX_DAMAGE) })
  else if (w.snap) out.push({ label: 'Sát thương', value: `${w.snap.damage}`, rel: rel(dmg, MAX_DAMAGE) })
  else if (w.creature && !w.creature.guardHeal) out.push({ label: 'Sát thương', value: `${w.creature.fire.damage}/phát`, rel: rel(dmg, MAX_DAMAGE) })

  const heal = totalHeal(w)
  if (heal > 0) out.push({ label: 'Hồi máu', value: `+${heal}`, rel: rel(heal, MAX_HEAL) })

  const speed = p?.speed ?? w.ground?.speed
  if (speed) out.push({ label: 'Tốc độ bay', value: `${speed} m/s`, rel: rel(speed, MAX_SPEED) })

  if (w.shield) {
    out.push({ label: 'Đỡ được', value: `${w.shield.charges} đòn` })
  }
  out.push({ label: 'Trên tay', value: heldLifeLabel(w) })
  if (w.beamDps && w.ammo) out.push({ label: 'Thời lượng tia', value: fmtSeconds(w.ammo) })
  if (w.creature) {
    out.push({ label: 'Máu', value: `${w.creature.hp}` })
    out.push({ label: 'Ở lại', value: fmtSeconds(w.creature.lifeMs) })
    out.push({ label: w.creature.guardHeal ? 'Hồi mỗi' : 'Bắn mỗi', value: fmtSeconds(w.creature.fireEveryMs) })
  }
  const cd = C.drawCooldownMs[w.category]
  // No bar: a longer cooldown is worse, so a "fuller" bar would read the wrong way.
  out.push({ label: 'Hồi chiêu vẽ', value: fmtSeconds(cd) })
  return out
}

/** How long the item stays in your hand: a shield fades (longer for a cleaner drawing); everything else is kept until used. */
export function heldLifeLabel(w: Weapon): string {
  const lo = heldLifetimeMs(w, 0)
  const hi = heldLifetimeMs(w, 1)
  if (lo === null || hi === null) return w.use === 'gun' ? 'tới khi hết đạn' : w.use === 'beam' ? 'tới khi hết tia' : 'tới khi dùng'
  return `${fmtSeconds(lo)} – ${fmtSeconds(hi)}`
}

/** "×0,7–1,2": how much a drawing's quality scales the item's power. */
export function qualityRange(): string {
  const lo = C.qualityPowerMin
  const hi = C.qualityPowerMin + C.qualityPowerRange
  return `×${String(lo).replace('.', ',')}–${String(hi).replace('.', ',')}`
}

// ── Status effects in plain Vietnamese ──

export const STATUS_INFO: Record<StatusId, { emoji: string; name: string; desc: string; bad: boolean }> = {
  stun: { emoji: '💫', name: 'Choáng', desc: 'Rơi món đang cầm và không vẽ được bùa cho tới khi hết choáng.', bad: true },
  stink: { emoji: '🤢', name: 'Bốc mùi', desc: 'Mùi thối bám theo người — rối tay, vẽ chậm và dễ vẽ hỏng hơn.', bad: true },
  soaked: {
    emoji: '💦',
    name: 'Ướt sũng',
    desc: `Hồi chiêu vẽ lâu gấp ${String(C.soakedCooldown).replace('.', ',')} lần.`,
    bad: true,
  },
  chill: {
    emoji: '🥶',
    name: 'Lạnh cóng',
    desc: `Lá bài quay lại chậm gấp ${String(C.chill.spin).replace('.', ',')} lần, hồi chiêu vẽ lâu gấp ${String(C.chill.cooldown).replace('.', ',')} lần.`,
    bad: true,
  },
  haste: { emoji: '⚡', name: 'Tăng tốc', desc: 'Lá bài quay lại và hồi chiêu vẽ nhanh gấp đôi.', bad: false },
  regen: {
    emoji: '🍜',
    name: 'Hồi dần',
    desc: `+${C.regen.perTick} máu mỗi ${fmtSeconds(C.regen.everyMs)}.`,
    bad: false,
  },
  spicy: { emoji: '🌶️', name: 'Cay xé lưỡi', desc: `Đòn của bạn đau hơn ${Math.round((C.spicyDamage - 1) * 100)}%.`, bad: false },
  webbed: {
    emoji: '🕸️',
    name: 'Dính tơ',
    desc: `Không nghiêng né được, đồ bạn ném / bắn bay chậm còn ${Math.round(C.heroes.webbedSpeed * 100)}% (đối thủ dễ đỡ).`,
    bad: true,
  },
}

export interface CodexEffect {
  id: StatusId
  durationMs: number
  /** Who gets it: the opponent (on hit / on block) or you (eat). */
  on: 'enemy' | 'self'
  /** When it happens, e.g. "khi trúng". */
  when: string
}

/** Status effects an item gives, and to whom. */
export function codexEffects(w: Weapon): CodexEffect[] {
  const out: CodexEffect[] = []
  const hit = w.projectile?.onHit ?? w.ground?.onHit
  if (hit) out.push({ id: hit.id, durationMs: hit.durationMs, on: 'enemy', when: 'khi trúng' })
  const fire = w.creature?.fire.onHit
  if (fire) out.push({ id: fire.id, durationMs: fire.durationMs, on: 'enemy', when: 'mỗi phát trúng' })
  if (w.shield?.chillOnBlock) out.push({ id: 'chill', durationMs: w.shield.chillOnBlock, on: 'enemy', when: 'khi đỡ được đòn' })
  if (w.status) out.push({ id: w.status.id, durationMs: w.status.durationMs, on: 'self', when: 'khi ăn' })
  if (w.selfStatus) out.push({ id: w.selfStatus.id, durationMs: w.selfStatus.durationMs, on: 'self', when: 'khi dùng' })
  return out
}

/** Extra rule lines that aren't a status (cleanse, reflect, homing…). */
export function codexTraits(w: Weapon): string[] {
  const t: string[] = []
  const p = w.projectile
  if (p?.homing) t.push(p.homing >= 10 ? '🧭 Tự bám đuổi rất gắt — gần như không né được' : '🧭 Tự lượn theo đối thủ')
  if (p && p.gravity >= 0.5) t.push('🌀 Bay vồng, rơi nhanh — ném hơi cao lên')
  if (p && p.gravity === 0 && !p.homing) t.push('➡️ Bay thẳng, không rơi')
  if (p?.split) t.push(`🎆 Sau ${fmtSeconds(p.split.afterMs)} nổ thành ${p.split.count} tia`)
  if (p?.returns) t.push('↩️ Trượt thì bay về tay, ném lại được')
  if (p?.pierce) t.push(`🪨 Xuyên qua khiên, giữ ${Math.round(p.pierce * 100)}% sát thương`)
  if (p?.bounces) t.push(`🔁 Bị khiên chặn thì nảy lại ${p.bounces} lần`)
  if (p?.chaos) t.push('🎲 Trúng rồi mới biết: mổ, đẻ trứng, phản chủ hoặc hoá khổng lồ')
  if (w.ground) t.push('〰️ Sóng chạy sát đất — khiên phải hạ thấp mới đỡ được')
  if (w.shield?.reflect) t.push('🏓 Vung đúng lúc đòn tới để đánh bật ngược lại')
  if (w.shield?.autoReflect) t.push('🪞 Tự dội ngược đòn bay tới, không cần vung')
  if (w.shield?.catch) t.push('🧲 Hút dính đồ bị ném tới — món đó vào tay bạn')
  if (w.shield?.sweep) t.push('🍃 Chặn sóng đất ở mọi độ cao; phẩy đúng lúc thì không mất lượt đỡ')
  if (w.shield?.healOnBlock) t.push(`🟩 Mỗi lần đỡ hồi ${w.shield.healOnBlock} máu`)
  if (w.sign) t.push(`${SIGN_HINT[w.sign].emoji} Ra dấu tay (camera): ${SIGN_HINT[w.sign].text.toLowerCase()} · Chạm: ${SIGN_HINT[w.sign].touch.toLowerCase()}`)
  if (w.shield?.throws) t.push(`🥏 Nắm chặt vung lên để phóng — trúng hay trượt cũng tự bay về tay (tối đa ${w.shield.throws} lần)`)
  if (w.shield?.portal) t.push('🌀 Nuốt đòn bay tới rồi thả từ trên trời xuống đầu kẻ ném — khiên của họ không đỡ được')
  if (w.use === 'blast') t.push(`🔋 Giữ ${fmtSeconds(C.heroes.blastChargeMs)} để nạp đầy; thả sớm thì bắn yếu hơn`)
  if (w.snap) t.push('🫰 Trúng ngay lập tức, đánh rơi món đối thủ đang cầm (kể cả khiên) — chỉ né được bằng nghiêng người đúng lúc')
  if (w.cleanse) t.push(`🧼 Xoá ${BAD_STATUSES.map((s) => STATUS_INFO[s].name.toLowerCase()).join(', ')}`)
  if (w.lucky) t.push('🧧 Mở ra hên xui: vũ khí Hợp Thể, nhiều máu, tay nhanh — hoặc tiền âm phủ')
  if (w.creature?.guardHeal) t.push('🐾 Ngồi cạnh bạn hồi máu, không bắn — đối thủ phải hạ nó')
  else if (w.creature) t.push('🎯 Ném trúng sinh vật của địch để hạ nó')
  return t
}

// ── Counters ──

export interface CodexCounter {
  why: string
  ids: string[]
}

const CARDS = WEAPONS
const isMissile = (w: Weapon) => !!w.projectile && (w.use === 'throw' || w.use === 'bow' || w.use === 'gun' || w.use === 'slash' || w.use === 'blast')

/**
 * "Khắc chế bởi…": dealt cards that beat this item, derived from the rules
 * (reflect / catch / pierce / sweep / cleanse…), so they stay true after a rebalance.
 */
export function counteredBy(w: Weapon): CodexCounter[] {
  const out: CodexCounter[] = []
  const add = (why: string, ids: string[]) => {
    const list = ids.filter((id) => id !== w.id).slice(0, 4)
    if (list.length) out.push({ why, ids: list })
  }
  const p = w.projectile
  if (isMissile(w) && p) {
    if (p.pierce) {
      add('Khiên nam châm không bị xuyên', CARDS.filter((x) => x.shield?.catch).map((x) => x.id))
    } else {
      add('Đánh bật đòn ngược về người ném', CARDS.filter((x) => x.shield?.reflect || x.shield?.autoReflect).map((x) => x.id))
      if (w.use === 'throw' && !p.split) add('Hút dính rồi ném trả', CARDS.filter((x) => x.shield?.catch).map((x) => x.id))
    }
    if (p.split) {
      add(
        'Khiên to che được nhiều tia',
        CARDS.filter((x) => (x.shield?.radius ?? 0) >= 0.3)
          .sort((a, b) => (b.shield?.radius ?? 0) - (a.shield?.radius ?? 0))
          .map((x) => x.id),
      )
    }
  }
  if (w.ground) add('Chặn sóng đất ở mọi độ cao', CARDS.filter((x) => x.shield?.sweep).map((x) => x.id))
  if (w.beamDps) {
    add(
      'Khiên to dễ chắn ngang tia',
      CARDS.filter((x) => x.shield)
        .sort((a, b) => (b.shield?.radius ?? 0) - (a.shield?.radius ?? 0))
        .map((x) => x.id),
    )
  }
  if (w.snap) {
    // No shield stops a snap: knock the gauntlet out of their hand first — or lean away right on the snap.
    add('Choáng làm rơi găng trước khi kịp búng (hoặc nghiêng né đúng lúc)', CARDS.filter((x) => (x.projectile?.onHit ?? x.ground?.onHit)?.id === 'stun').map((x) => x.id))
  }
  if (w.creature) {
    add(
      'Ném trúng để hạ — món nặng đô hạ nhanh nhất',
      CARDS.filter((x) => x.use === 'throw' && x.projectile && !x.projectile.chaos)
        .sort((a, b) => (b.projectile?.damage ?? 0) - (a.projectile?.damage ?? 0))
        .map((x) => x.id),
    )
  }
  if (w.shield) {
    // A magnet stops the pebble outright (the engine never pierces a catching shield).
    if (!w.shield.catch) add('Xuyên qua khiên', CARDS.filter((x) => x.projectile?.pierce).map((x) => x.id))
    add('Nổ nhiều tia, khiên khó đỡ hết', CARDS.filter((x) => x.projectile?.split).map((x) => x.id))
    if (!w.shield.sweep) add('Sóng đất luồn dưới khiên giơ cao', CARDS.filter((x) => x.ground).map((x) => x.id))
  }
  if (w.use === 'eat' || w.use === 'summon' || w.shield) {
    // Stun drops whatever you hold — food half-eaten, a shield, a creature not yet released.
    add('Choáng làm rơi món đang cầm', CARDS.filter((x) => (x.projectile?.onHit ?? x.ground?.onHit)?.id === 'stun').map((x) => x.id))
  }
  const bad = codexEffects(w).find((e) => e.on === 'enemy' && BAD_STATUSES.includes(e.id))
  if (bad) add(`Uống vào là hết ${STATUS_INFO[bad.id].name.toLowerCase()}`, CARDS.filter((x) => x.cleanse).map((x) => x.id))
  return out
}

// ── Fusion recipes ──

export interface CodexRecipe {
  /** The two cards. */
  parts: [string, string]
  result: string
}

/** Recipes this item takes part in: its own (for a fusion) or what it fuses into (for a card). */
export function codexRecipes(w: Weapon): CodexRecipe[] {
  const own = FUSIONS.find((f) => f.id === w.id)
  if (own) return [{ parts: [own.fusion[0], own.fusion[1]], result: own.id }]
  return fusionPartners(w.id).map(({ partner, result }) => ({ parts: [w.id, partner], result }))
}

/** Practice deck after pressing "Mang vào trận tập" (fusion → its two cards; card → toggled in). */
export function practiceDeckWith(deck: readonly string[], w: Weapon, max: number): string[] {
  const own = FUSIONS.find((f) => f.id === w.id)
  if (own) {
    const merged = [...own.fusion, ...deck.filter((id) => !own.fusion.includes(id))]
    return merged.slice(0, max)
  }
  if (deck.includes(w.id)) return deck.filter((id) => id !== w.id)
  if (deck.length >= max) return [...deck]
  return [...deck, w.id]
}

/** Is the item (or both cards of its recipe) already in the practice deck? */
export function inPracticeDeck(deck: readonly string[], w: Weapon): boolean {
  const own = FUSIONS.find((f) => f.id === w.id)
  return own ? own.fusion.every((id) => deck.includes(id)) : deck.includes(w.id)
}
