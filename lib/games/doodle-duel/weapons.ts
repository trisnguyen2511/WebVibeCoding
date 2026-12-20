// The spell/weapon catalogue. You DRAW a weapon's glyph to make it appear in
// your hand, then you USE it with your hand — every weapon has its own way to
// be used (`use`): thrown, held up as a shield, a bow you pull, a gun you pinch,
// a hammer you slam down, claws you swipe, a laser you point, food you bring to
// your mouth, a creature you release.
//
// Superhero-style items are generic parodies, not real characters or brands.

import type { GlyphId } from './glyphs'

export type WeaponCategory = 'attack' | 'defense' | 'support' | 'summon'

export type UseMode =
  | 'throw' // grab, flick towards the opponent, open your hand
  | 'shield' // hold it where the attack is coming from
  | 'bow' // pinch where you aim, pull down, release
  | 'gun' // point at the opponent, pinch to fire each shot
  | 'slam' // grab, raise, slam down → ground shockwave
  | 'slash' // grab, swipe sideways fast → flying claw waves
  | 'beam' // pinch/grab to fire, move your hand to aim the beam
  | 'eat' // bring it to your mouth (bottom of the screen) and hold
  | 'summon' // grab and release → a creature flies over and fights
  | 'blast' // Găng Phản Lực: hold (the open-palm sign / a press) to charge, it fires when full (or on release)
  | 'snap' // Găng Lục Ngọc: snap your fingers (camera) / double-tap → instant strike on the opponent

/**
 * Siêu Anh Hùng pack: the hand sign a camera player must make to use the item
 * (touch players tap / hold / double-tap instead — see hand-sign.ts).
 *   spider → index + little finger out, middle + ring folded (thumb either way)
 *   palm   → open palm towards the camera, fingers up
 *   fist   → a tight fist (no free open-hand swings)
 *   snap   → pinch, then flick the fingers apart quickly
 */
export type HandSign = 'spider' | 'palm' | 'fist' | 'snap'

export type StatusId = 'stun' | 'stink' | 'haste' | 'regen' | 'soaked' | 'spicy' | 'chill' | 'webbed'

/** Bad statuses that Ca Cao Nóng washes away. */
export const BAD_STATUSES: StatusId[] = ['stun', 'stink', 'soaked', 'chill', 'webbed']

export interface StatusOnHit {
  id: StatusId
  durationMs: number
}

export interface ProjectileSpec {
  damage: number
  /** Launch speed in m/s (thrown speed is scaled by how hard you flick). */
  speed: number
  /** Multiplier on gravity (0 = flies straight). */
  gravity: number
  /** Collision radius in metres. */
  radius: number
  /** Steering acceleration towards the target, m/s² (0 = none). */
  homing?: number
  onHit?: StatusOnHit
  /** Chicken: rolls a random outcome on impact. */
  chaos?: boolean
  /** Fireworks: after flying this long it bursts into `count` sparks aimed around the target. */
  split?: { afterMs: number; count: number; damage: number; speed: number; spread: number }
  /** Boomerang: if it misses, it flies back into your hand. */
  returns?: boolean
  /** Goes through a shield once (using up one of its hits), keeping this share of its damage. */
  pierce?: number
  /** Đèn Ông Sao: bounces off a shield this many times, floats back and comes in again. */
  bounces?: number
  /** Khiên Bay Hồi Lực: comes back to the thrower's hand after it hits, is blocked or misses. */
  boomerang?: boolean
}

export interface ShieldSpec {
  durationMs: number
  /** Disc radius in metres. */
  radius: number
  charges: number
  /** Swing it at impact time to send the attack back. */
  reflect?: boolean
  /** Sends every flying attack back by itself (no swing needed). */
  autoReflect?: boolean
  /** Magnet: a thrown item that hits it sticks — and is now in YOUR hand to throw back. */
  catch?: boolean
  /** Quạt Mo: stops ground waves at any height, and a block while fanning (swinging) costs no hit. */
  sweep?: boolean
  /** Tường Băng: whoever's attack it blocks is chilled for this long (ms). */
  chillOnBlock?: number
  /** Bánh Chưng: every block gives you a bite — heal this much. */
  healOnBlock?: number
  /** Khiên Bay Hồi Lực: can also be flicked at the opponent (uses `projectile`) this many times; it flies back to your hand. */
  throws?: number
  /**
   * Vòng Cổng Không Gian: the next flying attack that reaches it is swallowed and dropped onto
   * whoever sent it, from above (their shield can't stop it).
   */
  portal?: boolean
}

