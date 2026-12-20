import {
  CODEX_FILTERS,
  STATUS_INFO,
  codexEffects,
  codexEntries,
  codexProgress,
  codexRecipes,
  codexStats,
  heldLifeLabel,
  codexTraits,
  counteredBy,
  filterCodex,
  filterCounts,
  fmtSeconds,
  foldVi,
  inPracticeDeck,
  matchesQuery,
  practiceDeckWith,
  qualityRange,
  totalDamage,
  totalHeal,
  weaponSummary,
} from '@/lib/games/doodle-duel/codex'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import { FUSIONS, WEAPONS, getWeapon } from '@/lib/games/doodle-duel/weapons'

const entry = (id: string, used = 0) => codexEntries({ [id]: used }).find((e) => e.weapon.id === id)!

describe('doodle-duel codex', () => {
  it('lists every card and every fusion once; unmade fusions are locked', () => {
    const all = codexEntries({ 'fire-arrow': 2, fireball: 3 })
    expect(all).toHaveLength(WEAPONS.length + FUSIONS.length)
    expect(new Set(all.map((e) => e.weapon.id)).size).toBe(all.length)
    expect(all.find((e) => e.weapon.id === 'fire-arrow')).toMatchObject({ fusion: true, locked: false, used: 2 })
    expect(all.find((e) => e.weapon.id === 'ice-arrow')).toMatchObject({ fusion: true, locked: true, used: 0 })
    expect(all.find((e) => e.weapon.id === 'dart')).toMatchObject({ fusion: false, locked: false, used: 0 })
    expect(codexProgress(all)).toEqual({ used: 2, total: all.length })
  })

  it('ignores negative / junk usage counts', () => {
    expect(codexEntries({ fireball: -4 }).find((e) => e.weapon.id === 'fireball')!.used).toBe(0)
  })

  it('folds Vietnamese diacritics and đ', () => {
    expect(foldVi('Quả Cầu Lửa')).toBe('qua cau lua')
    expect(foldVi('  Đèn   Ông Sao ')).toBe('den ong sao')
    expect(foldVi('KHIÊN')).toBe('khien')
  })

  it('search is diacritic-insensitive and needs every word', () => {
    expect(matchesQuery(entry('fireball'), 'cau lua')).toBe(true)
    expect(matchesQuery(entry('fireball'), 'Cầu  LỬA')).toBe(true)
    expect(matchesQuery(entry('fireball'), 'lua khien')).toBe(false)
    expect(matchesQuery(entry('star-shield'), 'khien')).toBe(true)
    // the use-type chip name too: every shield answers "khiên"
    expect(matchesQuery(entry('magnet'), 'khien')).toBe(true)
    expect(matchesQuery(entry('thunder-hammer'), 'can chien')).toBe(true)
    expect(matchesQuery(entry('dart'), '')).toBe(true)
    // the glyph name is searchable too
    expect(matchesQuery(entry('magnet'), 'trai tim')).toBe(true)
  })

  it('a locked fusion only reveals its recipe to search', () => {
    expect(matchesQuery(entry('ice-arrow'), 'mui ten bang')).toBe(false)
    expect(matchesQuery(entry('ice-arrow'), 'cau tuyet')).toBe(true)
    expect(matchesQuery(entry('ice-arrow', 1), 'mui ten bang')).toBe(true)
  })

  it('filters by use type; every card lands in exactly one use chip', () => {
    const all = codexEntries({})
    const useChips = CODEX_FILTERS.filter((f) => f.id !== 'all' && f.id !== 'fusion')
    for (const e of all) {
      expect(useChips.filter((f) => filterCodex([e], { filter: f.id, query: '' }).length === 1)).toHaveLength(1)
    }
    const shields = filterCodex(all, { filter: 'shield', query: '' })
    expect(shields.every((e) => e.weapon.use === 'shield')).toBe(true)
    expect(filterCodex(all, { filter: 'fusion', query: '' })).toHaveLength(FUSIONS.length)
    expect(filterCodex(all, { filter: 'melee', query: '' }).map((e) => e.weapon.use).sort()).toEqual(
      all.filter((e) => e.weapon.use === 'slam' || e.weapon.use === 'slash' || e.weapon.use === 'snap').map((e) => e.weapon.use).sort(),
    )
  })

  it('ranks name hits, then type hits, before description hits', () => {
    const hits = filterCodex(codexEntries({}), { filter: 'all', query: 'khien' })
    expect(hits[0].weapon.id).toBe('star-shield')
    const firstNonShield = hits.findIndex((e) => e.weapon.use !== 'shield')
    expect(hits.slice(firstNonShield).every((e) => e.weapon.use !== 'shield')).toBe(true)
  })

  it('"chưa dùng" hides used items; counts follow the search', () => {
    const all = codexEntries({ fireball: 1 })
    expect(filterCodex(all, { filter: 'all', query: '', unusedOnly: true }).some((e) => e.weapon.id === 'fireball')).toBe(false)
    const counts = filterCounts(all, 'khien')
    expect(counts.all).toBe(filterCodex(all, { filter: 'all', query: 'khien' }).length)
    expect(counts.shield).toBeGreaterThan(0)
    expect(counts.summon).toBe(0)
  })

  it('formats seconds with a Vietnamese decimal comma', () => {
    expect(fmtSeconds(1500)).toBe('1,5 s')
    expect(fmtSeconds(2000)).toBe('2 s')
    expect(qualityRange()).toBe('×0,7–1,2')
  })

  it('every item has stats incl. the draw cooldown of its category', () => {
    for (const w of [...WEAPONS, ...FUSIONS]) {
      const stats = codexStats(w)
      const cd = stats.find((s) => s.label === 'Hồi chiêu vẽ')
      expect(cd?.value).toBe(fmtSeconds(DUEL_CONFIG.drawCooldownMs[w.category]))
      expect(cd?.rel).toBeUndefined()
      for (const s of stats) if (s.rel !== undefined) expect(s.rel).toBeGreaterThanOrEqual(0)
      for (const s of stats) if (s.rel !== undefined) expect(s.rel).toBeLessThanOrEqual(1)
      expect(weaponSummary(w)).not.toBeNull()
    }
  })

  it('says how long an item stays in your hand: shields fade, attacks are kept until used', () => {
    const shield = codexStats(getWeapon('star-shield')).find((s) => s.label === 'Trên tay')
    expect(shield?.value).toMatch(/s – .*s$/)
    expect(heldLifeLabel(getWeapon('dart'))).toBe('tới khi dùng')
    expect(heldLifeLabel(getWeapon('water-gun'))).toBe('tới khi hết đạn')
    expect(heldLifeLabel(getWeapon('laser-glasses'))).toBe('tới khi hết tia')
  })

  it('reads damage and healing from the data', () => {
    const gun = getWeapon('water-gun')
    expect(totalDamage(gun)).toBe(gun.projectile!.damage * gun.ammo!)
    expect(codexStats(gun)[0].value).toBe(`${gun.projectile!.damage} × ${gun.ammo} phát`)
    const fw = getWeapon('fireworks')
    expect(totalDamage(fw)).toBe(fw.projectile!.damage + fw.projectile!.split!.count * fw.projectile!.split!.damage)
    expect(totalHeal(getWeapon('banh-mi'))).toBe(getWeapon('banh-mi').heal)
    const pho = getWeapon('pho-bo')
    expect(totalHeal(pho)).toBe(pho.heal! + DUEL_CONFIG.regen.perTick * Math.floor(pho.status!.durationMs / DUEL_CONFIG.regen.everyMs))
    expect(totalHeal(getWeapon('banh-chung'))).toBe(10)
  })

  it('says who gets each status effect', () => {
    expect(codexEffects(getWeapon('durian'))).toEqual([{ id: 'stink', durationMs: 5000, on: 'enemy', when: 'khi trúng' }])
    expect(codexEffects(getWeapon('milk-tea'))[0]).toMatchObject({ id: 'haste', on: 'self' })
    expect(codexEffects(getWeapon('ice-wall'))[0]).toMatchObject({ id: 'chill', on: 'enemy', when: 'khi đỡ được đòn' })
    expect(codexEffects(getWeapon('ong-gia-tuyet'))[0]).toMatchObject({ id: 'chill', on: 'enemy' })
    expect(codexEffects(getWeapon('thunder-hammer'))[0]).toMatchObject({ id: 'stun' })
    expect(codexEffects(getWeapon('banh-mi'))).toEqual([])
    for (const info of Object.values(STATUS_INFO)) expect(info.desc.length).toBeGreaterThan(10)
  })

  it('lists rule traits', () => {
    expect(codexTraits(getWeapon('slingshot')).join(' ')).toMatch(/Xuyên qua khiên/)
    expect(codexTraits(getWeapon('cocoa')).join(' ')).toMatch(/choáng/)
    expect(codexTraits(getWeapon('paper-dragon')).join(' ')).toMatch(/hạ nó/)
  })

  it('counters are real cards, never the item itself, and follow the rules', () => {
    const ids = new Set(WEAPONS.map((w) => w.id))
    for (const w of [...WEAPONS, ...FUSIONS]) {
      for (const c of counteredBy(w)) {
        expect(c.ids.length).toBeGreaterThan(0)
        expect(c.ids.length).toBeLessThanOrEqual(4)
        for (const id of c.ids) {
          expect(ids.has(id)).toBe(true)
          expect(id).not.toBe(w.id)
        }
      }
    }
    const flat = (id: string) => counteredBy(getWeapon(id)).flatMap((c) => c.ids)
    // thrown fireball: reflected by pan / mirror, caught by the magnet
    expect(flat('fireball')).toEqual(expect.arrayContaining(['frying-pan', 'magic-mirror', 'magnet']))
    // a pebble pierces every shield but the magnet
    expect(flat('slingshot')).toEqual(['magnet'])
    // ground waves: the palm fan blocks them at any height
    expect(flat('thunder-hammer')).toContain('palm-fan')
    // shields fear the slingshot
    expect(flat('star-shield')).toContain('slingshot')
    // …but never the magnet, which a pebble can't pierce
    expect(flat('magnet')).not.toContain('slingshot')
    expect(counteredBy(getWeapon('palm-fan')).some((c) => /Sóng đất/.test(c.why))).toBe(false)
    expect(counteredBy(getWeapon('star-shield')).some((c) => /Sóng đất/.test(c.why))).toBe(true)
    // soaking is washed away by cocoa
    expect(flat('water-balloon')).toContain('cocoa')
    // summons get shot down by thrown items
    const shoot = counteredBy(getWeapon('paper-dragon')).find((c) => /Ném trúng/.test(c.why))
    expect(shoot?.ids.every((id) => getWeapon(id).use === 'throw')).toBe(true)
    // every dealt card has at least one counter
    for (const w of WEAPONS) expect(counteredBy(w).length).toBeGreaterThan(0)
  })

  it('fusion recipes both ways', () => {
    expect(codexRecipes(getWeapon('fire-arrow'))).toEqual([{ parts: ['bow', 'fireball'], result: 'fire-arrow' }])
    const bow = codexRecipes(getWeapon('bow'))
    expect(bow.map((r) => r.result).sort()).toEqual(['fire-arrow', 'ice-arrow'])
    expect(bow.every((r) => r.parts[0] === 'bow')).toBe(true)
    expect(codexRecipes(getWeapon('dart'))).toEqual([])
  })

  it('"Mang vào trận tập" toggles a card, keeps the cap, and deals both cards of a fusion', () => {
    const fb = getWeapon('fireball')
    expect(practiceDeckWith([], fb, 8)).toEqual(['fireball'])
    expect(practiceDeckWith(['fireball', 'dart'], fb, 8)).toEqual(['dart'])
    const full = ['a', 'b', 'c']
    expect(practiceDeckWith(full, fb, 3)).toEqual(full)
    const fa = getWeapon('fire-arrow')
    expect(practiceDeckWith(['dart', 'bow'], fa, 8)).toEqual(['bow', 'fireball', 'dart'])
    expect(practiceDeckWith(['a', 'b', 'c'], fa, 3)).toEqual(['bow', 'fireball', 'a'])
    expect(inPracticeDeck(['fireball', 'bow'], fa)).toBe(true)
    expect(inPracticeDeck(['fireball'], fa)).toBe(false)
    expect(inPracticeDeck(['fireball'], fb)).toBe(true)
  })
})
