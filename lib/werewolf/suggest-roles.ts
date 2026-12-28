import { groupRoles } from './role-bundles'
import type { RoleDef } from './types'

/** Vai đặc biệt thêm dần theo số người, để ván ít người không bị quá nhiều chức năng. */
const SPECIALS: [minPlayers: number, key: string][] = [
  [4, 'role-seer'],
  [5, 'role-guard'],
  [6, 'witch'],
  [8, 'role-hunter-both'],
  [10, 'role-cupid'],
  [12, 'role-elder'],
]

/** Bộ vai gợi ý: khoảng 1/4 là Sói, còn lại chức năng và Dân thường. Đủ đúng số người chơi. */
export function suggestRoles(roles: RoleDef[], players: number): { counts: Record<string, number>; label: string } {
  const counts: Record<string, number> = {}
  const parts: string[] = []
  const groups = groupRoles(roles)
  const add = (key: string, n: number) => {
    const group = groups.find((g) => g.key === key)
    if (!group || n <= 0) return 0
    for (const id of group.roleIds) counts[id] = n
    parts.push(n > 1 ? `${n} ${group.name}` : group.name.replace(/ \(.*\)$/, ''))
    return n
  }
  let left = players - add('role-wolf', Math.max(1, Math.floor((players + 1) / 4)))
  for (const [min, key] of SPECIALS) if (players >= min) left -= add(key, 1)
  add('role-villager', left)
  return { counts, label: parts.join(' · ') }
}