export interface Weapon {
  id: string
  name: string
  emoji: string
  glyph: GlyphId
  category: WeaponCategory
  use: UseMode
  /** One-line "how to use" shown on the card / while holding. */
  howTo: string
  /** Relative chance of being dealt. */
  weight: number
  projectile?: ProjectileSpec
  shield?: ShieldSpec
  /** gun: shots; beam: ms of beam time. */
  ammo?: number
  heal?: number
  status?: StatusOnHit
  /** Ca Cao Nóng: eating it clears bad statuses (BAD_STATUSES). */
  cleanse?: boolean
  /** Bao Lì Xì: opening it rolls a LIXI_OUTCOMES result. */
  lucky?: boolean
  /** Siêu Anh Hùng: the hand sign a camera player makes to use it (see HandSign). */
  sign?: HandSign
  /** Given to YOU when you use it (Nắm Đấm Cuồng Nộ: a burst of haste after the slam). */
  selfStatus?: StatusOnHit
  /** Găng Lục Ngọc: the snap's instant hit (strips the target's held item / shield). */
  snap?: { damage: number }
  /** Ground shockwave (hammer). */
  ground?: { damage: number; speed: number; laneWidth: number; onHit?: StatusOnHit }
  /** Beam damage per second. */
  beamDps?: number
  /** Summoned creature. */
  creature?: {
    hp: number
    lifeMs: number
    fireEveryMs: number
    fire: ProjectileSpec
    /** Mèo Thần Tài: stays by its owner instead, healing this much every `fireEveryMs` (no shots). */
    guardHeal?: number
  }
}

