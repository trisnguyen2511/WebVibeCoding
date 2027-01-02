'use client'
// Chiến Tranh Trên Bàn — what covers the field now and then: waiting, the result, the menu, putting the board right.
import { Fragment, useState, type ReactNode } from 'react'
import { PRIMARY, SECONDARY } from '@/components/tool-ui'
import type { Session } from '@/lib/games/ar/engine'
import type { Side } from '@/lib/games/ar/war'
import { aimOf, callOf, goalText, loadBest, met, nextOf, starsFor, won as wonOf } from '@/lib/games/ar/war-campaign'
import type { Medal } from '@/lib/games/ar/war-medals'
import { SKILLS } from '@/lib/games/ar/war-bot'
import { colorOf, type Snap, type War } from '@/lib/games/ar/war-room'
import { setSound, soundOn } from '@/lib/games/ar/war-sound'
import { cx, HoldButton, MenuSheet, SessionPanel } from './camera'
import { Invite } from './invite'
import { NetRoad } from './net-road'
import { clock } from './war-hud'
import { InHand } from './war-offer'
import { StarRow } from './war-missions'
import type { Adjust } from './war-scene'

/** How the player has put the board right by hand, kept on this phone. */
const ADJUST_KEY = 'wv-ar-chien-tranh-san'
const LIFT = { step: 0.005, most: 0.1 }
export function loadAdjust(): Adjust {
  try {
    const raw = JSON.parse(localStorage.getItem(ADJUST_KEY) ?? '{}') as Partial<Adjust> | null
    const lift = Number(raw?.lift)
    return { lift: Number.isFinite(lift) ? Math.max(-LIFT.most, Math.min(LIFT.most, lift)) : 0, turn: ([0, 1, 2, 3] as const).find((t) => t === raw?.turn) ?? 0 }
  } catch { return { lift: 0, turn: 0 } }
}
export function saveAdjust(a: Adjust) {
  try { localStorage.setItem(ADJUST_KEY, JSON.stringify(a)) } catch { /* Then only for now. */ }
}

/** Where the buttons are: soldiers in one row without names, and the big ones under the left thumb. */
export interface Layout { lean: boolean; left: boolean }
const LAYOUT_KEY = 'wv-ar-chien-tranh-nut'
export function loadLayout(): Layout {
  try {
    const raw = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as Partial<Layout> | null
    return { lean: raw?.lean === true, left: raw?.left === true }
  } catch { return { lean: false, left: false } }
}
export function saveLayout(l: Layout) {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(l)) } catch { /* Then only for now. */ }
}

