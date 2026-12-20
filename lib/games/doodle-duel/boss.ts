// Đấu Trùm — hand-made bosses with three phases each. A boss plays by the
// same rules and actions as any bot; a phase only changes its numbers
// (mods), which weapons it tends to be dealt (deck), its brain and a status.
// Pure data + helpers; the engine reads the phase rules (BossPhaseRule).

import { ArenaId } from './arenas'
import { Difficulty, QuipMoment } from './bot'
import { BossPhaseRule, FighterMods } from './engine'
import { StatusId, WEAPONS } from './weapons'


/**
 * Bosses side-step less often than a bot of the same brain (× its dodge chance): they're big,
 * and their phase brains (Khó) would otherwise make boss fights harder than before dodging existed.
 */
export const BOSS_DODGE_SCALE = 0.5
export type BossId = 'landlady' | 'proctor' | 'paper-dragon' | 'alchemist' | 'snow-queen' | 'tao-quan' | 'chi-hang'
export type BossLook = 'landlady' | 'proctor' | 'dragon' | 'alchemist' | 'snowqueen' | 'taoquan' | 'chihang'

export interface BossPhaseSpec {
  /** Starts at this HP share (first phase: 1). */
  below: number
  title: string
  /** What the boss shouts when the phase starts. */
  shout: string
  /** Bot brain for this phase (think time, aim, reactions). */
  brain: Difficulty
  mods: Partial<FighterMods>
  deck: Record<string, number> | null
  heal: number
  status: { id: StatusId; durationMs: number } | null
}

export interface BossSpec {
  id: BossId
  name: string
  avatar: string
  look: BossLook
  blurb: string
  /** 1-3, shown on the lobby card. */
  stars: number
  maxHp: number
  phases: BossPhaseSpec[]
  /** Speech bubbles (flavour only); phase shouts come from the phases. */
  quips: Record<QuipMoment, string[]>
  /** Home arena, used when the player leaves the arena on "random". */
  arena?: ArenaId
}