export const WEAPONS: Weapon[] = [
  // ── Attack ────────────────────────────────────────────────
  {
    id: 'fireball', name: 'Quả Cầu Lửa', emoji: '🔥', glyph: 'circle', category: 'attack', use: 'throw', weight: 10,
    howTo: 'Nắm tay (hoặc giữ nguyên tay) vung mạnh về phía đối thủ',
    projectile: { damage: 15, speed: 17, gravity: 0.15, radius: 0.2 },
  },
  {
    id: 'dart', name: 'Phi Tiêu', emoji: '🎯', glyph: 'line-h', category: 'attack', use: 'throw', weight: 8,
    howTo: 'Ném nhanh — bay thẳng, khó đỡ',
    projectile: { damage: 9, speed: 26, gravity: 0, radius: 0.1 },
  },
  {
    id: 'bow', name: 'Cung Tên', emoji: '🏹', glyph: 'arc', category: 'attack', use: 'bow', weight: 8,
    howTo: 'Chụm ngón ở chỗ muốn bắn, kéo xuống, thả ra',
    projectile: { damage: 20, speed: 30, gravity: 0.25, radius: 0.1 },
  },
  {
    id: 'water-gun', name: 'Súng Nước', emoji: '🔫', glyph: 'zigzag', category: 'attack', use: 'gun', weight: 8, ammo: 6,
    howTo: 'Chĩa vào đối thủ, chụm ngón (hoặc chạm) để bắn',
    projectile: { damage: 4, speed: 24, gravity: 0.1, radius: 0.09 },
  },
  {
    id: 'thunder-hammer', name: 'Búa Thần Sấm', emoji: '🔨', glyph: 'bolt', category: 'attack', use: 'slam', weight: 6,
    howTo: 'Vung mạnh tay xuống — sóng chạy dưới đất',
    ground: { damage: 16, speed: 8, laneWidth: 1.1, onHit: { id: 'stun', durationMs: 1200 } },
  },
  {
    id: 'claws', name: 'Vuốt Người Sói', emoji: '🐺', glyph: 'w', category: 'attack', use: 'slash', weight: 6,
    howTo: 'Quét tay ngang thật nhanh',
    projectile: { damage: 7, speed: 20, gravity: 0, radius: 0.18 },
  },
  {
    id: 'flip-flop', name: 'Dép Tổ Ong', emoji: '🩴', glyph: 's', category: 'attack', use: 'throw', weight: 7,
    howTo: 'Ném đại — dép mẹ tự tìm đường tới đích',
    projectile: { damage: 12, speed: 13, gravity: 0.2, radius: 0.18, homing: 14 },
  },
  {
    id: 'durian', name: 'Sầu Riêng', emoji: '🍈', glyph: 'star', category: 'attack', use: 'throw', weight: 5,
    howTo: 'Nặng — ném bổng lên. Trúng là đối thủ bốc mùi',
    projectile: { damage: 22, speed: 12, gravity: 0.6, radius: 0.24, onHit: { id: 'stink', durationMs: 5000 } },
  },
  {
    id: 'laser-glasses', name: 'Kính Laser', emoji: '🕶️', glyph: 'infinity', category: 'attack', use: 'beam', weight: 5,
    ammo: 2400, beamDps: 7,
    howTo: 'Chụm ngón (hoặc giữ chạm) để bắn tia, rê tay lên đối thủ',
  },
  {
    id: 'fireworks', name: 'Pháo Hoa Tết', emoji: '🎆', glyph: 'caret', category: 'attack', use: 'throw', weight: 6,
    howTo: 'Ném lên — giữa đường nổ thành 5 tia lửa, khiên khó đỡ hết',
    projectile: { damage: 15, speed: 13, gravity: 0.25, radius: 0.14, split: { afterMs: 380, count: 5, damage: 4, speed: 15, spread: 0.55 } },
  },
  {
    id: 'non-la', name: 'Nón Lá Bay', emoji: '🪃', glyph: 'arc', category: 'attack', use: 'throw', weight: 6,
    howTo: 'Ném xoáy — trượt thì nón tự bay về tay, ném lại được',
    projectile: { damage: 10, speed: 16, gravity: 0.05, radius: 0.2, homing: 5, returns: true },
  },
  {
    id: 'mam-tom', name: 'Bom Mắm Tôm', emoji: '🦐', glyph: 'bolt', category: 'attack', use: 'throw', weight: 5,
    howTo: 'Bom to, dễ trúng — nổ là đối thủ thối inh, vẽ chậm hẳn',
    projectile: { damage: 11, speed: 12, gravity: 0.45, radius: 0.36, onHit: { id: 'stink', durationMs: 7000 } },
  },
  {
    id: 'chicken', name: 'Con Gà Hên Xui', emoji: '🐔', glyph: 'star', category: 'attack', use: 'throw', weight: 5,
    howTo: 'Ném gà — trúng thì… hên xui',
    projectile: { damage: 14, speed: 12, gravity: 0.35, radius: 0.22, chaos: true },
  },
  {
    id: 'water-balloon', name: 'Bóng Nước', emoji: '🎈', glyph: 'circle', category: 'attack', use: 'throw', weight: 6,
    howTo: 'Ném bóng nước — trúng là đối thủ ướt sũng, vẽ chậm hẳn 6 giây',
    projectile: { damage: 10, speed: 13, gravity: 0.4, radius: 0.24, onHit: { id: 'soaked', durationMs: 6000 } },
  },
  {
    id: 'coconut', name: 'Trái Dừa', emoji: '🥥', glyph: 'line-v', category: 'attack', use: 'throw', weight: 5,
    howTo: 'Ném vồng lên — nặng, rơi nhanh, trúng là choáng một chút',
    projectile: { damage: 22, speed: 11, gravity: 1, radius: 0.17, onHit: { id: 'stun', durationMs: 900 } },
  },
  {
    id: 'kite', name: 'Diều Sáo', emoji: '🪁', glyph: 'triangle', category: 'attack', use: 'throw', weight: 5,
    howTo: 'Thả diều: bay chậm nhưng tự bám theo đối thủ — khó né, phải đỡ hoặc bắn rơi',
    projectile: { damage: 14, speed: 7, gravity: 0, radius: 0.22, homing: 3.2 },
  },
  {
    id: 'snowball', name: 'Cầu Tuyết', emoji: '❄️', glyph: 'line-h', category: 'attack', use: 'throw', weight: 6,
    howTo: 'Ném nắm tuyết — trúng là đối thủ lạnh cóng: bài quay chậm, vẽ chậm 5 giây',
    projectile: { damage: 12, speed: 16, gravity: 0.7, radius: 0.15, onHit: { id: 'chill', durationMs: 5000 } },
  },
  {
    id: 'keo-gay', name: 'Kẹo Gậy Giáng Sinh', emoji: '🍭', glyph: 'line-v', category: 'attack', use: 'slash', weight: 5,
    howTo: 'Quét tay ngang như vung gậy — trúng là đối thủ choáng vì… ngọt quá',
    projectile: { damage: 5, speed: 20, gravity: 0, radius: 0.17, onHit: { id: 'stun', durationMs: 600 } },
  },
  {
    id: 'den-ong-sao', name: 'Đèn Ông Sao', emoji: '🌟', glyph: 's', category: 'attack', use: 'throw', weight: 5,
    howTo: 'Thả đèn bay lượn tới — bị khiên chặn thì đèn nảy lên rồi lượn vào lần nữa (phải đỡ 2 lần)',
    projectile: { damage: 13, speed: 9, gravity: 0, radius: 0.2, homing: 4, bounces: 1 },
  },
  {
    id: 'slingshot', name: 'Ná Thun', emoji: '🪀', glyph: 'v', category: 'attack', use: 'bow', weight: 6,
    howTo: 'Kéo ná như kéo cung — viên sỏi xuyên qua khiên (khiên mất 1 lần đỡ)',
    projectile: { damage: 15, speed: 32, gravity: 0.2, radius: 0.08, pierce: 0.6 },
  },

  // ── Siêu Anh Hùng (original hero gadgets — the hand sign is the trigger) ──
  {
    id: 'web-shooter', name: 'Tơ Nhện Bắn Tay', emoji: '🕸️', glyph: 'spiral', category: 'attack', use: 'gun', weight: 5, ammo: 3, sign: 'spider',
    howTo: 'Camera: giơ ngón trỏ + ngón út, gập ngón giữa + áp út (ngón cái tuỳ) — mỗi lần ra dấu là 1 phát tơ. Chạm: chạm để bắn. Trúng là bị dính tơ: không né được, ném chậm hẳn',
    projectile: { damage: 5, speed: 22, gravity: 0.05, radius: 0.13, onHit: { id: 'webbed', durationMs: 2500 } },
  },
  {
    id: 'repulsor-glove', name: 'Găng Phản Lực', emoji: '🖐️', glyph: 'triangle', category: 'attack', use: 'blast', weight: 5, ammo: 2, sign: 'palm',
    howTo: 'Camera: xoè bàn tay hướng vào camera, ngón tay dựng lên, giữ ~0,5 giây để nạp — đầy là tự bắn. Chạm: giữ để nạp, thả ra để bắn. 2 phát',
    projectile: { damage: 11, speed: 30, gravity: 0, radius: 0.17 },
  },
  {
    id: 'rage-fist', name: 'Nắm Đấm Cuồng Nộ', emoji: '👊', glyph: 'v', category: 'attack', use: 'slam', weight: 5, sign: 'fist',
    howTo: 'Camera: nắm chặt tay rồi đấm mạnh xuống (xoè tay vung không tính). Chạm: vuốt mạnh xuống. Sóng đất to + bạn nhanh tay 3 giây',
    ground: { damage: 18, speed: 9, laneWidth: 1.35 },
    selfStatus: { id: 'haste', durationMs: 3000 },
  },
  {
    id: 'six-gem-gauntlet', name: 'Găng Lục Ngọc', emoji: '💎', glyph: 'star', category: 'attack', use: 'snap', weight: 1.5, sign: 'snap',
    howTo: 'Hiếm! Camera: chụm ngón cái với ngón giữa rồi búng bật ra thật nhanh. Chạm: chạm 2 lần liền. Đối thủ rơi món đang cầm (cả khiên) và mất máu — chỉ né được bằng nghiêng người đúng lúc',
    snap: { damage: 16 },
  },

  // ── Defense ───────────────────────────────────────────────
  {
    id: 'star-shield', name: 'Khiên Sao', emoji: '🛡️', glyph: 'triangle', category: 'defense', use: 'shield', weight: 9,
    howTo: 'Đưa khiên ra đúng chỗ đòn đang bay tới. Hạ thấp để đỡ sóng đất',
    shield: { durationMs: 6000, radius: 0.24, charges: 3 },
  },
  {
    id: 'frying-pan', name: 'Chảo Gang', emoji: '🍳', glyph: 'v', category: 'defense', use: 'shield', weight: 7,
    howTo: 'Vung chảo đúng lúc đòn tới để đánh bật lại!',
    shield: { durationMs: 6000, radius: 0.18, charges: 2, reflect: true },
  },
  {
    id: 'magic-mirror', name: 'Gương Thần', emoji: '🪞', glyph: 'infinity', category: 'defense', use: 'shield', weight: 5,
    howTo: 'Gương nhỏ — đòn bay trúng gương là tự dội ngược lại, 1 lần',
    shield: { durationMs: 5000, radius: 0.17, charges: 1, autoReflect: true },
  },
  {
    id: 'umbrella', name: 'Ô Dù', emoji: '☂️', glyph: 'caret', category: 'defense', use: 'shield', weight: 7,
    howTo: 'Ô to — che được nhiều, nhưng chỉ 2 lần',
    shield: { durationMs: 6000, radius: 0.34, charges: 2 },
  },
  {
    id: 'magnet', name: 'Nam Châm', emoji: '🧲', glyph: 'heart', category: 'defense', use: 'shield', weight: 5,
    howTo: 'Hút dính đồ bị ném tới — món đó nằm luôn trong tay bạn, ném trả!',
    shield: { durationMs: 6000, radius: 0.22, charges: 1, catch: true },
  },

  {
    id: 'palm-fan', name: 'Quạt Mo', emoji: '🍃', glyph: 's', category: 'defense', use: 'shield', weight: 6,
    howTo: 'Quạt to chặn cả sóng đất ở mọi độ cao. Phẩy quạt đúng lúc đòn tới thì không mất lượt đỡ',
    shield: { durationMs: 5000, radius: 0.28, charges: 2, sweep: true },
  },
  {
    id: 'ice-wall', name: 'Tường Băng', emoji: '🧊', glyph: 'caret', category: 'defense', use: 'shield', weight: 5,
    howTo: 'Tấm băng to nhưng chỉ đỡ 1 đòn — ai đánh vào là bị lạnh cóng 4 giây',
    shield: { durationMs: 4500, radius: 0.35, charges: 1, chillOnBlock: 4000 },
  },
  {
    id: 'banh-chung', name: 'Bánh Chưng', emoji: '🟩', glyph: 'w', category: 'defense', use: 'shield', weight: 5,
    howTo: 'Khiên vuông to, đỡ 2 đòn — mỗi lần đỡ được cắn một miếng, hồi 5 máu',
    shield: { durationMs: 5500, radius: 0.31, charges: 2, healOnBlock: 5 },
  },
  {
    id: 'boomerang-shield', name: 'Khiên Bay Hồi Lực', emoji: '🥏', glyph: 'arc', category: 'defense', use: 'shield', weight: 5,
    howTo: 'Giơ lên đỡ như khiên — hoặc nắm chặt (giữ chạm) vung mạnh lên để phóng: khiên bay tới rồi tự quay về tay. Phóng được 2 lần',
    shield: { durationMs: 6000, radius: 0.23, charges: 2, throws: 2 },
    projectile: { damage: 11, speed: 17, gravity: 0.05, radius: 0.2, homing: 4, boomerang: true },
  },
  {
    id: 'portal-ring', name: 'Vòng Cổng Không Gian', emoji: '🌀', glyph: 'circle', category: 'defense', use: 'shield', weight: 4,
    howTo: 'Giơ vòng cổng ra đón đòn: đòn bay tới bị nuốt mất rồi rơi từ trên trời xuống đầu kẻ ném — khiên của họ không đỡ được. 1 lần',
    shield: { durationMs: 5000, radius: 0.25, charges: 1, portal: true },
  },

  // ── Support ───────────────────────────────────────────────
  {
    id: 'li-xi', name: 'Bao Lì Xì', emoji: '🧧', glyph: 'triangle', category: 'support', use: 'eat', weight: 5,
    howTo: 'Đưa lên miệng để mở bao — hên thì ra vũ khí Hợp Thể hoặc nhiều máu, xui thì… tiền âm phủ',
    lucky: true,
  },
  {
    id: 'banh-mi', name: 'Bánh Mì', emoji: '🥖', glyph: 'line-v', category: 'support', use: 'eat', weight: 6,
    howTo: 'Nắm (hoặc giữ ngón) đưa xuống miệng — mép dưới màn hình — và giữ',
    heal: 20,
  },
  {
    id: 'milk-tea', name: 'Trà Sữa Full Topping', emoji: '🧋', glyph: 'heart', category: 'support', use: 'eat', weight: 5,
    howTo: 'Nắm đưa xuống miệng để hút — hồi máu + rút bài nhanh',
    heal: 10, status: { id: 'haste', durationMs: 8000 },
  },
  {
    id: 'cocoa', name: 'Ca Cao Nóng', emoji: '☕', glyph: 'heart', category: 'support', use: 'eat', weight: 4,
    howTo: 'Uống ca cao nóng: hồi máu và xua tan choáng, bốc mùi, ướt sũng, lạnh cóng',
    heal: 12, cleanse: true,
  },

  {
    id: 'pho-bo', name: 'Phở Bò Tái Nạm', emoji: '🍜', glyph: 'w', category: 'support', use: 'eat', weight: 5,
    howTo: 'Húp phở — hồi máu từ từ trong 5 giây',
    heal: 6, status: { id: 'regen', durationMs: 5000 },
  },
  {
    id: 'lau-thai', name: 'Lẩu Thái Cay', emoji: '🌶️', glyph: 'spiral', category: 'support', use: 'eat', weight: 5,
    howTo: 'Húp lẩu cay — hồi chút máu, 7 giây sau đánh đau hơn 30%',
    heal: 5, status: { id: 'spicy', durationMs: 7000 },
  },

  // ── Summon ────────────────────────────────────────────────
  {
    id: 'paper-dragon', name: 'Rồng Giấy', emoji: '🐉', glyph: 'spiral', category: 'summon', use: 'summon', weight: 5,
    howTo: 'Nắm rồi thả — rồng bay sang phun lửa. Ném trúng rồng địch để hạ nó',
    creature: { hp: 14, lifeMs: 9000, fireEveryMs: 1400, fire: { damage: 5, speed: 9, gravity: 0, radius: 0.15 } },
  },
  {
    id: 'hornets', name: 'Tổ Ong Vò Vẽ', emoji: '🐝', glyph: 'zigzag', category: 'summon', use: 'summon', weight: 4,
    howTo: 'Thả tổ ong — bầy ong chích liên tục, ít máu, ném trúng là tan',
    creature: { hp: 8, lifeMs: 7000, fireEveryMs: 650, fire: { damage: 3, speed: 13, gravity: 0, radius: 0.08 } },
  },
  {
    id: 'ong-gia-noel', name: 'Ông Già Noel', emoji: '🎅', glyph: 'heart', category: 'summon', use: 'summon', weight: 4,
    howTo: 'Thả ông già Noel — ông bay sang ném hộp quà (bên trong là… gạch)',
    creature: { hp: 16, lifeMs: 9000, fireEveryMs: 1600, fire: { damage: 5, speed: 11, gravity: 0.5, radius: 0.14 } },
  },
  {
    id: 'tho-ngoc', name: 'Thỏ Ngọc', emoji: '🐰', glyph: 'infinity', category: 'summon', use: 'summon', weight: 4,
    howTo: 'Thả thỏ — thỏ ngọc bay sang ném bánh trung thu liên tục, khá lì đòn',
    creature: { hp: 20, lifeMs: 10000, fireEveryMs: 1400, fire: { damage: 4, speed: 12, gravity: 0.4, radius: 0.12 } },
  },
  {
    id: 'lucky-cat', name: 'Mèo Thần Tài', emoji: '🐱', glyph: 'star', category: 'summon', use: 'summon', weight: 4,
    howTo: 'Thả mèo ra — mèo ngồi cạnh bạn vẫy tay hồi máu, đối thủ phải tốn đòn để hạ nó',
    creature: { hp: 18, lifeMs: 10000, fireEveryMs: 1500, fire: { damage: 0, speed: 0, gravity: 0, radius: 0 }, guardHeal: 3 },
  },
]

