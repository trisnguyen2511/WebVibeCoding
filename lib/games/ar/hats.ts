// Hats for the paper animals. They only look good; what opens them are the stars of all the AR games together.
export const HATS = [
  { id: 'khong', name: 'Đầu trần', icon: '➖', stars: 0 },
  { id: 'non-la', name: 'Nón lá', icon: '👒', stars: 3 },
  { id: 'sinh-nhat', name: 'Mũ sinh nhật', icon: '🎉', stars: 8 },
  { id: 'dau-bep', name: 'Mũ đầu bếp', icon: '🍳', stars: 15 },
  { id: 'ninja', name: 'Khăn ninja', icon: '🥷', stars: 24 },
  { id: 'cuop-bien', name: 'Mũ cướp biển', icon: '🏴‍☠️', stars: 35 },
  { id: 'phu-thuy', name: 'Mũ phù thuỷ', icon: '🧙', stars: 48 },
  { id: 'thien-than', name: 'Vòng thiên thần', icon: '😇', stars: 64 },
  { id: 'vuong-mien', name: 'Vương miện', icon: '👑', stars: 85 },
] as const
export type Hat = (typeof HATS)[number]['id']
export const asHat = (v: unknown): Hat => HATS.find((h) => h.id === v)?.id ?? 'khong'
/** The next one to be opened, if any. */
export const nextHat = (stars: number) => HATS.find((h) => h.stars > stars)
