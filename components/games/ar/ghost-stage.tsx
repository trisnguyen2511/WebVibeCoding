'use client'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { PRIMARY, SECONDARY } from '@/components/tool-ui'
import { mark } from '@/lib/games/ar/daily'
import { HEARTS, KINDS, off, type Event, type GhostKind } from '@/lib/games/ar/ghost'
import { GEAR, GEARS, type Bag, type Gear } from '@/lib/games/ar/ghost-gear'
import { loadBook, loadDark, loadRecord, noteDown, saveDark, saveRecord, saveStars } from '@/lib/games/ar/ghost-nights'
import { ENDLESS, nameOf, type Haunt } from '@/lib/games/ar/ghost-room'
import { haunt as noise, Hum } from '@/lib/games/ar/ghost-sound'
import { PERSON_COLORS } from '@/lib/games/ar/site'
import { play, setSound, soundOn } from '@/lib/games/ar/war-sound'
import { CameraScreen, cx, MenuSheet, Pill, PlaceButton, returnNote, SessionPanel, useCamera } from './camera'
import { createGhostScene, type GhostView } from './ghost-scene'
import { useSite } from './use-site'

/** Arrows at the edge of the screen; more would only confuse. */
const ARROWS = 6
const RING = 2 * Math.PI * 34
const SMALL = 2 * Math.PI * 26

