// Cosmetic gloves for the player's virtual hand. Pure data — the 3D hand
// (components/games/doodle-duel/scene/glove-hand.tsx) reads these numbers.
// Gloves change looks and ink colour only, never gameplay.

export type GloveId = 'arcane' | 'boxer' | 'dishwash' | 'golden' | 'robot' | 'bone' | 'ember' | 'woolly' | 'bare' | 'jade-dragon' | 'galaxy' | 'neon' | 'crown' | 'ink' | 'frost' | 'blossom' | 'carp' | 'moon' | 'candy'

export interface GloveSurface {
  color: string
  roughness: number
  metalness: number
  /** Glossy top coat (rubber, lacquer). */
  clearcoat?: number
  emissive?: string
  emissiveIntensity?: number
  /** Soft fabric sheen (wool). */
  sheen?: string
}

export interface GloveSpec {
  id: GloveId
  name: string
  emoji: string
  blurb: string
  /** Main surface (fingers + palm). */
  base: GloveSurface
  /** Fingertips (defaults to base). */
  tips?: GloveSurface
  /** Knuckle caps (defaults to base). */
  knuckles?: GloveSurface
  /** Wrist cuff / sleeve. */
  cuff: (GloveSurface & { length: number; radius: number; rim?: boolean }) | null
  /** Finger thickness multiplier (1 = normal). */
  thickness: number
  /** Edge light colour (fresnel rim) — what makes the hand pop against the sky. */
  rim: string
  rimStrength: number
  emblem: { kind: 'gem' | 'ring' | 'bolt'; color: string } | null
  /** Stitched seam / panel line around the back of the hand (thread colour, optional glow). */
  stitch?: { color: string; glow?: number }
  /** Fingernails (bare hands only). */
  nails?: GloveSurface
  /** Particles around the hand. */
  fx: 'sparkle' | 'ember' | 'snow' | 'petal' | null
  /** Colour of the ink you draw with. */
  ink: string
  /** Legendary gloves: the achievement (id) that unlocks them. */
  unlock?: string
}

