// Chiến Tranh Trên Bàn — the lie of the land. Everything in the way is round: that makes walking around it simple, and
// whatever stands on one side stands on the other too, turned half way round, so that no side has it easier.

/** New ones go to the end: the numbers travel between phones. */
export const MAPS = ['dong', 'ho', 'da', 'rung', 'tuyet', 'cat'] as const
export type MapId = (typeof MAPS)[number]
export interface Block { x: number; z: number; r: number }
interface Land { name: string; text: string; /** Nobody walks in here, arrows fly over. */ blocks: readonly Block[]; /** Among trees: slower, and harder to hit from afar. */ woods: readonly Block[] }

const both = (list: readonly Block[]): Block[] => list.flatMap((b) => (b.x === 0 && b.z === 0 ? [b] : [b, { x: -b.x, z: -b.z, r: b.r }]))

export const LANDS: Record<MapId, Land> = {
  dong: { name: 'Đồng cỏ', text: 'Trống trải, hai đội gặp nhau ở giữa', blocks: [], woods: [] },
  ho: { name: 'Hồ lớn', text: 'Hồ nước chắn giữa sân, chỉ có hai lối hẹp đi qua ngay mỏ vàng', blocks: both([{ x: 0, z: 0, r: 1.35 }]), woods: [] },
  da: { name: 'Đèo đá', text: 'Đá tảng chia sân thành nhiều ngả, dễ đánh vòng ra sau', blocks: both([{ x: 3.4, z: 0.9, r: 0.95 }, { x: 4, z: -2.3, r: 0.75 }, { x: 8.2, z: -0.3, r: 0.8 }]), woods: [] },
  rung: { name: 'Rừng thưa', text: 'Trong rừng đi chậm, nhưng tên khó trúng', blocks: [], woods: both([{ x: 3.3, z: 1.5, r: 1.5 }, { x: 3.6, z: -1.9, r: 1.1 }]) },
  tuyet: { name: 'Đồi tuyết', text: 'Rừng thông phủ tuyết nằm giữa đường, mỗi bên có tảng đá che trước thành', blocks: both([{ x: 6.6, z: -0.3, r: 0.9 }]), woods: both([{ x: 2.3, z: 0.2, r: 1.35 }]) },
  cat: { name: 'Sa mạc', text: 'Phế tích nằm rải rác, chỗ nào cũng có lối vòng ra sau lưng địch', blocks: both([{ x: 0, z: 0, r: 0.85 }, { x: 3.3, z: -1.3, r: 0.7 }, { x: 5.6, z: 0.9, r: 0.75 }]), woods: [] },
}
/** In the woods people walk at this part of their pace, and arrows and bolts do this part of their harm. */
export const WOODS = { pace: 0.72, harm: 0.55 }

export const inWoods = (map: MapId, x: number, z: number) => LANDS[map].woods.some((b) => Math.hypot(x - b.x, z - b.z) < b.r)

/** Out of whatever is in the way, by the shortest way, staying between -wide and wide. */
export function clear(map: MapId, x: number, z: number, body: number, wide: number): { x: number; z: number } {
  for (const b of LANDS[map].blocks) {
    const d = Math.hypot(x - b.x, z - b.z)
    const need = b.r + body
    if (d >= need) continue
    const [nx, nz] = d > 1e-3 ? [(x - b.x) / d, (z - b.z) / d] : [1, 0]
    x = b.x + nx * need
    z = b.z + nz * need
    if (Math.abs(z) <= wide) continue
    // No room between the rock and the edge: along the edge instead.
    z = Math.sign(z) * wide
    const along = Math.sqrt(Math.max(0, need ** 2 - (z - b.z) ** 2))
    x = b.x + (x >= b.x ? along : -along)
  }
  return { x, z }
}

/** Where to head for now on the way to (x, z): past the first thing in the way, or straight there. */
export function way(map: MapId, from: { x: number; z: number }, x: number, z: number, body: number, wide: number): { x: number; z: number } {
  const dx = x - from.x
  const dz = z - from.z
  const far = Math.hypot(dx, dz)
  if (far < 1e-6) return { x, z }
  let first: Block | null = null
  let near = Infinity
  for (const b of LANDS[map].blocks) {
    const along = ((b.x - from.x) * dx + (b.z - from.z) * dz) / far
    const off = Math.abs((b.x - from.x) * dz - (b.z - from.z) * dx) / far
    if (along <= 0 || along - b.r > far || off >= b.r + body || along >= near) continue
    near = along
    first = b
  }
  if (!first) return { x, z }
  // Around whichever side is nearer and has room for him.
  const { x: bx, z: bz, r } = first as Block
  const need = r + body + 0.12
  const side = dx * (bz - from.z) - dz * (bx - from.x) > 0 ? 1 : -1
  const at = (s: number) => ({ x: bx + (dz / far) * need * s, z: bz - (dx / far) * need * s })
  const good = at(side)
  return Math.abs(good.z) <= wide + 0.05 ? good : at(-side)
}
