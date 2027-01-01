import { PERSON_COLORS, type Person, type Phase } from '@/lib/games/ar/site'

const DOING: Record<Phase, string> = { away: 'chưa vào', scan: 'đang quét giấy', build: 'đang xây' }
const PLAYING: Record<Phase, string> = { ...DOING, build: 'sẵn sàng' }

export function PersonRow({ person, me, battle }: { person: Person; me: boolean; battle?: boolean }) {
  return (
    <li className="flex min-h-[40px] items-center gap-3">
      <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full border border-border" style={{ backgroundColor: PERSON_COLORS[person.color] }} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{person.name}{me && <span className="font-normal text-fg/60"> (bạn)</span>}</span>
      <span className="text-sm text-fg/70">{(battle ? PLAYING : DOING)[person.phase]}</span>
    </li>
  )
}

/** In the game: the others, small, out of the way. */
export function FriendTags({ friends }: { friends: Person[] }) {
  if (!friends.length) return null
  return (
    <ul className="pointer-events-none flex flex-wrap gap-1.5 px-3" aria-label="Bạn cùng xây">
      {friends.map((f) => (
        <li key={f.id} className="flex max-w-[11rem] items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs">
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PERSON_COLORS[f.color] }} />
          <span className="truncate">{f.name}</span>
          {f.phase !== 'build' && <span className="shrink-0 text-white/70">{DOING[f.phase]}</span>}
        </li>
      ))}
    </ul>
  )
}