/** Whatever keeps the battle from going on, and how it ended. */
export function Notice({ war, snap, side, record, medals, onExit }: { war: War; snap: Snap; side: Side; /** Further than ever before. */ record: boolean; /** Medals this battle brought. */ medals: readonly Medal[]; onExit: () => void }) {
  const { stage, held, count, winner, time } = snap
  const { people, code, line, mission } = war
  const other = people.find((p) => p.color !== people[war.seat]?.color)
  if (line !== 'live') return null
  if (stage === 'over') {
    const won = winner === side
    const array = snap.mode === 'quan'
    const how = array ? (won ? 'Quân địch đã tan' : 'Quân của bạn đã tan') : snap.mode === 'mo' && snap.camps.every((c) => c.hp > 0) ? (won ? 'Bạn đủ điểm trước' : 'Địch đủ điểm trước') : snap.mode === 'tru' && won && snap.camps[1 - side].hp > 0 ? 'Thành vẫn đứng vững' : won ? 'Thành địch đã sập' : 'Thành của bạn đã sập'
    if (mission) {
      const won = wonOf(mission, snap, side)
      const { endless } = mission.setup
      const next = won ? nextOf(mission.id) : null
      return (
        <Card>
          <p className="text-sm text-white/80">{callOf(mission)}: {mission.name}</p>
          <p className="mt-1 font-display text-3xl font-bold" data-testid="result">{endless ? `Đợt ${snap.wave}` : won ? 'Thắng rồi!' : 'Thua rồi'}</p>
          {endless && <p className="mt-1 text-sm font-semibold text-accent-soft">{record ? 'Kỷ lục mới!' : `Kỷ lục: đợt ${loadBest(!!code)}`}</p>}
          <StarRow n={starsFor(mission, snap)} className="mt-1 block text-5xl" />
          <ul className="mx-auto mt-3 w-fit space-y-1 text-left text-sm">
            {[[aimOf(mission), won] as const, ...mission.goals.map((g) => [goalText(g), won && met(g, snap, mission, side)] as const)].map(([text, ok]) => (
              <li key={text} className={ok ? '' : 'text-white/60'}><span aria-hidden className="mr-2 inline-block w-4 text-center">{ok ? '✓' : '·'}</span>{text}<span className="sr-only">{ok ? ', đạt' : ', chưa đạt'}</span></li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-white/80">{how} sau <span className="font-mono">{clock(time)}</span>. Hạ {snap.camps[side].tally.felled}, mất {snap.camps[side].tally.lost} lính{array && <>. Dùng <span className="font-mono">{(mission.setup.gold?.[side] ?? 0) - snap.camps[side].gold}</span> vàng</>}</p>
          {endless && <InHand hand={snap.hand ?? {}} className="mt-3" />}
          <Fresh medals={medals} />
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={onExit} className={SECONDARY}>{code ? 'Nghỉ' : 'Chọn màn'}</button>
            <button type="button" onClick={() => war.again()} className={next ? SECONDARY : PRIMARY}>{array ? 'Xếp lại' : 'Đánh lại'}</button>
            {next && <button type="button" onClick={() => war.choose(next)} className={PRIMARY}>{callOf(next)}</button>}
          </div>
        </Card>
      )
    }
    return (
      <Card>
        <p className="font-display text-3xl font-bold" data-testid="result">{winner === 'draw' ? 'Hoà!' : won ? 'Thắng rồi!' : 'Thua rồi'}</p>
        <p className="mt-2 text-sm text-white/80">{winner === 'draw' ? 'Hai bên ngang nhau' : how} sau <span className="font-mono">{clock(time)}</span></p>
        <dl className="mt-4 grid grid-cols-[1fr_auto_1fr] items-baseline gap-x-3 gap-y-1.5 text-sm">
          <dt className="sr-only">Bên</dt>
          <dd className="truncate text-right font-semibold" style={{ color: colorOf(side) }}>{war.names[side]}</dd>
          <span />
          <dd className="truncate text-left font-semibold" style={{ color: colorOf((1 - side) as Side) }}>{war.names[1 - side]}</dd>
          {([['Hạ', 'felled'], ['Tự tay hạ', 'hero'], ['Lần chiếm mỏ', 'mines'], ['Nỏ và tuyệt chiêu', 'aimed']] as const).slice(0, array ? 1 : 4).map(([name, k]) => (
            <Fragment key={k}>
              <dd className="text-right font-mono text-base font-bold">{snap.camps[side].tally[k]}</dd>
              <dt className="text-xs text-white/70">{name}</dt>
              <dd className="text-left font-mono text-base font-bold">{snap.camps[1 - side].tally[k]}</dd>
            </Fragment>
          ))}
        </dl>
        <Fresh medals={medals} />
        <div className="mt-5 flex justify-center gap-2">
          <button type="button" onClick={onExit} className={SECONDARY}>Nghỉ</button>
          <button type="button" onClick={() => war.again()} className={PRIMARY}>Đánh trận nữa</button>
        </div>
      </Card>
    )
  }
  if (code && held) {
    if (!other) return <Card><p className="font-display text-lg font-semibold">{mission ? 'Chờ bạn của bạn vào phòng' : 'Chờ đối thủ vào phòng'}</p><p className="mt-2 font-mono text-3xl font-bold tracking-widest">{code}</p><p className="mt-2 text-sm text-white/80">Gửi mã này, hoặc mở ⋯ để lấy QR và link.</p></Card>
    return <Card><p className="font-display text-lg font-semibold">{other.phase === 'scan' ? `${other.name} đang quét tờ giấy` : other.phase === 'away' ? `${other.name} chưa vào trận` : `Đang chờ ${other.name}`}</p><p className="mt-1 text-sm text-white/80">Trận {stage === 'play' ? 'tạm dừng' : 'bắt đầu'} {stage === 'play' ? 'cho tới khi đủ hai người.' : 'khi cả hai đã sẵn sàng.'}</p></Card>
  }
  if (stage === 'count') return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" role="status">
      <p className="font-display text-8xl font-bold" style={{ textShadow: '0 2px 16px rgba(0,0,0,0.7)' }}>{count}</p>
      {war.mission && snap.mode !== 'quan' && (
        <div className="mx-6 mt-2 max-w-sm rounded-2xl bg-black/75 px-5 py-3 text-center">
          <p className="font-display text-lg font-semibold">{callOf(war.mission)}: {war.mission.name}</p>
          <p className="mt-1 text-sm text-white/85">{war.mission.text}</p>
        </div>
      )}
      <p className="mt-2 rounded-full bg-black/65 px-4 py-2 text-sm">Bạn ở thành <b style={{ color: colorOf(side) }}>{side ? 'xanh' : 'đỏ'}</b></p>
    </div>
  )
  return null
}

const Fresh = ({ medals }: { medals: readonly Medal[] }) => medals.length ? (
  <ul className="mt-4 space-y-1.5" aria-label="Huy chương mới">
    {medals.map((m) => (
      <li key={m.id} className="flex items-center gap-3 rounded-xl bg-accent/35 px-3 py-2 text-left">
        <span aria-hidden className="text-2xl">{m.icon}</span>
        <span className="text-sm"><b className="block">Huy chương mới: {m.name}</b><span className="text-white/80">{m.text}</span></span>
      </li>
    ))}
  </ul>
) : null

const Card = ({ children }: { children: ReactNode }) => (
  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
    <div className="pointer-events-auto max-h-full w-full max-w-sm overflow-y-auto rounded-3xl border border-white/15 bg-[#0F0F1A]/90 p-6 text-center" role="status">{children}</div>
  </div>
)

/** The board lies where the sheet lies. If that is not where it should be, this is the quick way out. */
export function Fixing({ adjust: { lift, turn }, onChange, onDone }: { adjust: Adjust; onChange: (a: Adjust) => void; onDone: () => void }) {
  const raise = (by: number) => onChange({ turn, lift: Math.round(Math.max(-LIFT.most, Math.min(LIFT.most, lift + by)) * 1000) / 1000 })
  const big = 'h-16 w-full rounded-2xl bg-black/60 text-base'
  return (
    <div className="absolute inset-x-0 bottom-0 p-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }} role="group" aria-label="Chỉnh sân">
      <div className="mx-auto max-w-md rounded-2xl bg-black/75 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="font-display text-lg font-semibold">Chỉnh sân cho sát mặt bàn</p>
          <p className="font-mono text-sm" data-testid="lift">{lift > 0 ? '+' : ''}{Math.round(lift * 1000)} mm</p>
        </div>
        <p className="mt-1 text-sm text-white/75">Cúi thấp nhìn ngang mép sân: thấy hở thì hạ xuống, thấy chìm thì nâng lên.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <HoldButton label="Hạ sân" disabled={lift <= -LIFT.most} every={110} onAct={() => raise(-LIFT.step)} className={big}>Hạ ↓</HoldButton>
          <HoldButton label="Nâng sân" disabled={lift >= LIFT.most} every={110} onAct={() => raise(LIFT.step)} className={big}>Nâng ↑</HoldButton>
          <HoldButton label="Xoay sân 90 độ" disabled={false} every={900} onAct={() => onChange({ lift, turn: ((turn + 1) % 4) as Adjust['turn'] })} className={big}>Xoay ⟳</HoldButton>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" className={SECONDARY} disabled={!lift && !turn} onClick={() => onChange({ lift: 0, turn: 0 })}>Về như tờ giấy</button>
          <button type="button" className={PRIMARY} onClick={onDone}>Xong</button>
        </div>
      </div>
    </div>
  )
}

export function Menu({ war, fast, onFast, layout, onLayout, session, startedAt, onFix, place, onClose }: { war: War; fast: boolean; onFast: (on: boolean) => void; layout: Layout; onLayout: (l: Layout) => void; session: Session; startedAt: number; onFix: () => void; place: ReactNode; onClose: () => void }) {
  const [loud, setLoud] = useState(soundOn)
  const { code, snap } = war
  return (
    <MenuSheet onClose={onClose}>
      {code ? <Invite code={code} game="chien-tranh" title="Chiến Tranh Trên Bàn" text={`Vào phòng ${code} đánh với mình một trận`} /> : <p className="text-sm text-fg/70">Trận đang tạm dừng.</p>}
      {code && <NetRoad />}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={loud} className={SECONDARY} onClick={() => { setSound(!loud); setLoud(!loud) }}>Âm thanh: {loud ? 'bật' : 'tắt'}</button>
        {place}
        <button type="button" className={cx(SECONDARY, 'col-span-2')} onClick={onFix}>Chỉnh sân: nâng, hạ, xoay</button>
        {!code && snap.mode !== 'quan' && <button type="button" aria-pressed={fast} className={cx(SECONDARY, 'col-span-2')} onClick={() => onFast(!fast)}><span aria-hidden>⏩</span> Tốc độ trận: {fast ? 'nhanh ×2, tự tay cầm quân thì về ×1' : 'thường'}</button>}
        <button type="button" aria-pressed={layout.lean} className={SECONDARY} onClick={() => onLayout({ ...layout, lean: !layout.lean })}>Nút mua: {layout.lean ? 'gọn' : 'đầy đủ'}</button>
        <button type="button" aria-pressed={layout.left} className={SECONDARY} onClick={() => onLayout({ ...layout, left: !layout.left })}>Nút Bắn: bên {layout.left ? 'trái' : 'phải'}</button>
        {war.boss && snap.stage === 'play' && <button type="button" className={cx(SECONDARY, 'col-span-2')} onClick={() => { war.again(); onClose() }}>Bỏ trận này, đánh lại từ đầu</button>}
      </div>
      <SessionPanel session={session} startedAt={startedAt} game="Chiến Tranh Trên Bàn" played={`${snap.units.length} lính, sân ${snap.length} m${code ? ', hai người' : `, máy thu vàng ${SKILLS[war.level].pay}`}`} />
    </MenuSheet>
  )
}
