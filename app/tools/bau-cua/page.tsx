'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { FIELD, FOCUS, PRIMARY, QUIET, SECONDARY, Panel, Sheet } from '@/components/tool-ui'
import {
  CHIPS, FACES, FACE_NAMES, LOAN, MAX_PLAYERS, MAX_START, MIN_PLAYERS, MIN_START, NAME_MAX,
  addPlayer, anyBet, applyRoll, available, betTotal, bettors, emptyGame, faceShare, initials, matches, newRound,
  placeBet, removePlayer, renamePlayer, resetGame, rollDice, rotateBanker, sanitize, setBanker, setStartXu, signed,
  takeBack, tileTotal, topUp,
  type BauCua, type BcPlayer, type Face, type Roll,
} from '@/lib/bau-cua'
import { randomInt } from '@/lib/password'
import { PLAYER_COLORS } from '@/lib/score-board'

const KEY = 'wv-bau-cua'
const SHAKE_MS = 1200
const EMOJI: Record<Face, string> = { 0: '🦌', 1: '', 2: '🐓', 3: '🐟', 4: '🦀', 5: '🦐' }
const WIN = 'text-emerald-400 [[data-theme=light]_&]:text-emerald-700'
const LOSE = 'text-red-400 [[data-theme=light]_&]:text-red-600'

function readGame(): BauCua {
  try { return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return emptyGame() }
}

/** One of the six pictures. Bầu has no emoji, so it is drawn; all six fill the same box. */
function Picture({ face, size }: { face: Face; size: number }) {
  if (face === 1) {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className="shrink-0">
        <path d="M24 9c-1-3 1-6 5-6" fill="none" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
        <path d="M24 8c-5 0-8 3.6-8 8 0 2.6 1 4.4 1 6.4 0 2.2-6 5.6-6 12.6C11 41.600 16.800 46 24 46s13-4.400 13-11c0-7-6-10.400-6-12.600 0-2 1-3.800 1-6.400 0-4.400-3-8-8-8z" fill="#16A34A" />
        <path d="M18.500 30c-1.600 2.200-2 4.600-1.400 7" fill="none" stroke="#FAFAFA" strokeOpacity="0.55" strokeWidth="2.400" strokeLinecap="round" />
        <path d="M20.500 13.500c-.8 1-1 2.200-.8 3.400" fill="none" stroke="#FAFAFA" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center leading-none" style={{ width: size, height: size, fontSize: size * 0.82 }}>
      {EMOJI[face]}
    </span>
  )
}