export function GhostStage({ haunt, onExit }: { haunt: Haunt; onExit: () => void }) {
  useSite(haunt)
  const [menu, setMenu] = useState(false)
  const [note, setNote] = useState<ReactNode>(null)
  const [gain, setGain] = useState<{ text: string; key: number } | null>(null)
  const [sound, setLoud] = useState(soundOn)
  const [dark, setDark] = useState(loadDark)
  const [record, setRecord] = useState(false)
  /** The thing one points at, of those to choose from. */
  const [eyed, setEyed] = useState<Gear | null>(null)
  const holding = useRef(new Set<number | string>())
  const arrows = useRef<(HTMLDivElement | null)[]>([])
  const heat = useRef<SVGCircleElement>(null)
  const grip = useRef<SVGCircleElement>(null)
  const splash = useRef<HTMLDivElement>(null)
  const hum = useRef(new Hum())
  const met = useRef<Set<string> | null>(null)
  const caught = useRef<GhostKind[]>([])
  const giggle = useRef(3)
  const last = useRef(0)

  const happened = (view: GhostView, e: Event) => {
    view.happened(e)
    const mine = e.who === haunt.me
    const { pan, near } = view.heard(e.x, e.y, e.z)
    if (e.what === 'in') {
      noise('boo', pan, near)
      met.current ??= new Set(Object.keys(loadBook()))
      if (e.kind && !met.current.has(e.kind)) {
        met.current.add(e.kind)
        setNote(<><b>{KINDS[e.kind].name}.</b> {KINDS[e.kind].text}</>)
      }
    } else if (e.what === 'throw') noise('throw', pan, near)
    else if (e.what === 'pop') noise('pop', pan, near)
    else if (e.what === 'hide') { noise('poof', pan, near); setNote('Ma nhát trốn mất rồi, tìm lại nào') }
    else if (e.what === 'away') { noise('poof', pan, near); setNote('Ma vàng bỏ đi mất') }
    else if (e.what === 'caught') {
      noise(e.kind === 'chua' ? 'big' : 'caught', pan, near)
      if (e.kind) caught.current.push(e.kind)
      if (!mine) return
      navigator.vibrate?.(e.kind === 'chua' ? [60, 40, 120] : 35)
      const times = e.kind ? e.n / KINDS[e.kind].points : 1
      setGain((g) => ({ text: `+${e.n}${times > 1 ? `  ×${times}` : ''}`, key: (g?.key ?? 0) + 1 }))
    } else if (e.what === 'hurt' && mine) {
      noise('splat')
      navigator.vibrate?.([90, 50, 90])
      splash.current?.animate([{ opacity: 1 }, { opacity: 0.9, offset: 0.4 }, { opacity: 0 }], 1400)
    } else if (e.what === 'gifts') noise('gifts')
    else if (e.what === 'got') {
      noise('got')
      navigator.vibrate?.([30, 30, 60])
      const gear = GEAR[GEARS[e.n]]
      if (gear) setNote(<>{gear.icon} <b>{gear.name}.</b> {gear.text}</>)
    } else if (e.what === 'coat' && mine) {
      noise('pop')
      navigator.vibrate?.(30)
      setNote('Áo mưa đỡ giúp rồi, sang đợt sau lại dùng được')
    } else if (e.what === 'jam' && mine) { noise('jam'); navigator.vibrate?.([20, 30, 20]) }
    else if (e.what === 'wave') play('horn')
    else if (e.what === 'win') play('win')
    else if (e.what === 'lose') play('lose')
  }

  const camera = useCamera<GhostView>({
    name: 'Săn Ma Quanh Phòng',
    where: 'sàn',
    dim: dark ? 0.45 : 0,
    torch: dark,
    create: createGhostScene,
    onFrame: (view, f) => {
      const now = performance.now()
      const dt = Math.min(0.1, (now - last.current) / 1000)
      last.current = now
      haunt.see(f.eye ? 'build' : 'scan')
      for (const e of haunt.hear()) happened(view, e)
      view.show(haunt)
      view.render(f)
      const at = view.look()
      if (at) haunt.aim(at.p, at.d, holding.current.size > 0)
      const { hunter: me, picture, stage } = haunt
      const on = !!me?.on && stage === 'play'
      const near = at ? picture.presents.reduce<{ gear: Gear; far: number } | null>((best, o) => { const far = off(at, o.x, o.y, o.z); return far < (best?.far ?? 0.3) ? { gear: o.gear, far } : best }, null) : null
      setEyed(near?.gear ?? null)
      hum.current.set(on, me?.holding ? 1 : 0)
      // One of them laughs now and then: one hears where to turn.
      giggle.current -= dt
      if (giggle.current < 0 && stage === 'play') {
        giggle.current = 2.5 + Math.random() * 2.5
        const g = picture.ghosts.filter((o) => o.doing !== 'held')
        const who = g[Math.floor(Math.random() * g.length)]
        if (who) { const { pan, near } = view.heard(who.x, who.y, who.z); noise('giggle', pan, near) }
      }
      // Written straight to the page: this changes with every picture.
      const caughtNow = picture.ghosts.find((g) => g.by === haunt.me)
      if (heat.current && me) {
        heat.current.style.strokeDashoffset = String(RING * (1 - me.heat))
        heat.current.style.stroke = me.jam ? '#FF5A5A' : me.heat > 0.7 ? '#FFB84D' : '#FFFFFF'
      }
      if (grip.current) grip.current.style.strokeDashoffset = String(SMALL * (caughtNow ? 1 - caughtNow.hp : picture.presents.reduce((n, o) => Math.max(n, 1 - o.hp), 0)) - SMALL)
      const list = stage === 'play' ? view.pointers() : []
      const [w, h] = [window.innerWidth / 2 - 34, window.innerHeight / 2 - 96]
      arrows.current.forEach((a, i) => {
        if (!a) return
        const p = list[i]
        a.style.display = p ? '' : 'none'
        if (!p) return
        const k = Math.min(w / Math.abs(Math.cos(p.angle) || 1e-6), h / Math.abs(Math.sin(p.angle) || 1e-6))
        a.style.transform = `translate(${Math.cos(p.angle) * k}px, ${Math.sin(p.angle) * k}px) rotate(${p.angle}rad)`
        a.style.color = p.danger ? '#FF5A5A' : p.gold ? '#FFD23F' : '#FFFFFF'
      })
    },
    onReturn: (r) => { if (r.metres > 0.05) setNote(returnNote(r)) },
    onEnd: () => { holding.current.clear(); hum.current.stop(); haunt.see('away') },
  })
  const { ready, session, startedAt, covered } = camera
  const { stage, picture, hunter, waves, people, seats, waiting, line } = haunt
  const gone = line === 'over' || line === 'full'
  const endless = haunt.night === ENDLESS
  const still = menu || covered

  useEffect(() => { haunt.pause(still); if (still) holding.current.clear() }, [haunt, still])
  useEffect(() => { const h = hum.current; return () => h.stop() }, [])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), 4200)
    return () => clearTimeout(timer)
  }, [note])
  useEffect(() => {
    if (!gain) return
    const timer = setTimeout(() => setGain(null), 900)
    return () => clearTimeout(timer)
  }, [gain])
  // Kept the moment it is over, and when one walks out.
  const keep = useCallback(() => {
    const list = caught.current.splice(0)
    noteDown(list)
    mark('bat-ma', list.length)
  }, [])
  useEffect(() => keep, [keep])
  const score = picture.hunters.reduce((n, h) => n + h.score, 0)
  const before = useRef(stage)
  /** What an endless night has come to, for when one walks out of it or starts again. */
  const sofar = useRef(0)
  useEffect(() => () => { if (sofar.current) saveRecord(sofar.current) }, [])
  useEffect(() => {
    if (before.current === 'play' && stage !== 'over' && stage !== 'play' && sofar.current) saveRecord(sofar.current)
    if (stage === 'over' && before.current !== 'over') {
      // The button is gone from under the finger, and with it the word that it was lifted.
      holding.current.clear()
      keep()
      if (endless) setRecord(saveRecord(score))
      else if (picture.stars) { saveStars(haunt.night, picture.stars); mark('qua-dem') }
    }
    before.current = stage
    sofar.current = endless ? score : 0
  }, [stage, keep, endless, score, picture, haunt])
  useEffect(() => {
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest?.('button, input')) return
      e.preventDefault()
      if (down) holding.current.add('key')
      else holding.current.delete('key')
    }
    const [down, up] = [key(true), key(false)]
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])

  const out = haunt.me < 0 || hunter?.hearts === 0
  const live = ready && !gone && !still
  return (
    <CameraScreen
      camera={camera}
      onExit={onExit}
      onMenu={() => setMenu(true)}
      friends={!!haunt.code}
      status={ready && hunter && stage !== 'over' ? (
        <div className="mx-auto flex w-fit items-center gap-3 rounded-2xl bg-black/65 px-4 py-1.5 text-center" role="group" aria-label={`Còn ${hunter.hearts} tim, ${score} điểm, đợt ${picture.wave}`}>
          <span aria-hidden className="text-lg tracking-tight">{Array.from({ length: HEARTS }, (_, i) => <span key={i} className={i < hunter.hearts ? '' : 'opacity-30 grayscale'}>❤️</span>)}</span>
          <Fact name="Điểm" value={score} />
          <Fact name="Đợt" value={waves ? `${Math.max(1, picture.wave)}/${waves}` : Math.max(1, picture.wave)} />
          <Fact name="Còn" value={`${picture.left}👻`} />
        </div>
      ) : null}
    >
      {/* Under everything one can press. */}
      {live && stage !== 'over' && (
        <div
          data-testid="suck"
          className="absolute inset-0"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); holding.current.add(e.pointerId) }}
          onPointerUp={(e) => holding.current.delete(e.pointerId)}
          onPointerCancel={(e) => holding.current.delete(e.pointerId)}
          onLostPointerCapture={(e) => holding.current.delete(e.pointerId)}
        />
      )}
      <div ref={splash} aria-hidden className="pointer-events-none absolute inset-0 opacity-0" style={{ background: 'radial-gradient(circle at 50% 50%, transparent 32vmin, rgba(110,200,60,0.55) 70vmin, rgba(80,160,40,0.92) 100vmin)' }} />
      {live && stage !== 'over' && (
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
          {Array.from({ length: ARROWS }, (_, i) => (
            <div key={i} ref={(el) => { arrows.current[i] = el }} className="absolute -ml-4 -mt-4 h-8 w-8" style={{ display: 'none' }}>
              <svg viewBox="0 0 32 32" className="h-8 w-8 drop-shadow"><path d="M9 4 L25 16 L9 28 L14 16 Z" fill="currentColor" stroke="rgba(0,0,0,0.6)" strokeWidth="2" strokeLinejoin="round" /></svg>
            </div>
          ))}
          {!out && (
            <svg viewBox="-40 -40 80 80" className="absolute -left-10 -top-10 h-20 w-20">
              <circle r="34" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="6" />
              <circle ref={heat} r="34" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING} transform="rotate(-90)" />
              <circle ref={grip} r="26" fill="none" stroke="#A78BFA" strokeWidth="5" strokeDasharray={SMALL} strokeDashoffset={-SMALL} transform="rotate(-90)" />
              <circle r="2.5" fill="#FFFFFF" />
            </svg>
          )}
          {gain && <p key={gain.key} className="absolute bottom-12 left-0 -translate-x-1/2 whitespace-pre font-mono text-2xl font-bold motion-safe:animate-bounce" style={{ textShadow: '0 1px 8px rgba(0,0,0,0.9)' }}>{gain.text}</p>}
        </div>
      )}

      {ready && !gone && (
        <div className="pointer-events-none absolute inset-x-0 top-[max(6rem,13%)] z-[1] flex flex-col items-center gap-2 px-5 text-center [@media(max-height:500px)]:top-[4.5rem]" role="status">
          {line === 'lost' ? <Pill alert>Mất kết nối với phòng, đang nối lại…</Pill>
            : waiting.length > 0 ? <Pill>Đang chờ {waiting.join(', ')} nhìn tờ giấy</Pill>
            : stage === 'play' && haunt.me < 0 ? <Pill>Đêm này đã bắt đầu, bạn vào từ đêm sau</Pill>
            : stage === 'play' && out ? <Pill>Bạn hết tim rồi, cổ vũ bạn bè nhé</Pill>
            : hunter?.jam ? <Pill alert>Máy nóng quá, thả tay cho nguội</Pill>
            : picture.presents.length > 0 && !out ? <Pill>{eyed ? <>{GEAR[eyed].icon} <b>{GEAR[eyed].name}.</b> {GEAR[eyed].text}</> : 'Chọn một món: ngắm vào nó rồi giữ tay để hút'}</Pill>
            : note ? <Pill>{note}</Pill>
            : stage === 'count' && <Pill><b>{nameOf(haunt.night)}</b></Pill>}
        </div>
      )}
      {live && stage === 'count' && <p className="pointer-events-none absolute inset-x-0 top-[28%] text-center font-display text-7xl font-bold" style={{ textShadow: '0 2px 16px rgba(0,0,0,0.9)' }}>{Math.ceil(haunt.count)}</p>}
      {live && stage === 'play' && <div className="pointer-events-none absolute inset-x-0 bottom-16"><Kept bag={picture.bag} /></div>}
      {live && stage !== 'over' && !out && <p className="pointer-events-none absolute inset-x-0 bottom-0 px-6 pb-8 text-center text-sm font-medium" style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}>{picture.presents.length ? 'Món nào hút vào thì cả nhóm cùng được dùng' : picture.wave > 1 ? 'Giữ ngón tay để hút, theo mũi tên để tìm ma' : 'Đưa ma vào giữa vòng tròn rồi giữ ngón tay bất kỳ đâu để hút'}</p>}

      {gone && (
        <Card>
          <p className="font-display text-xl font-bold">{line === 'over' ? 'Chủ phòng đã đóng phòng' : 'Phòng đã đủ bốn người'}</p>
          <button type="button" onClick={onExit} className={`${PRIMARY} mt-4 w-full`}>Thoát</button>
        </Card>
      )}
      {ready && !gone && !still && stage === 'over' && (
        <Card>
          <p className="font-display text-2xl font-bold">{picture.over === 'win' ? 'Bắt sạch ma rồi!' : endless ? `Cầm cự tới đợt ${picture.wave}` : 'Ma thắng đêm nay'}</p>
          {!endless && picture.over === 'win' && <p className="mt-1 text-2xl" aria-label={`${picture.stars} trên 3 sao`}>{[1, 2, 3].map((n) => <span key={n} aria-hidden className={picture.stars >= n ? '' : 'opacity-30 grayscale'}>⭐</span>)}</p>}
          <p className="mt-1 text-sm text-white/80">
            <span className="font-mono font-bold text-white">{score}</span> điểm, bắt <span className="font-mono font-bold text-white">{picture.hunters.reduce((n, h) => n + h.caught, 0)}</span> con
            {endless ? (record ? '. Kỷ lục mới!' : `. Kỷ lục ${loadRecord()}`) : picture.over === 'win' && picture.stars < 3 ? '. Còn đủ ba tim thì được 3 sao' : ''}
          </p>
          <div className="mt-3"><Kept bag={picture.bag} /></div>
          {picture.hunters.length > 1 && (
            <ul className="mx-auto mt-3 max-w-xs space-y-1 text-left text-sm">
              {picture.hunters.map((h, i) => {
                const who = people.find((p) => p.id === seats[i])
                return <li key={i} className="flex justify-between gap-3"><span className="truncate font-semibold" style={{ color: PERSON_COLORS[who?.color ?? 0] }}>{who?.name ?? 'Đã rời phòng'}</span><span className="shrink-0 font-mono">{h.score} điểm, {h.caught} con</span></li>
              })}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={onExit} className={SECONDARY}>Thoát</button>
            <button type="button" onClick={() => haunt.again()} className={picture.over === 'win' ? SECONDARY : PRIMARY}>Chơi lại</button>
            {picture.over === 'win' && <button type="button" onClick={() => haunt.next()} className={PRIMARY}>Đêm tiếp</button>}
          </div>
        </Card>
      )}

      {menu && (
        <MenuSheet onClose={() => setMenu(false)}>
          <div className="flex flex-wrap gap-2">
            {haunt.boss && stage !== 'over' && <button type="button" className={SECONDARY} onClick={() => { haunt.again(); setMenu(false) }}>Chơi lại đêm này</button>}
            <button type="button" className={SECONDARY} aria-pressed={dark} onClick={() => { saveDark(!dark); setDark(!dark) }}>Phòng tối: {dark ? 'bật' : 'tắt'}</button>
            <button type="button" className={SECONDARY} aria-pressed={sound} onClick={() => { setSound(!sound); setLoud(!sound) }}>Âm thanh: {sound ? 'bật' : 'tắt'}</button>
            <PlaceButton camera={camera} onDone={() => setMenu(false)} />
          </div>
          {session && <SessionPanel session={session} startedAt={startedAt} game="Săn Ma Quanh Phòng" played={`${nameOf(haunt.night)}, đợt ${picture.wave}`} />}
        </MenuSheet>
      )}
    </CameraScreen>
  )
}

const Fact = ({ name, value }: { name: string; value: string | number }) => (
  <span className="leading-tight"><span className="block text-[11px] text-white/75">{name}</span><span className={cx('font-mono text-base font-bold')}>{value}</span></span>
)
/** What has been kept so far. */
function Kept({ bag }: { bag: Bag }) {
  const have = GEARS.filter((g) => bag[g])
  if (!have.length) return null
  return (
    <ul className="flex flex-wrap justify-center gap-1.5 px-4" aria-label="Đồ đã nhặt">
      {have.map((g) => <li key={g} className="rounded-full bg-black/60 px-2.5 py-1 text-sm" aria-label={`${GEAR[g].name}, ${bag[g]} cái`}><span aria-hidden>{GEAR[g].icon}{(bag[g] ?? 0) > 1 && <span className="ml-1 font-mono text-xs font-bold">×{bag[g]}</span>}</span></li>)}
    </ul>
  )
}
const Card = ({ children }: { children: ReactNode }) => (
  <div className="absolute inset-x-0 bottom-0 z-[2] p-4" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
    <div className="mx-auto max-w-md rounded-2xl bg-black/80 p-5 text-center" data-testid="card" role="alert">{children}</div>
  </div>
)