export const GLOVES: GloveSpec[] = [
  {
    id: 'arcane',
    name: 'Tay Phép Tím',
    emoji: '🔮',
    blurb: 'Bàn tay phát sáng của pháp sư tập sự',
    base: { color: '#6D28D9', roughness: 0.35, metalness: 0.1, emissive: '#7C3AED', emissiveIntensity: 0.28 },
    tips: { color: '#C4B5FD', roughness: 0.3, metalness: 0, emissive: '#A78BFA', emissiveIntensity: 0.75 },
    knuckles: { color: '#DDD6FE', roughness: 0.3, metalness: 0, emissive: '#A78BFA', emissiveIntensity: 0.45 },
    cuff: { color: '#2E1065', roughness: 0.5, metalness: 0.2, emissive: '#7C3AED', emissiveIntensity: 0.25, length: 0.07, radius: 1.12, rim: true },
    thickness: 1,
    rim: '#C4B5FD',
    rimStrength: 0.9,
    emblem: { kind: 'ring', color: '#E9D5FF' },
    stitch: { color: '#DDD6FE', glow: 0.9 },
    fx: 'sparkle',
    ink: '#A78BFA',
  },
  {
    id: 'boxer',
    name: 'Găng Đấu Sĩ',
    emoji: '🥊',
    blurb: 'Da bò khâu tay, đinh tán bạc ở khớp',
    base: { color: '#7A3E1D', roughness: 0.62, metalness: 0.05 },
    tips: { color: '#5B2C12', roughness: 0.7, metalness: 0 },
    knuckles: { color: '#D4D4D8', roughness: 0.2, metalness: 1 },
    cuff: { color: '#2B1A10', roughness: 0.8, metalness: 0, length: 0.09, radius: 1.18, rim: true },
    thickness: 1.12,
    rim: '#FDBA74',
    rimStrength: 0.55,
    emblem: { kind: 'bolt', color: '#FBBF24' },
    stitch: { color: '#F5E6C8' },
    fx: null,
    ink: '#FBBF24',
  },
  {
    id: 'dishwash',
    name: 'Găng Rửa Bát',
    emoji: '🧤',
    blurb: 'Cao su vàng chói, chống nước, chống… phép',
    base: { color: '#FACC15', roughness: 0.28, metalness: 0, clearcoat: 1 },
    cuff: { color: '#FACC15', roughness: 0.28, metalness: 0, clearcoat: 1, length: 0.16, radius: 1.35, rim: true },
    thickness: 1.08,
    rim: '#FEF9C3',
    rimStrength: 0.6,
    emblem: null,
    fx: null,
    ink: '#FDE047',
  },
  {
    id: 'golden',
    name: 'Găng Vàng Ròng',
    emoji: '✨',
    blurb: 'Vàng 24K, gắn một viên ngọc lam',
    base: { color: '#E8B23A', roughness: 0.22, metalness: 1 },
    tips: { color: '#F5D27A', roughness: 0.18, metalness: 1 },
    knuckles: { color: '#B7791F', roughness: 0.25, metalness: 1 },
    cuff: { color: '#C8901F', roughness: 0.25, metalness: 1, length: 0.08, radius: 1.2, rim: true },
    thickness: 1.08,
    rim: '#FEF3C7',
    rimStrength: 0.7,
    emblem: { kind: 'gem', color: '#22D3EE' },
    stitch: { color: '#8A5A12' },
    fx: 'sparkle',
    ink: '#FDE68A',
  },
  {
    id: 'robot',
    name: 'Tay Rô-bốt',
    emoji: '🤖',
    blurb: 'Hợp kim chrome, khớp phát sáng xanh',
    base: { color: '#CBD5E1', roughness: 0.18, metalness: 0.95 },
    tips: { color: '#475569', roughness: 0.3, metalness: 0.9 },
    knuckles: { color: '#22D3EE', roughness: 0.2, metalness: 0.2, emissive: '#22D3EE', emissiveIntensity: 1.4 },
    cuff: { color: '#334155', roughness: 0.3, metalness: 0.9, length: 0.08, radius: 1.15 },
    thickness: 0.95,
    rim: '#67E8F9',
    rimStrength: 0.9,
    emblem: { kind: 'ring', color: '#22D3EE' },
    stitch: { color: '#22D3EE', glow: 1.3 },
    fx: null,
    ink: '#67E8F9',
  },
  {
    id: 'bone',
    name: 'Tay Xương',
    emoji: '💀',
    blurb: 'Lấy từ phòng thí nghiệm sinh học',
    base: { color: '#EDE7DA', roughness: 0.75, metalness: 0 },
    knuckles: { color: '#F5F0E6', roughness: 0.7, metalness: 0 },
    cuff: null,
    thickness: 0.62,
    rim: '#BEF264',
    rimStrength: 0.7,
    emblem: null,
    fx: null,
    ink: '#D9F99D',
  },
  {
    id: 'ember',
    name: 'Găng Hỏa Diệm',
    emoji: '🔥',
    blurb: 'Đen như than, nóng như chảo dầu',
    base: { color: '#1C1917', roughness: 0.55, metalness: 0.3, emissive: '#EA580C', emissiveIntensity: 0.1 },
    tips: { color: '#FDE047', roughness: 0.4, metalness: 0, emissive: '#F97316', emissiveIntensity: 1.4 },
    knuckles: { color: '#F97316', roughness: 0.4, metalness: 0, emissive: '#EA580C', emissiveIntensity: 1 },
    cuff: { color: '#0C0A09', roughness: 0.6, metalness: 0.4, emissive: '#C2410C', emissiveIntensity: 0.3, length: 0.08, radius: 1.16, rim: true },
    thickness: 1.04,
    rim: '#FB923C',
    rimStrength: 1,
    emblem: { kind: 'gem', color: '#F97316' },
    stitch: { color: '#F97316', glow: 1.1 },
    fx: 'ember',
    ink: '#FB923C',
  },
  {
    id: 'woolly',
    name: 'Găng Len Noel',
    emoji: '🧶',
    blurb: 'Bà ngoại đan, ấm áp cả mùa đông',
    base: { color: '#B91C1C', roughness: 0.95, metalness: 0, sheen: '#7F1D1D' },
    tips: { color: '#F8FAFC', roughness: 0.95, metalness: 0, sheen: '#FFFFFF' },
    cuff: { color: '#F8FAFC', roughness: 1, metalness: 0, sheen: '#FFFFFF', length: 0.08, radius: 1.45 },
    thickness: 1.18,
    rim: '#FECACA',
    rimStrength: 0.45,
    emblem: null,
    stitch: { color: '#F8FAFC' },
    fx: 'snow',
    ink: '#FCA5A5',
  },
  {
    id: 'bare',
    name: 'Tay Trần',
    emoji: '✋',
    blurb: 'Không găng — tay thật, áo hoodie',
    base: { color: '#D9A37A', roughness: 0.6, metalness: 0 },
    tips: { color: '#E9BFA0', roughness: 0.45, metalness: 0 },
    cuff: { color: '#27272A', roughness: 0.9, metalness: 0, sheen: '#52525B', length: 0.22, radius: 1.5 },
    thickness: 0.95,
    rim: '#FED7AA',
    rimStrength: 0.4,
    emblem: null,
    nails: { color: '#F3D3C2', roughness: 0.18, metalness: 0, clearcoat: 1 },
    fx: null,
    ink: '#A78BFA',
  },
  // ── Legendary: unlocked by achievements ──
  {
    id: 'jade-dragon',
    name: 'Găng Long Ngọc',
    emoji: '🐲',
    blurb: 'Vảy ngọc bích, móng vàng — dành cho ai hạ được Ác Mộng',
    base: { color: '#047857', roughness: 0.25, metalness: 0.35, clearcoat: 1, emissive: '#065F46', emissiveIntensity: 0.25 },
    tips: { color: '#FDE68A', roughness: 0.2, metalness: 1, emissive: '#F59E0B', emissiveIntensity: 0.5 },
    knuckles: { color: '#FBBF24', roughness: 0.2, metalness: 1 },
    cuff: { color: '#7F1D1D', roughness: 0.4, metalness: 0.3, emissive: '#B91C1C', emissiveIntensity: 0.3, length: 0.08, radius: 1.16, rim: true },
    thickness: 1.05,
    rim: '#6EE7B7',
    rimStrength: 0.9,
    emblem: { kind: 'gem', color: '#F87171' },
    stitch: { color: '#FBBF24', glow: 0.3 },
    fx: 'ember',
    ink: '#34D399',
    unlock: 'beat-nightmare',
  },
  {
    id: 'galaxy',
    name: 'Găng Thiên Hà',
    emoji: '🌌',
    blurb: 'Cả dải ngân hà trong lòng bàn tay — cho bậc thầy nét vẽ',
    base: { color: '#1E1B4B', roughness: 0.3, metalness: 0.2, emissive: '#312E81', emissiveIntensity: 0.5 },
    tips: { color: '#F0ABFC', roughness: 0.2, metalness: 0, emissive: '#E879F9', emissiveIntensity: 1.3 },
    knuckles: { color: '#67E8F9', roughness: 0.2, metalness: 0, emissive: '#22D3EE', emissiveIntensity: 1 },
    cuff: { color: '#0F172A', roughness: 0.4, metalness: 0.3, emissive: '#6366F1', emissiveIntensity: 0.5, length: 0.07, radius: 1.14, rim: true },
    thickness: 1,
    rim: '#A5B4FC',
    rimStrength: 1.1,
    emblem: { kind: 'ring', color: '#F0ABFC' },
    stitch: { color: '#67E8F9', glow: 1.1 },
    fx: 'sparkle',
    ink: '#F0ABFC',
    unlock: 'perfects-50',
  },
  {
    id: 'neon',
    name: 'Găng Neon Sài Gòn',
    emoji: '🌃',
    blurb: 'Đèn neon phố đêm — cho người leo hết tháp',
    base: { color: '#0A0A0A', roughness: 0.4, metalness: 0.4, clearcoat: 0.8 },
    tips: { color: '#FF2D95', roughness: 0.2, metalness: 0, emissive: '#FF2D95', emissiveIntensity: 1.6 },
    knuckles: { color: '#22D3EE', roughness: 0.2, metalness: 0, emissive: '#22D3EE', emissiveIntensity: 1.4 },
    cuff: { color: '#18181B', roughness: 0.5, metalness: 0.4, emissive: '#FF2D95', emissiveIntensity: 0.6, length: 0.08, radius: 1.15, rim: true },
    thickness: 1,
    rim: '#FF2D95',
    rimStrength: 1.2,
    emblem: { kind: 'bolt', color: '#22D3EE' },
    stitch: { color: '#FF2D95', glow: 1.6 },
    fx: 'sparkle',
    ink: '#22D3EE',
    unlock: 'tower-clear',
  },
  {
    id: 'crown',
    name: 'Găng Vương Miện',
    emoji: '👑',
    blurb: 'Vàng ròng nạm hồng ngọc — chỉ dành cho Huyền Thoại',
    base: { color: '#F5F5F4', roughness: 0.25, metalness: 0.2, clearcoat: 1 },
    tips: { color: '#FACC15', roughness: 0.15, metalness: 1, emissive: '#F59E0B', emissiveIntensity: 0.35 },
    knuckles: { color: '#DC2626', roughness: 0.1, metalness: 0.3, emissive: '#EF4444', emissiveIntensity: 0.6 },
    cuff: { color: '#991B1B', roughness: 0.55, metalness: 0.1, emissive: '#7F1D1D', emissiveIntensity: 0.25, length: 0.11, radius: 1.2, rim: true },
    thickness: 1.02,
    rim: '#FDE68A',
    rimStrength: 1.1,
    emblem: { kind: 'gem', color: '#EF4444' },
    stitch: { color: '#FACC15', glow: 0.3 },
    fx: 'sparkle',
    ink: '#FACC15',
    unlock: 'rank-legend',
  },
  {
    id: 'ink',
    name: 'Găng Mực Tàu',
    emoji: '🖌️',
    blurb: 'Sơn mài đen bóng, triện son đỏ — của người viết thư pháp mỗi ngày',
    base: { color: '#18181B', roughness: 0.18, metalness: 0.05, clearcoat: 1 },
    tips: { color: '#0A0A0A', roughness: 0.1, metalness: 0, clearcoat: 1, emissive: '#3F3F46', emissiveIntensity: 0.2 },
    knuckles: { color: '#B91C1C', roughness: 0.4, metalness: 0, emissive: '#DC2626', emissiveIntensity: 0.35 },
    cuff: { color: '#FEF3C7', roughness: 0.8, metalness: 0, length: 0.12, radius: 1.16, rim: true },
    thickness: 0.98,
    rim: '#FEF3C7',
    rimStrength: 0.85,
    emblem: { kind: 'gem', color: '#DC2626' },
    stitch: { color: '#B91C1C', glow: 0.2 },
    fx: null,
    ink: '#F5F5F4',
    unlock: 'quests-15',
  },
  {
    id: 'frost',
    name: 'Găng Băng Giá',
    emoji: '❄️',
    blurb: 'Pha lê băng trong veo, đầu ngón lạnh buốt — quà đêm Noel',
    base: { color: '#38BDF8', roughness: 0.12, metalness: 0.25, clearcoat: 1, emissive: '#0369A1', emissiveIntensity: 0.2 },
    tips: { color: '#E0F2FE', roughness: 0.05, metalness: 0, clearcoat: 1, emissive: '#22D3EE', emissiveIntensity: 0.7 },
    knuckles: { color: '#7DD3FC', roughness: 0.1, metalness: 0.3, emissive: '#06B6D4', emissiveIntensity: 0.45 },
    cuff: { color: '#E2E8F0', roughness: 0.9, metalness: 0, sheen: '#FFFFFF', length: 0.1, radius: 1.3 },
    thickness: 1,
    rim: '#67E8F9',
    rimStrength: 0.9,
    emblem: { kind: 'gem', color: '#67E8F9' },
    stitch: { color: '#E0F2FE', glow: 0.6 },
    fx: 'snow',
    ink: '#A5F3FC',
    unlock: 'noel-win',
  },
  {
    id: 'blossom',
    name: 'Găng Hoa Xuân',
    emoji: '🌸',
    blurb: 'Lụa hồng thêu hoa đào, cánh hoa bay theo tay — xuân về sau khi băng tan',
    base: { color: '#DB2777', roughness: 0.55, metalness: 0.05, sheen: '#F9A8D4', emissive: '#831843', emissiveIntensity: 0.2 },
    tips: { color: '#FBCFE8', roughness: 0.45, metalness: 0, emissive: '#EC4899', emissiveIntensity: 0.5 },
    knuckles: { color: '#F472B6', roughness: 0.4, metalness: 0.1, emissive: '#EC4899', emissiveIntensity: 0.3 },
    cuff: { color: '#15803D', roughness: 0.5, metalness: 0.2, emissive: '#166534', emissiveIntensity: 0.2, length: 0.08, radius: 1.16, rim: true },
    thickness: 1,
    rim: '#F9A8D4',
    rimStrength: 0.6,
    emblem: { kind: 'gem', color: '#FDE68A' },
    stitch: { color: '#FBCFE8', glow: 0.3 },
    fx: 'petal',
    ink: '#F9A8D4',
    unlock: 'boss-snowqueen',
  },
  {
    id: 'carp',
    name: 'Găng Cá Chép',
    emoji: '🏮',
    blurb: 'Vảy cá chép vàng đỏ, lấp lánh như đèn lồng — quà Táo Quân để lại trước khi về trời',
    base: { color: '#DC2626', roughness: 0.35, metalness: 0.45, sheen: '#FCA5A5', emissive: '#7F1D1D', emissiveIntensity: 0.25 },
    tips: { color: '#FACC15', roughness: 0.25, metalness: 0.8, emissive: '#CA8A04', emissiveIntensity: 0.5 },
    knuckles: { color: '#F59E0B', roughness: 0.3, metalness: 0.7, emissive: '#B45309', emissiveIntensity: 0.35 },
    cuff: { color: '#FACC15', roughness: 0.3, metalness: 0.85, emissive: '#A16207', emissiveIntensity: 0.3, length: 0.09, radius: 1.18, rim: true },
    thickness: 1,
    rim: '#FDE047',
    rimStrength: 0.8,
    emblem: { kind: 'gem', color: '#FACC15' },
    stitch: { color: '#FACC15', glow: 0.3 },
    fx: 'ember',
    ink: '#FCD34D',
    unlock: 'boss-tao',
  },
  {
    id: 'moon',
    name: 'Găng Cung Trăng',
    emoji: '🌕',
    blurb: 'Lụa trắng ngà dệt ánh trăng rằm, đầu ngón vàng như đèn ông sao — Chị Hằng tặng khi về cung',
    base: { color: '#E0E7FF', roughness: 0.4, metalness: 0.15, sheen: '#FEF3C7', emissive: '#6366F1', emissiveIntensity: 0.18 },
    tips: { color: '#FDE68A', roughness: 0.3, metalness: 0.6, emissive: '#F59E0B', emissiveIntensity: 0.6 },
    knuckles: { color: '#C7D2FE', roughness: 0.35, metalness: 0.3, emissive: '#818CF8', emissiveIntensity: 0.3 },
    cuff: { color: '#FDE68A', roughness: 0.3, metalness: 0.8, emissive: '#D97706', emissiveIntensity: 0.35, length: 0.09, radius: 1.18, rim: true },
    thickness: 1,
    rim: '#FEF3C7',
    rimStrength: 0.8,
    emblem: { kind: 'gem', color: '#FEF3C7' },
    stitch: { color: '#FDE68A', glow: 0.5 },
    fx: 'sparkle',
    ink: '#FDE68A',
    unlock: 'boss-hang',
  },
  {
    id: 'candy',
    name: 'Găng Kẹo Gậy',
    emoji: '🍭',
    blurb: 'Len đỏ thơm mùi bạc hà, đầu ngón trắng như tuyết — đan riêng cho ai nghiện kẹo gậy',
    base: { color: '#DC2626', roughness: 0.85, metalness: 0, sheen: '#FCA5A5', emissive: '#7F1D1D', emissiveIntensity: 0.12 },
    tips: { color: '#F8FAFC', roughness: 0.9, metalness: 0, sheen: '#FFFFFF' },
    knuckles: { color: '#F8FAFC', roughness: 0.9, metalness: 0, sheen: '#FFFFFF' },
    cuff: { color: '#F8FAFC', roughness: 0.95, metalness: 0, sheen: '#FFFFFF', length: 0.11, radius: 1.25, rim: true },
    thickness: 1.1,
    rim: '#FECACA',
    rimStrength: 0.6,
    emblem: { kind: 'ring', color: '#16A34A' },
    stitch: { color: '#F8FAFC' },
    fx: 'snow',
    ink: '#F87171',
    unlock: 'candy-20',
  },
]

export const DEFAULT_GLOVE: GloveId = 'arcane'

const BY_ID = new Map(GLOVES.map((g) => [g.id, g]))

export function getGlove(id: string | null | undefined): GloveSpec {
  return BY_ID.get(id as GloveId) ?? (BY_ID.get(DEFAULT_GLOVE) as GloveSpec)
}

export function isGloveId(id: unknown): id is GloveId {
  return typeof id === 'string' && BY_ID.has(id as GloveId)
}