/**
 * Hợp Thể: holding one of these two weapons and drawing the other fuses them
 * into this one. Never dealt as a card (not in WEAPONS).
 */
export interface FusionWeapon extends Weapon {
  fusion: [string, string]
}

export const FUSIONS: FusionWeapon[] = [
  {
    id: 'fire-arrow', name: 'Mũi Tên Lửa', emoji: '☄️', glyph: 'arc', category: 'attack', use: 'bow', weight: 0,
    fusion: ['bow', 'fireball'],
    howTo: 'Cung + Cầu Lửa: kéo cung bắn mũi tên lửa tự tìm mục tiêu',
    projectile: { damage: 32, speed: 34, gravity: 0.2, radius: 0.13, homing: 2.5 },
  },
  {
    id: 'steam-bomb', name: 'Bom Hơi Nước', emoji: '♨️', glyph: 'circle', category: 'attack', use: 'throw', weight: 0,
    fusion: ['fireball', 'water-balloon'],
    howTo: 'Cầu Lửa + Bóng Nước: quả bom hơi to, trúng là ướt sũng 7 giây',
    projectile: { damage: 22, speed: 14, gravity: 0.3, radius: 0.3, onHit: { id: 'soaked', durationMs: 7000 } },
  },
  {
    id: 'storm-hammer', name: 'Búa Sấm Mưa', emoji: '⛈️', glyph: 'bolt', category: 'attack', use: 'slam', weight: 0,
    fusion: ['thunder-hammer', 'water-gun'],
    howTo: 'Búa Sấm + Súng Nước: đập xuống tạo sóng điện rộng, choáng lâu',
    ground: { damage: 30, speed: 9, laneWidth: 1.6, onHit: { id: 'stun', durationMs: 1800 } },
  },
  {
    id: 'magnet-pan', name: 'Chảo Nam Châm', emoji: '🥘', glyph: 'v', category: 'defense', use: 'shield', weight: 0,
    fusion: ['frying-pan', 'magnet'],
    howTo: 'Chảo + Nam Châm: hút dính đồ ném tới, vung đúng lúc để phản các đòn khác',
    shield: { durationMs: 6000, radius: 0.22, charges: 2, reflect: true, catch: true },
  },
  {
    id: 'hotpot-deluxe', name: 'Lẩu Phở Thập Cẩm', emoji: '🍲', glyph: 'spiral', category: 'support', use: 'eat', weight: 0,
    fusion: ['pho-bo', 'lau-thai'],
    howTo: 'Phở + Lẩu Thái: hồi nhiều máu, 9 giây đánh đau hơn',
    heal: 16, status: { id: 'spicy', durationMs: 9000 },
  },
  {
    id: 'ice-arrow', name: 'Mũi Tên Băng', emoji: '🧊', glyph: 'arc', category: 'attack', use: 'bow', weight: 0,
    fusion: ['bow', 'snowball'],
    howTo: 'Cung + Cầu Tuyết: mũi tên băng bay cực nhanh, trúng là lạnh cóng 6 giây',
    projectile: { damage: 26, speed: 38, gravity: 0.15, radius: 0.11, onHit: { id: 'chill', durationMs: 6000 } },
  },
  {
    id: 'ice-gun', name: 'Súng Bắn Băng', emoji: '🌨️', glyph: 'zigzag', category: 'attack', use: 'gun', weight: 0, ammo: 5,
    fusion: ['water-gun', 'snowball'],
    howTo: 'Súng Nước + Cầu Tuyết: 5 viên đá băng, mỗi viên làm lạnh cóng 2,5 giây',
    projectile: { damage: 7, speed: 26, gravity: 0.1, radius: 0.1, onHit: { id: 'chill', durationMs: 2500 } },
  },
  {
    id: 'cat-fortune', name: 'Mèo Phát Lộc', emoji: '😸', glyph: 'star', category: 'summon', use: 'summon', weight: 0,
    fusion: ['lucky-cat', 'li-xi'],
    howTo: 'Mèo Thần Tài + Lì Xì: mèo vàng to khoẻ hơn, vẫy tay hồi 4 máu mỗi 1,5 giây trong 12 giây',
    creature: { hp: 28, lifeMs: 12000, fireEveryMs: 1500, fire: { damage: 0, speed: 0, gravity: 0, radius: 0 }, guardHeal: 4 },
  },
  {
    id: 'firecracker', name: 'Pháo Lì Xì', emoji: '🧨', glyph: 'caret', category: 'attack', use: 'throw', weight: 0,
    fusion: ['fireworks', 'li-xi'],
    howTo: 'Pháo Hoa + Lì Xì: tràng pháo đỏ nổ thành 7 tia, khiên khó mà đỡ hết',
    projectile: { damage: 18, speed: 14, gravity: 0.25, radius: 0.16, split: { afterMs: 380, count: 7, damage: 5, speed: 15, spread: 0.65 } },
  },
  {
    id: 'ruoc-den', name: 'Rước Đèn', emoji: '🏮', glyph: 's', category: 'attack', use: 'throw', weight: 0,
    fusion: ['den-ong-sao', 'fireworks'],
    howTo: 'Đèn Ông Sao + Pháo Hoa: chiếc đèn lồng to lượn tới, nảy khỏi khiên tới 2 lần',
    projectile: { damage: 22, speed: 10, gravity: 0, radius: 0.24, homing: 5, bounces: 2 },
  },
  {
    id: 'ong-gia-tuyet', name: 'Ông Già Tuyết', emoji: '☃️', glyph: 'heart', category: 'summon', use: 'summon', weight: 0,
    fusion: ['ong-gia-noel', 'snowball'],
    howTo: 'Ông Già Noel + Cầu Tuyết: ông bay sang ném cầu tuyết, trúng là lạnh cóng',
    creature: { hp: 22, lifeMs: 10000, fireEveryMs: 1600, fire: { damage: 5, speed: 12, gravity: 0.6, radius: 0.15, onHit: { id: 'chill', durationMs: 2500 } } },
  },
]