function Dot({ player, className = 'h-5 w-5 text-[10px]' }: { player: BcPlayer; className?: string }) {
  const color = PLAYER_COLORS[player.color] ?? PLAYER_COLORS[0]
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full font-bold ${className}`} style={{ backgroundColor: color.bg, color: color.dark ? '#08080E' : '#FAFAFA' }}>
      {initials(player.name)}
    </span>
  )
}

/** Rattle and reveal sounds, made on the spot — no audio files. */
function useSounds(muted: boolean) {
  const ctxRef = useRef<AudioContext | null>(null)
  const context = useCallback((): AudioContext | null => {
    try {
      if (!ctxRef.current) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctor) return null
        ctxRef.current = new Ctor()
      }
      if (ctxRef.current.state === 'suspended') void ctxRef.current.resume()
      return ctxRef.current
    } catch { return null }
  }, [])
  useEffect(() => () => { void ctxRef.current?.close().catch(() => undefined) }, [])

  const rattle = useCallback((seconds: number) => {
    if (muted) return
    const ctx = context()
    if (!ctx) return
    try {
      const length = Math.floor(ctx.sampleRate * seconds)
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      const tick = Math.floor(ctx.sampleRate * 0.085)
      for (let i = 0; i < length; i++) {
        const fade = Math.exp(-((i % tick) / tick) * 7)
        data[i] = (Math.random() * 2 - 1) * fade
      }
      const source = ctx.createBufferSource()
      source.buffer = buffer
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 1700
      filter.Q.value = 0.9
      const gain = ctx.createGain()
      gain.gain.value = 0.22
      source.connect(filter).connect(gain).connect(ctx.destination)
      source.start()
    } catch { /* sound is optional */ }
  }, [context, muted])

  const reveal = useCallback(() => {
    if (muted) return
    const ctx = context()
    if (!ctx) return
    try {
      [523.25, 783.99].forEach((freq, i) => {
        const at = ctx.currentTime + i * 0.11
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(0.18, at + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.45)
        osc.connect(gain).connect(ctx.destination)
        osc.start(at)
        osc.stop(at + 0.5)
      })
    } catch { /* sound is optional */ }
  }, [context, muted])

  return { rattle, reveal }
}

function People({ game, update }: { game: BauCua; update: (g: BauCua) => void }) {
  const [name, setName] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const full = game.players.length >= MAX_PLAYERS

  function add() {
    if (!name.trim() || full) return
    update(addPlayer(game, name))
    setName('')
  }

  return (
    <div className="space-y-3">
      <form onSubmit={(e) => { e.preventDefault(); add() }} className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder={full ? `Đủ ${MAX_PLAYERS} người rồi` : 'Tên người chơi'} aria-label="Tên người chơi mới" disabled={full} enterKeyHint="done" autoComplete="off" className={FIELD} />
        <button type="submit" disabled={!name.trim() || full} className={`${PRIMARY} shrink-0`}>Thêm</button>
      </form>

      {game.players.length > 0 && (
        <ul className="space-y-2">
          {game.players.map((p) => {
            const banker = p.id === game.bankerId
            return (
              <li key={p.id} className="rounded-xl border border-border bg-background p-2.5">
                <div className="flex items-center gap-2">
                  <Dot player={p} className="h-7 w-7 text-xs" />
                  <input defaultValue={p.name} key={p.name} maxLength={NAME_MAX} aria-label={`Tên của ${p.name}`} autoComplete="off"
                    onBlur={(e) => { if (e.target.value.trim() && e.target.value !== p.name) update(renamePlayer(game, p.id, e.target.value)); else e.target.value = p.name }}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
                    className={`${FIELD} min-w-0 flex-1 !min-h-[40px]`} />
                  <span className="shrink-0 font-mono text-sm text-fg">{p.balance} xu</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  <button type="button" aria-pressed={banker} onClick={() => update(setBanker(game, banker ? null : p.id))} className={`${QUIET} ${banker ? '!bg-accent/15 !text-accent-soft' : ''}`}>
                    {banker ? '✓ Đang làm cái' : 'Làm cái'}
                  </button>
                  <button type="button" onClick={() => update(topUp(game, p.id))} className={QUIET}>Cho mượn {LOAN} xu</button>
                  <button type="button" onClick={() => { if (removing === p.id) { update(removePlayer(game, p.id)); setRemoving(null) } else setRemoving(p.id) }} className={`${QUIET} ml-auto ${removing === p.id ? 'font-semibold !text-red-400 [[data-theme=light]_&]:!text-red-600' : ''}`}>
                    {removing === p.id ? 'Bấm lần nữa để xoá' : 'Xoá'}
                  </button>
                </div>
                {p.loan > 0 && <p className="mt-1 px-1 text-xs text-fg/60">Đã mượn <span className="font-mono">{p.loan}</span> xu</p>}
              </li>
            )
          })}
        </ul>
      )}

      <label className="flex items-center justify-between gap-3 text-sm text-fg/80">
        <span>Xu khởi đầu cho người mới</span>
        <input type="number" inputMode="numeric" min={MIN_START} max={MAX_START} step={10} defaultValue={game.startXu} key={game.startXu}
          onBlur={(e) => { const v = Number(e.target.value); if (e.target.value && Number.isFinite(v)) update(setStartXu(game, v)); else e.target.value = String(game.startXu) }}
          className={`${FIELD} !w-28 text-right font-mono`} />
      </label>
      <p className="text-xs text-fg/60">
        {game.bankerId ? 'Có nhà cái: người làm cái không đặt cược, trả xu cho người thắng và thu xu của người thua.' : 'Không có nhà cái: mọi người chơi với "làng" — thắng thì được cộng xu, thua thì bị trừ.'}
      </p>
    </div>
  )
}

function Rules() {
  return (
    <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-fg/80">
      <li>Chỉ chơi bằng <b className="text-fg">xu cho vui</b> — không dùng tiền thật. Mỗi người bắt đầu với số xu như nhau.</li>
      <li>Tới lượt ai thì người đó bấm vào hình muốn đặt. Mỗi lần bấm thêm một thẻ xu; đặt bao nhiêu hình cũng được, miễn còn xu.</li>
      <li>Bấm <b className="text-fg">Lắc</b>: ba viên xúc xắc mang sáu hình Nai, Bầu, Gà, Cá, Cua, Tôm.</li>
      <li>Hình mình đặt ra <b className="text-fg">1 viên</b> thì thắng 1 lần số đặt, <b className="text-fg">2 viên</b> thắng 2 lần, <b className="text-fg">3 viên</b> thắng 3 lần. Không ra viên nào thì mất số đã đặt.</li>
      <li><b className="text-fg">Có nhà cái</b>: người làm cái không đặt, trả cho người thắng và thu của người thua. <b className="text-fg">Không có nhà cái</b>: thắng thua tính với “làng”.</li>
      <li>Hết xu thì nhờ chủ nhà cho mượn {LOAN} xu để chơi tiếp.</li>
    </ol>
  )
}

export default function BauCuaPage() {
  const [game, setGame] = useState<BauCua | null>(null)
  const [shaking, setShaking] = useState(false)
  const [undo, setUndo] = useState(false)
  const [setup, setSetup] = useState(false)
  const [sheet, setSheet] = useState<'people' | 'rules' | 'reset' | null>(null)
  const [note, setNote] = useState('')
  const latest = useRef<BauCua | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const held = useRef<{ timer: ReturnType<typeof setTimeout> | null; fired: boolean }>({ timer: null, fired: false })

  useEffect(() => { const g = readGame(); latest.current = g; setGame(g); setSetup(g.players.length < MIN_PLAYERS) }, [])
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const update = useCallback((next: BauCua) => {
    latest.current = next
    setGame(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage full */ }
  }, [])

  const sounds = useSounds(game?.muted ?? true)

  // Optional: shake the phone to shake the bowl. Off until someone turns it on with a tap.
  const [canMotion, setCanMotion] = useState(false)
  const [motion, setMotion] = useState(false)
  const shakeRef = useRef<() => void>(() => undefined)
  useEffect(() => {
    setCanMotion(typeof window.DeviceMotionEvent !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  }, [])
  useEffect(() => {
    if (!motion) return
    let last: { x: number; y: number; z: number } | null = null
    let jolts = 0
    let joltAt = 0
    const onMove = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity
      if (!a || a.x === null || a.y === null || a.z === null) return
      const now = { x: a.x, y: a.y, z: a.z }
      const change = last ? Math.abs(now.x - last.x) + Math.abs(now.y - last.y) + Math.abs(now.z - last.z) : 0
      last = now
      if (change < 22) return
      const t = Date.now()
      jolts = t - joltAt < 700 ? jolts + 1 : 1
      joltAt = t
      if (jolts >= 3) { jolts = 0; shakeRef.current() }
    }
    window.addEventListener('devicemotion', onMove)
    return () => window.removeEventListener('devicemotion', onMove)
  }, [motion])

  async function toggleMotion() {
    if (motion) { setMotion(false); return }
    try {
      // iOS only hands out motion data after the person agrees, and only when asked from a tap.
      const sensor = window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }
      if (typeof sensor.requestPermission === 'function' && (await sensor.requestPermission()) === 'denied') { setNote('Máy chưa cho phép dùng cảm biến lắc — cứ bấm nút Lắc nhé.'); return }
      setMotion(true)
    } catch { setNote('Máy này không dùng được cảm biến lắc — cứ bấm nút Lắc nhé.') }
  }

  // Whoever's turn it is stays in view in the row of names, without moving the page itself.
  const strip = useRef<HTMLDivElement>(null)
  const turnId = game?.turn
  useEffect(() => {
    const box = strip.current
    const chip = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!box || !chip) return
    const [outer, inner] = [box.getBoundingClientRect(), chip.getBoundingClientRect()]
    if (inner.left < outer.left || inner.right > outer.right) box.scrollLeft += inner.left - outer.left - 12
  }, [turnId])

  if (!game) {
    return <ToolShell name="Bầu Cua" icon="🦀" description="Bầu cua tôm cá ngày Tết — chơi bằng xu cho vui"><div className="mx-auto h-64 max-w-xl rounded-2xl border border-border bg-surface" /></ToolShell>
  }

  const players = bettors(game)
  const current = players.find((p) => p.id === game.turn) ?? null
  const banker = game.players.find((p) => p.id === game.bankerId) ?? null
  const betting = game.phase === 'bet' && !shaking
  const ready = game.players.length >= MIN_PLAYERS && players.length > 0
  const left = current ? available(game, current.id) : 0
  const share = faceShare(game.counts)
  const rolls = game.counts.reduce((a, b) => a + b, 0) / 3
  const hot = rolls >= 5 ? FACES.reduce((a, b) => (game.counts[b] > game.counts[a] ? b : a), FACES[0]) : null

  function tap(face: Face, remove: boolean) {
    if (!game || !current || !betting) return
    setNote('')
    if (remove) { update(takeBack(game, current.id, face, game.chip)); return }
    const { game: next, refused } = placeBet(game, current.id, face, game.chip)
    if (refused === 'balance') {
      // Not enough for a whole chip: put down whatever is left, or say why nothing happened.
      const rest = available(game, current.id)
      if (rest > 0) update(placeBet(game, current.id, face, rest).game)
      else setNote(`${current.name} hết xu để đặt rồi.`)
      return
    }
    update(next)
  }

  function shake() {
    if (!game || shaking || game.phase !== 'bet' || !anyBet(game)) return
    const roll: Roll = rollDice(randomInt)
    const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const wait = calm ? 350 : SHAKE_MS
    setNote('')
    setUndo(false)
    setShaking(true)
    sounds.rattle(wait / 1000)
    timer.current = setTimeout(() => {
      setShaking(false)
      if (latest.current) update(applyRoll(latest.current, roll))
      sounds.reveal()
    }, wait)
  }

  shakeRef.current = shake

  function next(keep: boolean) {
    if (!game) return
    const { game: fresh, dropped } = newRound(game, keep)
    update(fresh)
    const names = game.players.filter((p) => dropped.includes(p.id)).map((p) => p.name)
    setNote(names.length > 0 ? `${names.join(', ')} không đủ xu để giữ cược cũ.` : '')
  }

  function nextTurn() {
    if (!game || !current) return
    const at = players.findIndex((p) => p.id === current.id)
    update({ ...game, turn: players[(at + 1) % players.length].id })
  }

  return (
    <ToolShell name="Bầu Cua" icon="🦀" description="Bầu cua tôm cá ngày Tết — chơi bằng xu cho vui">
      <style>{'@keyframes bc-shake{0%,100%{transform:translate(0,0) rotate(0)}20%{transform:translate(-7px,-5px) rotate(-7deg)}40%{transform:translate(6px,2px) rotate(6deg)}60%{transform:translate(-5px,-7px) rotate(-5deg)}80%{transform:translate(7px,-2px) rotate(7deg)}}@keyframes bc-glow{0%,100%{box-shadow:0 0 0 0 rgba(124,58,237,0)}50%{box-shadow:0 0 0 5px rgba(124,58,237,.35)}}'}</style>
      <div className="mx-auto max-w-xl space-y-3">
        <div className="-mt-1 flex items-center justify-between gap-2">
          <p className="min-w-0 text-xs text-fg/70">Chơi bằng <b className="text-fg">xu</b> cho vui — không dùng tiền thật.</p>
          <div className="flex shrink-0 gap-1">
            <button type="button" onClick={() => setSheet('rules')} className={QUIET}>Luật chơi</button>
            <button type="button" aria-pressed={!game.muted} aria-label={game.muted ? 'Bật âm thanh' : 'Tắt âm thanh'} onClick={() => update({ ...game, muted: !game.muted })} className={`${QUIET} w-10 !px-0 text-base`}>
              {game.muted ? '🔇' : '🔊'}
            </button>
          </div>
        </div>

        {setup || !ready ? (
          <Panel title="Người chơi" aside={<span className="font-mono text-xs text-fg/60">{game.players.length}/{MAX_PLAYERS}</span>}>
            <p className="mb-3 text-sm text-fg/70">Thêm từ {MIN_PLAYERS} đến {MAX_PLAYERS} người. Ai cũng bắt đầu với <span className="font-mono text-fg">{game.startXu}</span> xu.</p>
            <People game={game} update={update} />
            <button type="button" data-start disabled={!ready} onClick={() => setSetup(false)} className={`${PRIMARY} mt-4 w-full !min-h-[52px] !text-base`}>
              {ready ? 'Bắt đầu chơi' : game.players.length < MIN_PLAYERS ? `Cần ít nhất ${MIN_PLAYERS} người` : 'Cần ít nhất một người đặt cược'}
            </button>
          </Panel>
        ) : (
          <>
            <section className="rounded-2xl border border-border bg-surface p-3 sm:p-5">
              <div className="flex items-center justify-between gap-3 px-1 sm:px-0">
                <div className="min-w-0">
                  <p className="text-xs text-fg/60">{game.phase === 'result' ? 'Kết quả ván này' : 'Lượt của'}</p>
                  <h2 className="truncate font-display text-xl font-semibold text-fg" aria-live="polite">
                    {game.phase === 'result' ? 'Mở bát!' : current?.name}
                  </h2>
                </div>
                {game.phase === 'bet' && current && (
                  <div className="shrink-0 text-right">
                    <p className="text-xs text-fg/60">{betTotal(game, current.id) > 0 ? <>Đã đặt <span className="font-mono text-fg/80">{betTotal(game, current.id)}</span> · còn</> : 'Còn đặt được'}</p>
                    <p className="font-mono text-xl font-semibold text-fg">{left} <span className="text-sm font-normal text-fg/60">xu</span></p>
                  </div>
                )}
              </div>

              {/* One swipeable row on a phone: with eight players a wrapped list pushed the mat and "Lắc!" off the first screen. */}
              <div ref={strip} className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden" role="group" aria-label="Người chơi">
                {players.map((p) => {
                  const on = game.phase === 'bet' && p.id === current?.id
                  const delta = game.deltas[p.id] ?? 0
                  return (
                    <button key={p.id} type="button" aria-pressed={on} disabled={!betting} onClick={() => { setNote(''); update({ ...game, turn: p.id }) }}
                      className={`flex min-h-[40px] max-w-[75%] shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-2.5 text-sm transition-colors sm:max-w-full sm:shrink ${FOCUS} ${on ? 'border-accent bg-accent/15 text-fg' : 'border-border bg-background text-fg/80'}`}>
                      <Dot player={p} className="h-6 w-6 text-[11px]" />
                      <span className="min-w-0 truncate font-medium">{p.name}</span>
                      <span className="shrink-0 font-mono text-xs text-fg/70">{p.balance}</span>
                      {game.phase === 'result' && delta !== 0 && <span className={`shrink-0 font-mono text-xs font-semibold ${delta > 0 ? WIN : LOSE}`}>{signed(delta)}</span>}
                    </button>
                  )
                })}
              </div>
              {banker && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-border bg-background py-1 pl-3 pr-1 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <Dot player={banker} />
                    <span className="min-w-0 truncate text-fg/80">Nhà cái: <b className="text-fg">{banker.name}</b></span>
                    <span className="shrink-0 font-mono text-xs text-fg/70">{banker.balance}</span>
                    {game.phase === 'result' && (game.deltas[banker.id] ?? 0) !== 0 && <span className={`shrink-0 font-mono text-xs font-semibold ${game.deltas[banker.id] > 0 ? WIN : LOSE}`}>{signed(game.deltas[banker.id])}</span>}
                  </span>
                  <button type="button" disabled={!betting} onClick={() => update(rotateBanker(game))} className={`${QUIET} shrink-0`}>Đổi cái</button>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-surface p-3 sm:p-5">
              {/* Bowl or dice */}
              <div className="flex h-24 items-end justify-center" aria-live="polite">
                {game.phase === 'result' && game.roll ? (
                  <div className="flex items-center gap-3 pb-1" role="img" aria-label={`Ra ${game.roll.map((f) => FACE_NAMES[f]).join(', ')}`}>
                    {game.roll.map((f, i) => (
                      <span key={i} data-die={f} className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-2xl border border-border bg-background motion-safe:animate-pop-in" style={{ animationDelay: `${i * 90}ms`, animationFillMode: 'backwards' }}>
                        <Picture face={f} size={44} />
                        <span className="mt-0.5 text-[11px] font-medium text-fg/70">{FACE_NAMES[f]}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="relative h-24 w-44" role="img" aria-label={shaking ? 'Đang lắc' : 'Bát đang úp'}>
                    <div className="absolute inset-x-0 bottom-1 h-7 rounded-[50%] border border-border bg-background" />
                    <div className={`absolute inset-x-7 bottom-4 h-[72px] rounded-b-2xl rounded-t-[72px] border border-accent/60 bg-gradient-to-b from-accent/50 to-accent/20 ${shaking ? 'motion-safe:[animation:bc-shake_0.24s_linear_infinite]' : ''}`}>
                      <div className="absolute -top-2.5 left-1/2 h-4 w-8 -translate-x-1/2 rounded-full border border-accent/60 bg-accent/50" />
                    </div>
                  </div>
                )}
              </div>

              {/* The mat */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                {FACES.map((face) => {
                  const hits = game.phase === 'result' && game.roll ? matches(game.roll, face) : 0
                  const mine = current ? game.bets[current.id]?.[face] ?? 0 : 0
                  const total = tileTotal(game, face)
                  const stakes = players.filter((p) => (game.bets[p.id]?.[face] ?? 0) > 0)
                  return (
                    <button key={face} type="button" data-face={face} disabled={!betting}
                      aria-label={`${FACE_NAMES[face]}${total > 0 ? `, đang có ${total} xu` : ''}${hits > 0 ? `, ra ${hits} viên` : ''}`}
                      onClick={() => { if (held.current.fired) { held.current.fired = false; return } tap(face, undo) }}
                      onPointerDown={() => { held.current.fired = false; held.current.timer = setTimeout(() => { held.current.fired = true; tap(face, true) }, 500) }}
                      onPointerUp={() => { if (held.current.timer) clearTimeout(held.current.timer) }}
                      onPointerLeave={() => { if (held.current.timer) clearTimeout(held.current.timer) }}
                      onContextMenu={(e) => e.preventDefault()}
                      className={`relative flex min-h-[120px] touch-manipulation select-none flex-col items-center rounded-2xl border px-1.5 pb-1.5 pt-2 transition-colors ${FOCUS} ${
                        hits > 0 ? 'border-accent bg-accent/15 motion-safe:[animation:bc-glow_1.4s_ease-in-out_infinite]'
                          : game.phase === 'result' ? 'border-border bg-background opacity-60'
                          : mine > 0 ? 'border-accent/60 bg-accent/10' : 'border-border bg-background hover:border-accent/50'
                      } ${betting ? 'active:scale-[0.97]' : ''}`}>
                      {hits > 0 && <span className="absolute right-1.5 top-1.5 rounded-full bg-accent px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">×{hits}</span>}
                      <Picture face={face} size={48} />
                      <span className="mt-0.5 font-display text-sm font-semibold text-fg">{FACE_NAMES[face]}</span>
                      <span className="mt-1.5 flex min-h-[22px] flex-wrap items-center justify-center gap-1">
                        {stakes.map((p) => {
                          const color = PLAYER_COLORS[p.color] ?? PLAYER_COLORS[0]
                          return (
                            <span key={p.id} data-stake={p.id} className="rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold leading-4" style={{ backgroundColor: color.bg, color: color.dark ? '#08080E' : '#FAFAFA' }}>
                              {initials(p.name)} {game.bets[p.id][face]}
                            </span>
                          )
                        })}
                      </span>
                    </button>
                  )
                })}
              </div>

              {note && <p role="status" className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300 [[data-theme=light]_&]:text-amber-800">{note}</p>}

              {game.phase === 'bet' ? (
                <>
                  <div className="mt-3 flex items-center gap-1.5" role="group" aria-label="Mệnh giá thẻ xu">
                    {CHIPS.map((c) => (
                      <button key={c} type="button" aria-pressed={game.chip === c && !undo} disabled={shaking} onClick={() => { setUndo(false); update({ ...game, chip: c }) }}
                        className={`min-h-[44px] flex-1 rounded-xl border font-mono text-sm font-semibold transition-colors ${FOCUS} ${game.chip === c ? (undo ? 'border-accent/50 text-fg' : 'border-accent bg-accent text-white') : 'border-border bg-background text-fg/80'}`}>
                        {c}
                      </button>
                    ))}
                    <button type="button" aria-pressed={undo} disabled={shaking} onClick={() => setUndo(!undo)} aria-label="Rút bớt cược: bấm vào hình để lấy lại thẻ xu"
                      className={`min-h-[44px] shrink-0 rounded-xl border px-3 text-sm font-semibold transition-colors ${FOCUS} ${undo ? 'border-accent bg-accent text-white' : 'border-border bg-background text-fg/80'}`}>
                      − Rút
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-fg/60">
                    {undo ? `Đang rút: bấm vào hình để lấy lại ${game.chip} xu.` : `Bấm hình để đặt ${game.chip} xu, giữ lâu để rút lại.`}
                  </p>
                  <div className="mt-3 flex gap-2">
                    {players.length > 1 && <button type="button" disabled={shaking} onClick={nextTurn} className={`${SECONDARY} shrink-0`}>Người kế →</button>}
                    <button type="button" data-roll disabled={shaking || !anyBet(game)} onClick={shake} className={`${PRIMARY} !min-h-[56px] flex-1 !text-lg`}>
                      {shaking ? 'Đang lắc…' : anyBet(game) ? 'Lắc!' : 'Đặt cược rồi lắc'}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-background px-3" aria-label="Thắng thua ván này">
                    {game.players.map((p) => {
                      const delta = game.deltas[p.id] ?? 0
                      const sat = p.id !== game.bankerId && !game.bets[p.id]
                      return (
                        <li key={p.id} data-line={p.name} className="flex min-h-[44px] items-center gap-2 py-1 text-sm">
                          <Dot player={p} />
                          <span className="min-w-0 flex-1 truncate text-fg">{p.name}{p.id === game.bankerId && <span className="text-fg/60"> · cái</span>}</span>
                          {sat ? <span className="shrink-0 text-xs text-fg/60">không đặt</span> : <span className={`shrink-0 font-mono font-semibold ${delta > 0 ? WIN : delta < 0 ? LOSE : 'text-fg/60'}`}>{signed(delta)}</span>}
                          <span className="w-16 shrink-0 text-right font-mono text-xs text-fg/70">{p.balance} xu</span>
                          {p.id !== game.bankerId && p.balance < CHIPS[0] && (
                            <button type="button" onClick={() => update(topUp(game, p.id))} className={`${QUIET} shrink-0 !px-2 text-accent-soft`}>Mượn {LOAN}</button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => next(true)} className={`${SECONDARY} !min-h-[52px]`}>Giữ nguyên cược</button>
                    <button type="button" data-new onClick={() => next(false)} className={`${PRIMARY} !min-h-[52px]`}>Ván mới</button>
                  </div>
                </>
              )}
            </section>

            <Panel title="Lịch sử" aside={<span className="font-mono text-xs text-fg/60">{rolls} ván</span>}>
              {rolls === 0 ? (
                <p className="text-sm text-fg/60">Chưa lắc ván nào.</p>
              ) : (
                <>
                  <div className="grid grid-cols-6 gap-1.5">
                    {FACES.map((f) => (
                      <div key={f} data-count={f} className={`flex flex-col items-center rounded-xl border px-1 py-2 ${hot === f ? 'border-accent/60 bg-accent/10' : 'border-border bg-background'}`}>
                        <Picture face={f} size={26} />
                        <span className="mt-1 font-mono text-sm font-semibold text-fg">{game.counts[f]}</span>
                        <span className="font-mono text-[10px] text-fg/60">{Math.round(share[f] * 100)}%</span>
                      </div>
                    ))}
                  </div>
                  {hot !== null && <p className="mt-2 text-xs text-fg/70">Con <b className="text-fg">{FACE_NAMES[hot]}</b> ra nhiều nhất — <span className="font-mono">{game.counts[hot]}</span> lần.</p>}
                  <ol className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4" aria-label="Các ván gần đây">
                    {game.history.map((roll, i) => (
                      <li key={rolls - i} className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1.5">
                        <span className="w-7 shrink-0 font-mono text-[11px] text-fg/50">#{rolls - i}</span>
                        <span className="flex flex-1 justify-around" role="img" aria-label={roll.map((f) => FACE_NAMES[f]).join(', ')}>
                          {roll.map((f, j) => <Picture key={j} face={f} size={22} />)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </Panel>

            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" disabled={shaking} onClick={() => setSheet('people')} className={SECONDARY}>Người chơi & nhà cái</button>
              <button type="button" disabled={shaking} onClick={() => setSheet('reset')} className={SECONDARY}>Chơi lại từ đầu</button>
              {canMotion && <button type="button" data-motion aria-pressed={motion} onClick={() => void toggleMotion()} className={`${SECONDARY} ${motion ? '!border-accent !text-fg' : ''}`}>Lắc máy để lắc bát: {motion ? 'bật' : 'tắt'}</button>}
            </div>
          </>
        )}
      </div>

      {sheet === 'people' && (
        <Sheet title="Người chơi & nhà cái" onClose={() => setSheet(null)}>
          <People game={game} update={update} />
          <button type="button" onClick={() => setSheet(null)} className={`${PRIMARY} mt-4 w-full`}>Xong</button>
        </Sheet>
      )}
      {sheet === 'rules' && (
        <Sheet title="Luật chơi" onClose={() => setSheet(null)}>
          <Rules />
          <button type="button" onClick={() => setSheet(null)} className={`${PRIMARY} mt-4 w-full`}>Đã hiểu</button>
        </Sheet>
      )}
      {sheet === 'reset' && (
        <Sheet title="Chơi lại từ đầu?" onClose={() => setSheet(null)}>
          <p className="text-sm leading-relaxed text-fg/80">Mọi người trở về <span className="font-mono text-fg">{game.startXu}</span> xu, xoá cược đang đặt, xu đã mượn và lịch sử các ván. Danh sách người chơi được giữ lại.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setSheet(null)} className={SECONDARY}>Thôi</button>
            <button type="button" data-reset onClick={() => { update(resetGame(game)); setNote(''); setSheet(null) }} className={PRIMARY}>Chơi lại</button>
          </div>
        </Sheet>
      )}
    </ToolShell>
  )
}