export const BOSSES: BossSpec[] = [
  {
    id: 'landlady',
    name: 'Bà Chủ Trọ',
    avatar: '🧹',
    look: 'landlady',
    blurb: 'Tới ngày thu tiền nhà rồi! Dép, chảo, và cúp nước.',
    stars: 2,
    maxHp: 185,
    quips: {
      start: ['Tiền nhà tháng này đâu?', 'Mở cửa ra coi!'],
      hurt: ['Ui da! Láo nha!', 'Trừ cọc nha con!'],
      low: ['Thôi thôi… cho khất 1 tuần', 'Gọi công an phường bây giờ!'],
      win: ['Dọn đồ đi con!', 'Tháng sau nhớ trả đúng hạn'],
      lose: ['Thôi… miễn tiền nước tháng này', 'Con giỏi quá, ở luôn đi'],
      perfect: ['Vẽ đẹp vậy sao không đi làm trả tiền nhà?'],
    },
    phases: [
      {
        below: 1,
        title: 'Gõ cửa đòi tiền',
        shout: 'Mùng 5 rồi nha con!',
        brain: 'normal',
        mods: {},
        deck: { 'flip-flop': 4, 'frying-pan': 3, 'non-la': 2, 'banh-mi': 1.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.66,
        title: 'Thu tiền điện nước',
        shout: 'Tiền điện tháng này gấp đôi!',
        brain: 'normal',
        mods: { damage: 1.1 },
        deck: { 'water-gun': 3, 'water-balloon': 4, hornets: 2, umbrella: 2 },
        heal: 0,
        status: null,
      },
      {
        below: 0.33,
        title: 'CÚP NƯỚC!',
        shout: 'Không trả thì dọn đi!!',
        brain: 'hard',
        mods: { damage: 1.1, cooldown: 0.9 },
        deck: { 'flip-flop': 3, 'thunder-hammer': 3, 'water-balloon': 3, 'frying-pan': 2 },
        heal: 10,
        status: { id: 'haste', durationMs: 6000 },
      },
    ],
  },
  {
    id: 'proctor',
    name: 'Thầy Giám Thị',
    avatar: '📏',
    look: 'proctor',
    blurb: 'Nhìn thấy hết, bắt bài hết. Cung tên, ná thun và nam châm.',
    stars: 2,
    maxHp: 180,
    quips: {
      start: ['Cất hết tài liệu!', 'Ngồi ngay ngắn!'],
      hurt: ['Em dám?!', 'Ghi tên vào sổ đầu bài!'],
      low: ['Mời phụ huynh!', 'Thầy… thầy chưa thua đâu'],
      win: ['Về chép phạt 100 lần', 'Hạ hạnh kiểm!'],
      lose: ['Em được điểm 10 hạnh kiểm', 'Thầy công nhận em giỏi'],
      perfect: ['Chữ đẹp đấy, cộng 1 điểm'],
    },
    phases: [
      {
        below: 1,
        title: 'Kiểm tra bài cũ',
        shout: 'Em lên bảng!',
        brain: 'normal',
        mods: {},
        deck: { dart: 3, bow: 3, 'star-shield': 2 },
        heal: 0,
        status: null,
      },
      {
        below: 0.66,
        title: 'Thu điện thoại',
        shout: 'Nộp hết phao ra đây!',
        brain: 'hard',
        mods: { shieldCharges: 1 },
        deck: { slingshot: 4, magnet: 4, bow: 2 },
        heal: 0,
        status: null,
      },
      {
        below: 0.33,
        title: 'Hết giờ làm bài!',
        shout: 'Còn 5 phút!!!',
        brain: 'hard',
        mods: { damage: 1.15, spin: 0.75 },
        deck: { 'laser-glasses': 3, slingshot: 3, 'magic-mirror': 2, bow: 2 },
        heal: 0,
        status: null,
      },
    ],
  },
  {
    id: 'paper-dragon',
    name: 'Rồng Giấy Tết',
    avatar: '🐲',
    look: 'dragon',
    blurb: 'Múa lân tới nhà — pháo hoa, rồng con và lẩu cay.',
    stars: 3,
    maxHp: 160,
    quips: {
      start: ['Tùng tùng xèng!', 'Lì xì đi rồi tính!'],
      hurt: ['Rách giấy rồi!', 'Ối cái râu!'],
      low: ['Cháy đuôi rồi!!', 'Còn mấy phong pháo thôi…'],
      win: ['Năm mới phát tài nha!', 'Tùng tùng xèng xèng!'],
      lose: ['Xin lì xì cũng không được…', 'Hẹn Tết năm sau!'],
      perfect: ['Nét bút như thư pháp ông đồ!'],
    },
    phases: [
      {
        below: 1,
        title: 'Múa mừng xuân',
        shout: 'Chúc mừng năm mới!',
        brain: 'normal',
        mods: {},
        deck: { fireworks: 2.5, 'banh-mi': 2, fireball: 2, umbrella: 1.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.66,
        title: 'Rồng con xuất trận',
        shout: 'Các con ơi, ra đây!',
        brain: 'hard',
        mods: {},
        deck: { 'paper-dragon': 1.6, hornets: 1.2, fireworks: 2, 'star-shield': 1.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.33,
        title: 'Phun lửa lẩu cay',
        shout: 'NÓNG QUÁAA!',
        brain: 'hard',
        mods: { damage: 1.1, lifesteal: 0.1 },
        deck: { 'lau-thai': 3, fireworks: 3, durian: 3, fireball: 2 },
        heal: 15,
        status: { id: 'spicy', durationMs: 9000 },
      },
    ],
  },
  {
    id: 'alchemist',
    name: 'Lão Giả Kim',
    avatar: '⚗️',
    look: 'alchemist',
    blurb: 'Bậc thầy Hợp Thể — cầm một món là chờ vẽ thêm món kia. Đọc dòng "đang vẽ" mà né!',
    stars: 3,
    maxHp: 160,
    quips: {
      start: ['Hai cộng hai… bằng năm! ⚗️', 'Để ta pha chế ngươi thành vàng…'],
      hurt: ['Bể bình rồi!', 'Công thức sai chỗ nào?!'],
      low: ['Thiếu nguyên liệu…', 'Hòn đá triết gia đâu rồi…'],
      win: ['Thí nghiệm thành công! 🧪', 'Ghi vào sổ: đối thủ quá yếu.'],
      lose: ['Nổ phòng thí nghiệm rồi… 💥', 'Ta sẽ… pha lại từ đầu…'],
      perfect: ['Nét vẽ chuẩn như công thức!'],
    },
    phases: [
      {
        below: 1,
        title: 'Pha chế thử',
        shout: 'Cung với lửa… thêm chút nữa…',
        brain: 'normal',
        mods: {},
        deck: { bow: 3, fireball: 3, 'frying-pan': 2.5, magnet: 2.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.66,
        title: 'Nồi hơi sôi sùng sục',
        shout: 'Nóng gặp lạnh… BÙM!',
        brain: 'hard',
        mods: { cooldown: 0.85 },
        deck: { fireball: 3, 'water-balloon': 3, 'thunder-hammer': 2.5, 'water-gun': 2.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.33,
        title: 'Hòn Đá Triết Gia',
        shout: 'Mọi thứ… đều hợp thể được!!',
        brain: 'hard',
        mods: { damage: 1.1, cooldown: 0.85 },
        deck: { bow: 2, fireball: 2, 'pho-bo': 2, 'lau-thai': 2, 'thunder-hammer': 2, 'water-gun': 2 },
        heal: 12,
        status: { id: 'haste', durationMs: 5000 },
      },
    ],
  },
  {
    id: 'snow-queen',
    name: 'Nữ Hoàng Tuyết',
    avatar: '❄️',
    look: 'snowqueen',
    arena: 'noel',
    blurb: 'Cầu tuyết, tường băng, mũi tên băng — dính lạnh cóng là bài quay chậm. Mang theo ☕ Ca Cao Nóng!',
    stars: 3,
    maxHp: 165,
    quips: {
      start: ['Mùa đông tới rồi… ❄️', 'Ngươi có mang áo ấm không?'],
      hurt: ['Nứt băng rồi!', 'Ngươi dám làm tan chảy ta?'],
      low: ['Băng… đang tan…', 'Nắng lên rồi sao?!'],
      win: ['Đóng băng vĩnh viễn ❄️', 'Ở lại làm người tuyết nhé'],
      lose: ['Xuân về… ta đi đây…', 'Năm sau ta sẽ lạnh hơn!'],
      perfect: ['Nét vẽ trong như pha lê.'],
    },
    phases: [
      {
        below: 1,
        title: 'Tuyết đầu mùa',
        shout: 'Tuyết rơi rồi kìa…',
        brain: 'normal',
        mods: {},
        deck: { snowball: 4, 'ice-wall': 2.5, dart: 2, cocoa: 1.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.66,
        title: 'Bão tuyết',
        shout: 'Gió bấc nổi lên!',
        brain: 'hard',
        mods: { cooldown: 0.9 },
        deck: { snowball: 3.5, bow: 3, 'water-gun': 3, kite: 2, 'ice-wall': 1.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.33,
        title: 'Kỷ Băng Hà',
        shout: 'Tất cả… đóng băng!!',
        brain: 'hard',
        mods: { damage: 1.1, shieldCharges: 1 },
        deck: { snowball: 3, bow: 2.5, 'water-gun': 2.5, 'ice-wall': 2, cocoa: 2 },
        heal: 10,
        status: { id: 'haste', durationMs: 5000 },
      },
    ],
  },
  {
    id: 'tao-quan',
    name: 'Táo Quân',
    avatar: '🏮',
    look: 'taoquan',
    arena: 'tet',
    blurb: '23 tháng Chạp cưỡi cá chép về trời báo cáo — pháo hoa, bánh chưng và lì xì. Phá khiên bánh chưng bằng Ná Thun!',
    stars: 3,
    maxHp: 160,
    quips: {
      start: ['Cuối năm rồi, để ta ghi sổ…', 'Cá chép đâu, chuẩn bị bay!'],
      hurt: ['Ghi vào sổ nhé!', 'Ui, rơi mất mũ cánh chuồn!'],
      low: ['Thôi… báo cáo tốt cho nhà này vậy', 'Cá chép ơi chở ta đi!'],
      win: ['Năm nay báo cáo xấu nha 📜', 'Ăn Tết vui vẻ… trừ ngươi'],
      lose: ['Ta về trời báo cáo tốt cho ngươi!', 'Chúc mừng năm mới! 🧧'],
      perfect: ['Nét chữ đẹp như ông đồ!'],
    },
    phases: [
      {
        below: 1,
        title: 'Dọn bếp cuối năm',
        shout: 'Dọn dẹp đón Tết nào!',
        brain: 'normal',
        mods: {},
        deck: { fireworks: 3.5, 'frying-pan': 2.5, 'banh-chung': 1.5, coconut: 2, 'li-xi': 1.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.66,
        title: 'Cưỡi cá chép',
        shout: 'Cá chép hoá rồng!',
        brain: 'hard',
        mods: { cooldown: 0.92 },
        deck: { fireworks: 3, 'water-balloon': 3, kite: 2.5, 'banh-chung': 1.5, 'paper-dragon': 2 },
        heal: 0,
        status: null,
      },
      {
        below: 0.33,
        title: 'Báo cáo Ngọc Hoàng',
        shout: 'Sổ đã ghi, pháo đã nổ!!',
        brain: 'hard',
        mods: { damage: 1.1 },
        deck: { fireworks: 3.5, 'thunder-hammer': 2.5, bow: 2, 'li-xi': 2.5, 'banh-chung': 1.5 },
        heal: 6,
        status: { id: 'haste', durationMs: 5000 },
      },
    ],
  },
  {
    id: 'chi-hang',
    name: 'Chị Hằng',
    avatar: '🌕',
    look: 'chihang',
    arena: 'trung-thu',
    blurb: 'Từ cung trăng xuống cùng Thỏ Ngọc — đèn ông sao nảy khỏi khiên, gương thần trả đòn. Vung chảo phản đèn lại!',
    stars: 3,
    maxHp: 150,
    quips: {
      start: ['Trăng rằm đẹp quá, đấu một trận nhé?', 'Thỏ Ngọc, ra đây nào!'],
      hurt: ['Á, mây che mất trăng rồi!', 'Thỏ ơi cứu chị!'],
      low: ['Thôi… chị về cung trăng đây', 'Chú Cuội ơi, đỡ giùm!'],
      win: ['Rước đèn vui vẻ nha em 🏮', 'Hẹn rằm tháng Tám năm sau!'],
      lose: ['Tặng em chiếc bánh trung thu 🥮', 'Em sáng hơn cả trăng rằm!'],
      perfect: ['Nét đẹp như đèn kéo quân!'],
    },
    phases: [
      {
        below: 1,
        title: 'Đêm rằm tháng Tám',
        shout: 'Đèn ông sao, bay lên nào!',
        brain: 'normal',
        mods: {},
        deck: { 'den-ong-sao': 3.5, 'magic-mirror': 1.2, kite: 2, 'tho-ngoc': 1.2 },
        heal: 0,
        status: null,
      },
      {
        below: 0.66,
        title: 'Thỏ Ngọc giã thuốc',
        shout: 'Thỏ Ngọc ơi, ném bánh đi!',
        brain: 'hard',
        mods: { cooldown: 0.92 },
        deck: { 'tho-ngoc': 3, 'den-ong-sao': 3, 'water-balloon': 2, 'star-shield': 1.5 },
        heal: 0,
        status: null,
      },
      {
        below: 0.33,
        title: 'Trăng tròn vằng vặc',
        shout: 'Trăng lên cao rồi — sáng loà!!',
        brain: 'hard',
        mods: { damage: 1.1 },
        deck: { 'den-ong-sao': 3, fireworks: 2.5, bow: 2, 'tho-ngoc': 2, 'magic-mirror': 1 },
        heal: 6,
        status: { id: 'regen', durationMs: 5000 },
      },
    ],
  },
]

export const BOSS_BY_ID = Object.fromEntries(BOSSES.map((b) => [b.id, b])) as Record<BossId, BossSpec>

export function isBossId(v: unknown): v is BossId {
  return typeof v === 'string' && v in BOSS_BY_ID
}

/** Weapons left out of a phase's deck still turn up, but rarely (× this). */
export const BOSS_OFF_DECK = 0.2

/** A phase deck over every weapon: listed ones × their weight, the rest × BOSS_OFF_DECK. */
export function fullDeck(deck: Record<string, number> | null): Record<string, number> | null {
  if (!deck) return null
  return Object.fromEntries(WEAPONS.map((w) => [w.id, deck[w.id] ?? BOSS_OFF_DECK]))
}

/** What the engine needs: the phase thresholds, mods, deck, heal and status. */
export function bossRules(b: BossSpec): BossPhaseRule[] {
  return b.phases.map((p) => ({ below: p.below, title: p.title, mods: p.mods, deck: fullDeck(p.deck), heal: p.heal, status: p.status }))
}

// ── 😈 Ác Mộng: a harder take on a boss you've already beaten ──

/**
 * Tuning for the nightmare version of every boss. The smarter brain alone takes
 * a nightmare-level bot from ~80-95% wins down to ~15-50% (see docs), so the
 * numbers only get a light touch.
 */
export const BOSS_NIGHTMARE = { hp: 1.1 }

const HARDER: Record<Difficulty, Difficulty> = { easy: 'normal', normal: 'hard', hard: 'nightmare', nightmare: 'nightmare' }

/** The same boss, one brain smarter in every phase and a bit tougher. */
export function nightmareBoss(b: BossSpec): BossSpec {
  return {
    ...b,
    name: `${b.name} 😈`,
    maxHp: Math.round(b.maxHp * BOSS_NIGHTMARE.hp),
    phases: b.phases.map((p) => ({ ...p, brain: HARDER[p.brain] })),
  }
}

/** Nightmare mode opens once you've beaten that boss normally. */
export function nightmareUnlocked(recs: BossRecords, id: BossId): boolean {
  return (recs[id]?.wins ?? 0) > 0
}

// ── records (localStorage in the UI) ──────────────────────────

export const BOSS_KEY = 'doodle-duel-boss-v1'

export interface BossRecord {
  tries: number
  wins: number
  bestMs: number | null
  /** Furthest phase reached (0-based), even when you lost. */
  bestPhase: number
  /** 😈 Ác Mộng wins. */
  nmWins: number
}

export type BossRecords = Partial<Record<BossId, BossRecord>>

export function parseBossRecords(raw: string | null): BossRecords {
  if (!raw) return {}
  try {
    const d: unknown = JSON.parse(raw)
    if (!d || typeof d !== 'object') return {}
    const out: BossRecords = {}
    for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
      if (!isBossId(k) || !v || typeof v !== 'object') continue
      const r = v as Record<string, unknown>
      const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
      out[k] = { tries: n(r.tries), wins: n(r.wins), bestMs: typeof r.bestMs === 'number' && r.bestMs > 0 ? r.bestMs : null, bestPhase: n(r.bestPhase), nmWins: n(r.nmWins) }
    }
    return out
  } catch {
    return {}
  }
}

export function recordBoss(recs: BossRecords, id: BossId, won: boolean, durationMs: number, phase: number, nightmare = false): BossRecords {
  const prev = recs[id] ?? { tries: 0, wins: 0, bestMs: null, bestPhase: 0, nmWins: 0 }
  return {
    ...recs,
    [id]: {
      tries: prev.tries + 1,
      wins: prev.wins + (won ? 1 : 0),
      bestMs: won ? (prev.bestMs === null ? durationMs : Math.min(prev.bestMs, durationMs)) : prev.bestMs,
      bestPhase: Math.max(prev.bestPhase, phase),
      nmWins: prev.nmWins + (won && nightmare ? 1 : 0),
    },
  }
}