/** What `held` + `drawn` fuse into (order doesn't matter), or null. */
export function fusionOf(held: string, drawn: string): string | null {
  if (held === drawn) return null
  const f = FUSIONS.find(({ fusion: [a, b] }) => (a === held && b === drawn) || (a === drawn && b === held))
  return f ? f.id : null
}

/** Weapons that fuse with `id`, and what they make. */
export function fusionPartners(id: string): { partner: string; result: string }[] {
  return FUSIONS.filter((f) => f.fusion.includes(id)).map((f) => ({ partner: f.fusion[0] === id ? f.fusion[1] : f.fusion[0], result: f.id }))
}

export const WEAPON_BY_ID: Record<string, Weapon> = Object.fromEntries([...WEAPONS, ...FUSIONS].map((w) => [w.id, w]))

export function getWeapon(id: string): Weapon {
  const w = WEAPON_BY_ID[id]
  if (!w) throw new Error(`Unknown weapon: ${id}`)
  return w
}

export interface ChickenOutcome {
  id: 'peck' | 'egg' | 'betrayal' | 'giant'
  label: string
  weight: number
}

/** What the chicken does when it lands — rolled on impact. */
export const CHICKEN_OUTCOMES: ChickenOutcome[] = [
  { id: 'peck', label: 'Gà mổ tới tấp!', weight: 40 },
  { id: 'egg', label: 'Gà đẻ trứng — người ném được hồi máu 🥚', weight: 25 },
  { id: 'betrayal', label: 'Gà quay về mổ chủ 🤡', weight: 20 },
  { id: 'giant', label: 'GÀ KHỔNG LỒ!!!', weight: 15 },
]

export interface LiXiOutcome {
  id: 'fusion' | 'jackpot' | 'haste' | 'empty'
  label: string
  weight: number
}

/** What's inside the red envelope — rolled when you open it (numbers in config `liXi`). */
export const LIXI_OUTCOMES: LiXiOutcome[] = [
  { id: 'fusion', label: '🧧 Lì xì vũ khí Hợp Thể!', weight: 35 },
  { id: 'jackpot', label: '🧧 Lì xì to — hồi nhiều máu!', weight: 30 },
  { id: 'haste', label: '🧧 Lì xì may mắn — tay nhanh như gió!', weight: 20 },
  { id: 'empty', label: '🧧 Toàn tiền âm phủ… 🤡', weight: 15 },
]

export const CATEGORY_LABEL: Record<WeaponCategory, string> = {
  attack: 'Tấn công',
  defense: 'Phòng thủ',
  support: 'Hồi phục',
  summon: 'Triệu hồi',
}

export const USE_LABEL: Record<UseMode, string> = {
  throw: 'Ném',
  shield: 'Đỡ',
  bow: 'Kéo cung',
  gun: 'Bắn',
  slam: 'Đập',
  slash: 'Cào',
  beam: 'Chiếu tia',
  eat: 'Ăn',
  summon: 'Thả',
  blast: 'Nạp & bắn',
  snap: 'Búng tay',
}

/** What a hand sign looks like, for the HUD hint and the codex (emoji + short Vietnamese text). */
export const SIGN_HINT: Record<HandSign, { emoji: string; text: string; touch: string }> = {
  spider: { emoji: '🤟', text: 'Trỏ + út giơ lên, giữa + áp út gập', touch: 'Chạm để bắn tơ' },
  palm: { emoji: '✋', text: 'Xoè tay hướng vào cam, giữ để nạp', touch: 'Giữ chạm để nạp, thả ra để bắn' },
  fist: { emoji: '✊', text: 'Nắm chặt tay rồi đấm xuống', touch: 'Vuốt mạnh xuống' },
  snap: { emoji: '🫰', text: 'Chụm cái + giữa rồi búng bật ra', touch: 'Chạm 2 lần liền' },
}

/** The Siêu Anh Hùng pack (for tests, docs and the online capability check). */
export const HERO_IDS = ['web-shooter', 'repulsor-glove', 'rage-fist', 'six-gem-gauntlet', 'boomerang-shield', 'portal-ring'] as const
