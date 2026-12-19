'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BotBrain, DIFFICULTIES, Difficulty } from '@/lib/games/doodle-duel/bot'
import {
  GameEvent,
  GameState,
  castCard,
  createGame,
  getFighter,
  hasStatus,
  isSlotReady,
  recordFizzle,
  step,
} from '@/lib/games/doodle-duel/engine'
import { CameraAngles, aimMultiplier, angleDiff, cameraAngles, projectDirection } from '@/lib/games/doodle-duel/ar-view'
import { GlyphId } from '@/lib/games/doodle-duel/glyphs'
import { HAZARDS, HazardId } from '@/lib/games/doodle-duel/hazards'
import type { HandTracker } from '@/lib/games/doodle-duel/hand-tracker'
import { MIN_DRAWING_SIZE, StrokePoint, drawingSize, recognize } from '@/lib/games/doodle-duel/recognizer'
import { setMuted, sfx, vibrate } from '@/lib/games/doodle-duel/sfx'
import { StrokeCollector } from '@/lib/games/doodle-duel/stroke'
import { CATEGORY_LABEL, WeaponCategory, getWeapon } from '@/lib/games/doodle-duel/weapons'
import { GlyphPreview } from './glyph-preview'
import {
  ACCENT_SOFT,
  FxState,
  Point,
  burst,
  createFx,
  floatText,
  playerImpactPos,
  renderFrame,
} from './renderer'

export type BattleMode = Difficulty | 'practice'

export interface BattleSettings {
  mode: BattleMode
  hazards: boolean
  useHand: boolean
  useGyro: boolean
  sound: boolean
}

interface BattleProps {
  settings: BattleSettings
  stream: MediaStream | null
  mirrored: boolean
  onExit: () => void
  onRematch: () => void
}

const ME = 'me'
const OPP = 'opp'
/** Wind pushes your drawing sideways at this many px per second. */
const WIND_DRIFT_PX_PER_S = 110

const CATEGORY_ICON: Record<WeaponCategory, string> = { attack: '⚔️', defense: '🛡️', support: '💚', chaos: '🎲' }

const SCAM_ADS = [
  { title: '🎉 CHÚC MỪNG!!!', body: 'Bạn là người thứ 1.000.000 truy cập! Nhận ngay iPhone 99 Pro Max' },
  { title: '💸 VAY TIỀN 5 PHÚT', body: 'Không cần thế chấp, chỉ cần CCCD + mật khẩu ngân hàng 🙂' },
  { title: '😱 BÁC SĨ SỐC', body: 'Mẹo giảm 10kg trong 1 đêm chỉ với vỏ chuối!' },
  { title: '🎁 TRÚNG THƯỞNG 1 TỶ', body: 'Bấm vào đây để nhận, chỉ còn 00:00:03 giây!' },
]

const STATUS_LABEL: Record<string, string> = {
  stun: '💫 Choáng!',
  stink: '🤢 Bốc mùi!',
  web: '🕸️ Dính tơ!',
  haste: '⚡ Tăng tốc!',
}

interface HudFighter {
  name: string
  avatar: string
  hp: number
  maxHp: number
  hand: { weaponId: string; ready: boolean }[]
  stun: boolean
  stink: boolean
  web: boolean
  haste: boolean
}

interface Hud {
  phase: GameState['phase']
  countdown: number
  me: HudFighter
  opp: HudFighter
  hazard: HazardId | null
  hazardLeft: number
}

function snapshotFighter(state: GameState, id: string): HudFighter {
  const f = getFighter(state, id)
  if (!f) throw new Error(`missing fighter ${id}`)
  return {
    name: f.name,
    avatar: f.avatar,
    hp: f.hp,
    maxHp: f.maxHp,
    hand: f.hand.map((s) => ({ weaponId: s.weaponId, ready: isSlotReady(state, s) })),
    stun: hasStatus(state, f, 'stun'),
    stink: hasStatus(state, f, 'stink'),
    web: hasStatus(state, f, 'web'),
    haste: hasStatus(state, f, 'haste'),
  }
}

function snapshot(state: GameState): Hud {
  return {
    phase: state.phase,
    countdown: Math.max(0, Math.ceil((state.countdownEndsAt - state.time) / 1000)),
    me: snapshotFighter(state, ME),
    opp: snapshotFighter(state, OPP),
    hazard: state.hazard?.id ?? null,
    hazardLeft: state.hazard ? Math.max(0, state.hazard.endsAt - state.time) : 0,
  }
}

interface Toast {
  id: number
  text: string
  tone: 'good' | 'bad' | 'info'
}

type HandStatus = 'off' | 'loading' | 'ready' | 'error'

interface DeviceOrientationEventiOS {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export function Battle({ settings, stream, mirrored, onExit, onRematch }: BattleProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const stateRef = useRef<GameState | null>(null)
  const botRef = useRef<BotBrain | null>(null)
  const fxRef = useRef<FxState>(createFx())
  const collectorRef = useRef(new StrokeCollector())
  const strokeStartRef = useRef(0)
  const cursorRef = useRef<(Point & { down: boolean }) | null>(null)
  const trackerRef = useRef<HandTracker | null>(null)
  const poseStreakRef = useRef<{ down: boolean; count: number }>({ down: false, count: 0 })
  const smoothTipRef = useRef<Point | null>(null)
  const camRef = useRef<CameraAngles | null>(null)
  const anchorRef = useRef<CameraAngles | null>(null)
  const sizeRef = useRef({ w: 390, h: 800 })
  const reducedMotionRef = useRef(false)
  const lastHudRef = useRef(0)
  const toastIdRef = useRef(0)
  const handSeenRef = useRef(false)

  const [hud, setHud] = useState<Hud | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [flashSlot, setFlashSlot] = useState<{ slot: number; ok: boolean; key: number } | null>(null)
  const [banner, setBanner] = useState<{ emoji: string; text: string; key: number } | null>(null)
  const [handStatus, setHandStatus] = useState<HandStatus>(settings.useHand && stream ? 'loading' : 'off')
  const [handSeen, setHandSeen] = useState(false)
  const [gyroActive, setGyroActive] = useState(false)
  const [ad, setAd] = useState<{ title: string; body: string; corner: number } | null>(null)
  const [momCall, setMomCall] = useState<'ringing' | 'answered' | null>(null)
  const [cardsShake, setCardsShake] = useState(0)
  const [result, setResult] = useState<'win' | 'lose' | null>(null)

  const pushToast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = ++toastIdRef.current
    setToasts((t) => [...t.slice(-2), { id, text, tone }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 1800)
  }, [])

  // ── create the match ───────────────────────────────────────
  useEffect(() => {
    setMuted(!settings.sound)
    const practice = settings.mode === 'practice'
    const spec = practice ? null : DIFFICULTIES[settings.mode as Difficulty]
    stateRef.current = createGame({ seed: (Date.now() & 0x7fffffff) | 0, hazardsEnabled: settings.hazards }, [
      { id: ME, name: 'Bạn', avatar: '🫵', team: 0, isBot: false },
      practice
        ? { id: OPP, name: 'Bù Nhìn Tập Đánh', avatar: '🎃', team: 1, isBot: true, maxHp: 300 }
        : { id: OPP, name: spec?.botName ?? 'Bot', avatar: spec?.avatar ?? '🤖', team: 1, isBot: true, maxHp: spec?.maxHp },
    ])
    botRef.current = practice ? null : new BotBrain(OPP, settings.mode as Difficulty)
    fxRef.current = createFx()
    setHud(snapshot(stateRef.current))
    reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [settings])

  // ── camera video ───────────────────────────────────────────
  useEffect(() => {
    const v = videoRef.current
    if (!v || !stream) return
    v.srcObject = stream
    void v.play().catch(() => {})
  }, [stream])

  // ── hand tracker (lazy) ────────────────────────────────────
  useEffect(() => {
    if (!settings.useHand || !stream) return
    let cancelled = false
    import('@/lib/games/doodle-duel/hand-tracker')
      .then(({ HandTracker }) => HandTracker.create())
      .then((t) => {
        if (cancelled) t.close()
        else {
          trackerRef.current = t
          setHandStatus('ready')
        }
      })
      .catch(() => {
        if (!cancelled) setHandStatus('error')
      })
    return () => {
      cancelled = true
      trackerRef.current?.close()
      trackerRef.current = null
    }
  }, [settings.useHand, stream])

  // ── gyroscope (pseudo-AR) ──────────────────────────────────
  useEffect(() => {
    if (!settings.useGyro) return
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return
      camRef.current = cameraAngles(e.alpha, e.beta, e.gamma)
      if (!anchorRef.current) {
        anchorRef.current = { ...camRef.current }
        setGyroActive(true)
      }
    }
    window.addEventListener('deviceorientation', onOrient)
    return () => window.removeEventListener('deviceorientation', onOrient)
  }, [settings.useGyro])

  // ── screen wake lock ───────────────────────────────────────
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    navigator.wakeLock?.request('screen').then((l) => { lock = l }).catch(() => {})
    return () => { void lock?.release().catch(() => {}) }
  }, [])

  // ── canvas sizing ──────────────────────────────────────────
  useEffect(() => {
    const resize = () => {
      const root = rootRef.current
      const canvas = canvasRef.current
      if (!root || !canvas) return
      const w = root.clientWidth
      const h = root.clientHeight
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      sizeRef.current = { w, h }
      canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  // ── opponent screen position (gyro-anchored or swaying) ────
  const opponentPos = useCallback((now: number): Point & { onScreen: boolean; aim: number } => {
    const { w, h } = sizeRef.current
    const cam = camRef.current
    const anchor = anchorRef.current
    if (settings.useGyro && cam && anchor) {
      const yaw = anchor.yaw + Math.sin(now / 2600) * 16 + Math.sin(now / 1100) * 4
      const pitch = anchor.pitch + Math.sin(now / 1500) * 2
      const p = projectDirection(yaw, pitch, cam, w, h)
      return { ...p, aim: aimMultiplier(p, w, h) }
    }
    return {
      x: w / 2 + Math.sin(now / 1700) * w * 0.17,
      y: h * 0.33 + Math.sin(now / 800) * 6,
      onScreen: true,
      aim: 1,
    }
  }, [settings.useGyro])

  // ── react to engine events: sound, particles, text ─────────
  const handleEvents = useCallback((events: GameEvent[], now: number) => {
    const fx = fxRef.current
    const { w, h } = sizeRef.current
    const opp = opponentPos(now)
    const impact = playerImpactPos(w, h)
    for (const e of events) {
      switch (e.type) {
        case 'fight-start':
          sfx.countdown(true)
          setBanner({ emoji: '⚔️', text: 'VẼ ĐI!', key: now })
          break
        case 'cast':
          if (e.fighterId === ME) sfx.cast()
          break
        case 'fizzle':
          if (e.fighterId === OPP && e.reason === 'unrecognized') floatText(fx, 'Vẽ hỏng 😅', opp.x, opp.y - 60, '#FAFAFA', now, 22)
          break
        case 'hit': {
          if (e.targetId === ME) {
            sfx.hurt()
            vibrate([60, 40, 120])
            fx.hurtAt = now
            fx.shakeUntil = now + 300
            floatText(fx, `-${e.damage}`, impact.x, impact.y, '#F87171', now, 46)
            burst(fx, impact.x, impact.y, '#F87171', now, 22)
            if (e.status) pushToast(STATUS_LABEL[e.status] ?? '', 'bad')
          } else {
            sfx.hit()
            fx.oppHitAt = now
            floatText(fx, `-${e.damage}`, opp.x, opp.y - 40, '#FDE047', now, 44)
            burst(fx, opp.x, opp.y, ACCENT_SOFT, now, 20)
            if (e.status) floatText(fx, STATUS_LABEL[e.status] ?? '', opp.x, opp.y + 70, '#FAFAFA', now, 22)
          }
          break
        }
        case 'blocked': {
          sfx.block()
          const at = e.targetId === ME ? impact : opp
          floatText(fx, 'CHẶN!', at.x, at.y - 30, ACCENT_SOFT, now, 36)
          burst(fx, at.x, at.y, '#FAFAFA', now, 12)
          break
        }
        case 'reflected': {
          sfx.reflect()
          const at = e.targetId === ME ? impact : opp
          floatText(fx, 'PHẢN ĐÒN! 🍳', at.x, at.y - 30, '#FDE047', now, 34)
          break
        }
        case 'dodged': {
          const at = e.targetId === ME ? impact : opp
          floatText(fx, 'NÉ! 👒', at.x, at.y - 30, '#4ADE80', now, 34)
          break
        }
        case 'miss':
          if (e.ownerId === ME) pushToast('🎯 TRƯỢT! Hướng máy về phía đối thủ', 'bad')
          break
        case 'heal': {
          sfx.heal()
          const at = e.fighterId === ME ? impact : opp
          floatText(fx, `+${e.amount}`, at.x, at.y, '#4ADE80', now, 40)
          break
        }
        case 'shield-up':
          if (e.fighterId === ME) sfx.block()
          break
        case 'status':
          if (e.fighterId === ME && e.status === 'haste') pushToast(STATUS_LABEL.haste, 'good')
          break
        case 'chicken':
          sfx.chicken()
          if (e.fighterId === ME) pushToast(`🐔 ${e.label}`, e.outcome === 'betrayal' ? 'bad' : 'good')
          else floatText(fx, `🐔 ${e.label}`, opp.x, opp.y - 80, '#FAFAFA', now, 20)
          break
        case 'shuffle':
          if (e.fighterId === ME) setCardsShake((k) => k + 1)
          break
        case 'hazard-start': {
          const hz = HAZARDS[e.hazard]
          sfx.hazard()
          vibrate(80)
          setBanner({ emoji: hz.emoji, text: hz.warning, key: now })
          fx.rainDrops = []
          fx.fogBlobs = []
          if (e.hazard === 'mosquito') {
            fx.mosquitoes = Array.from({ length: 7 }, () => ({
              x: Math.random() * w,
              y: 80 + Math.random() * h * 0.6,
              vx: (Math.random() - 0.5) * 3,
              vy: (Math.random() - 0.5) * 3,
              phase: Math.random() * 6,
            }))
          }
          if (e.hazard === 'popup-ad') {
            const a = SCAM_ADS[Math.floor(Math.random() * SCAM_ADS.length)]
            setAd({ ...a, corner: Math.floor(Math.random() * 4) })
          }
          if (e.hazard === 'mom-call') {
            setMomCall('ringing')
            vibrate([400, 200, 400, 200, 400])
          }
          break
        }
        case 'hazard-end':
          fx.mosquitoes = []
          if (e.hazard === 'popup-ad') setAd(null)
          if (e.hazard === 'mom-call') setMomCall(null)
          break
        case 'game-over': {
          const won = e.winnerTeam === 0
          window.setTimeout(() => {
            if (won) sfx.win()
            else sfx.lose()
            setResult(won ? 'win' : 'lose')
          }, 900)
          break
        }
        default:
          break
      }
    }
  }, [opponentPos, pushToast])

  // ── finish a drawing → recognise → cast ────────────────────
  const finishDrawing = useCallback((points: StrokePoint[], now: number) => {
    const state = stateRef.current
    if (!state || state.phase !== 'fight') return
    const me = getFighter(state, ME)
    if (!me || me.hp <= 0) return
    const fx = fxRef.current
    if (drawingSize(points) < MIN_DRAWING_SIZE) {
      pushToast('✏️ Vẽ to hơn chút!', 'info')
      return
    }
    if (hasStatus(state, me, 'stun')) {
      fx.strokeFlash = { points, ok: false, born: now }
      pushToast('💫 Đang choáng — chờ chút!', 'bad')
      return
    }
    const slots = me.hand
      .map((s, i) => ({ i, glyph: getWeapon(s.weaponId).glyph, ready: isSlotReady(state, s) }))
      .filter((s) => s.ready)
    const candidates: GlyphId[] = slots.map((s) => s.glyph)
    const res = recognize(points, candidates)
    if (!res.glyph) {
      fx.strokeFlash = { points, ok: false, born: now }
      handleEvents([recordFizzle(state, ME)], now)
      sfx.fizzle()
      pushToast('🤔 Không nhận ra — vẽ giống hình trên lá bài nhé', 'bad')
      return
    }
    const slot = slots.find((s) => s.glyph === res.glyph)
    if (!slot) return
    const weapon = getWeapon(me.hand[slot.i].weaponId)
    const aim = opponentPos(now).aim
    fx.strokeFlash = { points, ok: true, born: now }
    setFlashSlot({ slot: slot.i, ok: true, key: now })
    const events = castCard(state, ME, slot.i, { quality: res.quality, aim })
    handleEvents(events, now)
    const pct = Math.round(res.quality * 100)
    const grade = pct >= 85 ? 'Tuyệt đẹp!' : pct >= 60 ? 'Đẹp' : pct >= 35 ? 'Tạm' : 'Xấu hoắc'
    pushToast(`${weapon.emoji} ${weapon.name} · nét ${pct}% ${grade}`, 'good')
  }, [handleEvents, opponentPos, pushToast])

  // ── input: map a point, apply wind drift, swat mosquitoes ──
  const inputPoint = useCallback((x: number, y: number, now: number): Point => {
    const state = stateRef.current
    const fx = fxRef.current
    if (fx.mosquitoes.length) {
      const before = fx.mosquitoes.length
      fx.mosquitoes = fx.mosquitoes.filter((m) => Math.hypot(m.x - x, m.y - y) > 38)
      if (fx.mosquitoes.length < before) {
        sfx.splat()
        floatText(fx, '💥 Bốp!', x, y, '#FAFAFA', now, 22)
      }
    }
    if (state?.hazard?.id === 'wind' && collectorRef.current.hasInk) {
      const dt = (now - strokeStartRef.current) / 1000
      return { x: x + dt * WIND_DRIFT_PX_PER_S, y: y + Math.sin(now / 120) * 6 }
    }
    return { x, y }
  }, [])

  const penDown = useCallback((x: number, y: number, now: number) => {
    const c = collectorRef.current
    if (!c.hasInk) strokeStartRef.current = now
    const p = inputPoint(x, y, now)
    c.penDown(p.x, p.y, now)
    cursorRef.current = { x, y, down: true }
  }, [inputPoint])

  const penMove = useCallback((x: number, y: number, now: number) => {
    const p = inputPoint(x, y, now)
    collectorRef.current.penMove(p.x, p.y)
    cursorRef.current = { x, y, down: collectorRef.current.isDown }
  }, [inputPoint])

  const penUp = useCallback((now: number) => {
    collectorRef.current.penUp(now)
    if (cursorRef.current) cursorRef.current = { ...cursorRef.current, down: false }
  }, [])

  // ── main loop ──────────────────────────────────────────────
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let lastCountdown = -1
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const state = stateRef.current
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!state || !ctx) return
      const dt = Math.min(100, now - last)
      last = now

      // Hand tracking → pen
      const tracker = trackerRef.current
      const video = videoRef.current
      if (tracker && video) {
        const frame = tracker.detect(video, now)
        if (frame.tip) {
          const { w, h } = sizeRef.current
          const vw = video.videoWidth || w
          const vh = video.videoHeight || h
          const scale = Math.max(w / vw, h / vh)
          const ox = (w - vw * scale) / 2
          const oy = (h - vh * scale) / 2
          let x = frame.tip.x * vw * scale + ox
          const y = frame.tip.y * vh * scale + oy
          if (mirrored) x = w - x
          const prev = smoothTipRef.current
          const sm = prev ? { x: prev.x + (x - prev.x) * 0.55, y: prev.y + (y - prev.y) * 0.55 } : { x, y }
          smoothTipRef.current = sm
          if (!handSeenRef.current) {
            handSeenRef.current = true
            setHandSeen(true)
          }
          const wantDown = frame.pose === 'point'
          const streak = poseStreakRef.current
          if (streak.down === wantDown) streak.count++
          else { streak.down = wantDown; streak.count = 1 }
          const c = collectorRef.current
          // Only flip the pen after 2 agreeing frames, so one bad frame doesn't break a stroke.
          const penShouldBeDown = streak.count >= 2 ? streak.down : c.isDown
          if (penShouldBeDown && !c.isDown) penDown(sm.x, sm.y, now)
          else if (penShouldBeDown) penMove(sm.x, sm.y, now)
          else if (c.isDown) penUp(now)
          if (!c.isDown) cursorRef.current = { x: sm.x, y: sm.y, down: false }
        } else if (frame.pose === 'none') {
          smoothTipRef.current = null
          if (collectorRef.current.isDown) penUp(now)
        }
      }

      // Finished drawing?
      const done = collectorRef.current.tick(now)
      if (done) finishDrawing(done, now)

      // Simulate
      const events = step(state, dt)
      if (botRef.current) events.push(...botRef.current.update(state))
      if (events.length) handleEvents(events, now)

      if (state.phase === 'countdown') {
        const c = Math.ceil((state.countdownEndsAt - state.time) / 1000)
        if (c !== lastCountdown) {
          lastCountdown = c
          if (c > 0) sfx.countdown(false)
        }
      }

      // Render
      const me = getFighter(state, ME)
      const opp = getFighter(state, OPP)
      if (me && opp) {
        const { w, h } = sizeRef.current
        renderFrame(ctx, {
          w,
          h,
          now,
          state,
          me,
          opp,
          oppPos: opponentPos(now),
          hasVideo: !!stream,
          fx: fxRef.current,
          stroke: collectorRef.current.points,
          cursor: cursorRef.current,
          reducedMotion: reducedMotionRef.current,
        })
      }

      if (now - lastHudRef.current > 100) {
        lastHudRef.current = now
        setHud(snapshot(state))
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [finishDrawing, handleEvents, opponentPos, penDown, penMove, penUp, mirrored, stream])

  // ── touch / mouse drawing ──────────────────────────────────
  const localPoint = (e: React.PointerEvent) => {
    const r = rootRef.current?.getBoundingClientRect()
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) }
  }
  const onPointerDown = (e: React.PointerEvent) => {
    sfx.unlock()
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    const p = localPoint(e)
    penDown(p.x, p.y, performance.now())
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!collectorRef.current.isDown) return
    const p = localPoint(e)
    penMove(p.x, p.y, performance.now())
  }
  const onPointerUp = () => {
    penUp(performance.now())
    window.setTimeout(() => {
      if (!collectorRef.current.isDown) cursorRef.current = null
    }, 300)
  }

  const recenter = () => {
    if (camRef.current) anchorRef.current = { ...camRef.current }
  }

  const askGyroPermission = async () => {
    const DOE = DeviceOrientationEvent as unknown as DeviceOrientationEventiOS
    if (typeof DOE.requestPermission === 'function') await DOE.requestPermission().catch(() => 'denied')
  }

  const meStats = stateRef.current ? getFighter(stateRef.current, ME)?.stats : undefined
  const isPractice = settings.mode === 'practice'

  return (
    <div ref={rootRef} className="fixed inset-0 z-50 select-none overflow-hidden bg-[#08080E] text-white" style={{ touchAction: 'none' }}>
      {stream && (
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-cover"
          style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
          playsInline
          muted
        />
      )}
      <canvas
        ref={canvasRef}
        className="absolute inset-0"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />

      {hud && (
        <>
          {/* ── Top HUD ── */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
            <div className="flex items-center gap-2">
              <button
                onClick={onExit}
                className="pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/50 text-sm backdrop-blur-md transition hover:border-accent-soft"
                aria-label="Thoát"
              >
                ✕
              </button>
              <FighterBar f={hud.opp} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {hud.hazard && (
                <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md">
                  {HAZARDS[hud.hazard].emoji} {HAZARDS[hud.hazard].name}{' '}
                  <span className="font-mono text-white/60">{Math.ceil(hud.hazardLeft / 1000)}s</span>
                </span>
              )}
              {settings.useHand && stream && (
                <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] backdrop-blur-md">
                  {handStatus === 'loading' && '✋ Đang tải AI nhận diện tay…'}
                  {handStatus === 'ready' && (handSeen ? '✋ Thấy tay rồi — giơ ngón trỏ để vẽ' : '✋ Đưa tay vào trước camera')}
                  {handStatus === 'error' && '✋ Không tải được AI tay — vẽ lên màn hình nhé'}
                </span>
              )}
              {settings.useGyro && gyroActive && (
                <button
                  onClick={recenter}
                  className="pointer-events-auto rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] backdrop-blur-md"
                >
                  🧭 Căn giữa đối thủ
                </button>
              )}
              {settings.useGyro && !gyroActive && (
                <button
                  onClick={askGyroPermission}
                  className="pointer-events-auto rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] text-white/70 backdrop-blur-md"
                >
                  🧭 Chưa có con quay — bấm để bật
                </button>
              )}
            </div>
          </div>

          {/* ── Banner ── */}
          {banner && (
            <div key={banner.key} className="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4" style={{ top: 'calc(max(12px, env(safe-area-inset-top)) + 100px)' }}>
              <div
                className="flex animate-gesture-burst items-center gap-2 rounded-2xl border border-accent-soft/50 bg-black/70 px-4 py-2 shadow-[0_0_40px_rgba(124,58,237,0.45)] backdrop-blur-md"
                onAnimationEnd={() => window.setTimeout(() => setBanner((b) => (b?.key === banner.key ? null : b)), 1600)}
              >
                <span className="text-2xl">{banner.emoji}</span>
                <span className="font-display text-sm font-bold">{banner.text}</span>
              </div>
            </div>
          )}

          {/* ── Countdown ── */}
          {hud.phase === 'countdown' && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/30">
              <div key={hud.countdown} className="animate-pop-in font-display text-8xl font-bold text-accent-soft drop-shadow-[0_0_30px_rgba(124,58,237,0.9)]">
                {hud.countdown}
              </div>
              <div className="mt-4 max-w-xs text-center text-sm text-white/80">
                Vẽ hình trên lá bài để triệu hồi món đồ. Thấy đòn bay tới → vẽ khiên!
              </div>
            </div>
          )}

          {/* ── Toasts ── */}
          <div className="pointer-events-none absolute inset-x-0 top-[44%] z-20 flex flex-col items-center gap-1.5 px-4">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`animate-msg-in rounded-full border px-3 py-1.5 text-center text-xs font-semibold backdrop-blur-md ${
                  t.tone === 'good'
                    ? 'border-accent-soft/60 bg-accent/40'
                    : t.tone === 'bad'
                      ? 'border-white/20 bg-black/70 text-white/90'
                      : 'border-white/15 bg-black/55'
                }`}
              >
                {t.text}
              </div>
            ))}
          </div>

          {/* ── Bottom HUD: my bar + cards ── */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-3 pt-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
            <div className="mx-auto max-w-md">
              <FighterBar f={hud.me} mine />
              <div key={cardsShake} className={`relative mt-2 grid grid-cols-4 gap-2 ${cardsShake ? 'animate-[dd-shake_0.4s_ease-in-out]' : ''}`}>
                {hud.me.hand.map((card, i) => (
                  <Card
                    key={i}
                    weaponId={card.weaponId}
                    ready={card.ready && !hud.me.stun}
                    flash={flashSlot?.slot === i ? flashSlot.key : null}
                  />
                ))}
                {hud.me.stun && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50 text-sm font-bold backdrop-blur-[2px]">
                    💫 Choáng!
                  </div>
                )}
              </div>
              <p className="mt-1.5 text-center text-[10px] text-white/55">
                {settings.useHand && stream ? '☝️ Ngón trỏ = vẽ · ✋ xòe tay = nhấc bút · hoặc vẽ lên màn hình' : '✍️ Vẽ hình lên màn hình'}
              </p>
            </div>
          </div>

          {hud.me.web && (
            <>
              <span className="pointer-events-none absolute left-0 top-24 z-10 text-6xl opacity-80">🕸️</span>
              <span className="pointer-events-none absolute right-0 top-40 z-10 text-6xl opacity-80">🕸️</span>
            </>
          )}
        </>
      )}

      {/* ── Popup ad distraction ── */}
      {ad && (
        <div className="absolute inset-x-6 top-[30%] z-30 rounded-2xl border-4 border-yellow-300 bg-gradient-to-br from-red-600 to-orange-500 p-4 text-center shadow-2xl">
          <button
            onClick={() => { setAd(null); sfx.splat() }}
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full bg-black/40 text-[10px] ${
              ['left-1 top-1', 'right-1 top-1', 'bottom-1 left-1', 'bottom-1 right-1'][ad.corner]
            }`}
            aria-label="Đóng quảng cáo"
          >
            ✕
          </button>
          <div className="font-display text-xl font-black">{ad.title}</div>
          <div className="mt-1 text-sm">{ad.body}</div>
          <div className="mx-auto mt-3 w-fit animate-pulse rounded-full bg-yellow-300 px-4 py-1.5 text-sm font-black text-red-700">NHẬN NGAY 👉</div>
        </div>
      )}

      {/* ── Mom is calling ── */}
      {momCall && (
        <div className="absolute inset-x-3 top-3 z-30 animate-panel-in rounded-3xl border border-white/15 bg-[#1c1c28]/95 p-4 shadow-2xl backdrop-blur-xl">
          {momCall === 'ringing' ? (
            <>
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 animate-bounce items-center justify-center rounded-full bg-accent/40 text-2xl">👩</span>
                <div>
                  <div className="font-display font-bold">Mẹ 💕</div>
                  <div className="text-xs text-white/60">đang gọi… &quot;Về ăn cơm!!!&quot;</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => setMomCall(null)} className="rounded-full bg-red-500 py-2 text-sm font-bold">Từ chối</button>
                <button onClick={() => setMomCall('answered')} className="rounded-full bg-green-500 py-2 text-sm font-bold">Nghe</button>
              </div>
            </>
          ) : (
            <button onClick={() => setMomCall(null)} className="w-full text-left text-sm">
              👩 &quot;Con đang làm gì đó?&quot; — 🫵 &quot;Con đang đánh nhau mẹ ơi!&quot; <span className="text-white/50">(chạm để cúp)</span>
            </button>
          )}
        </div>
      )}

      {/* ── Result ── */}
      {result && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm">
          <div className="w-full max-w-sm animate-pop-in rounded-3xl border border-accent-soft/40 bg-[#0F0F1A]/95 p-6 text-center shadow-[0_0_60px_rgba(124,58,237,0.35)]">
            <div className="text-6xl">{result === 'win' ? '🏆' : '💀'}</div>
            <h2 className="mt-2 font-display text-2xl font-bold">{result === 'win' ? 'CHIẾN THẮNG!' : 'THUA RỒI…'}</h2>
            <p className="mt-1 text-sm text-white/60">
              {result === 'win'
                ? isPractice ? 'Bù nhìn đã gục ngã 🎃' : `Bạn đã hạ ${hud?.opp.name}`
                : `${hud?.opp.name} quá mạnh — thử lại nhé!`}
            </p>
            {meStats && (
              <div className="mt-4 grid grid-cols-2 gap-2 text-left">
                <Stat label="Món đã vẽ" value={meStats.casts} />
                <Stat label="Vẽ hỏng" value={meStats.fizzles} />
                <Stat label="Sát thương" value={meStats.damageDealt} />
                <Stat label="Đỡ / né" value={meStats.blocks} />
                <Stat label="Nét đẹp TB" value={`${meStats.casts ? Math.round((meStats.qualitySum / meStats.casts) * 100) : 0}%`} />
                <Stat label="Nét đẹp nhất" value={`${Math.round(meStats.bestQuality * 100)}%`} />
              </div>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button onClick={onExit} className="rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold">
                Về sảnh
              </button>
              <button onClick={onRematch} className="rounded-xl bg-accent py-2.5 text-sm font-bold shadow-[0_0_24px_rgba(124,58,237,0.6)]">
                Chơi lại ⚔️
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes dd-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px) rotate(-1deg)}40%{transform:translateX(7px) rotate(1deg)}60%{transform:translateX(-5px)}80%{transform:translateX(4px)}}`}</style>
    </div>
  )
}

function FighterBar({ f, mine = false }: { f: HudFighter; mine?: boolean }) {
  const pct = Math.max(0, (f.hp / f.maxHp) * 100)
  const low = pct < 30
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-white/15 bg-black/50 px-2.5 py-1.5 backdrop-blur-md">
      <span className="text-xl">{f.avatar}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-display text-xs font-semibold">
            {f.name}
            {f.stun && ' 💫'}
            {f.stink && ' 🤢'}
            {f.web && ' 🕸️'}
            {f.haste && ' ⚡'}
          </span>
          <span className="font-mono text-[11px] text-white/70">
            {Math.ceil(f.hp)}/{f.maxHp}
          </span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${low ? 'animate-pulse' : ''}`}
            style={{
              width: `${pct}%`,
              background: mine ? 'linear-gradient(90deg,#7C3AED,#A78BFA)' : 'linear-gradient(90deg,#A78BFA,#FAFAFA)',
              boxShadow: '0 0 12px rgba(167,139,250,0.7)',
            }}
          />
        </div>
      </div>
    </div>
  )
}

function Card({ weaponId, ready, flash }: { weaponId: string; ready: boolean; flash: number | null }) {
  const w = getWeapon(weaponId)
  return (
    <div
      key={`${weaponId}-${flash ?? 0}`}
      className={`relative flex flex-col items-center rounded-2xl border px-1 pb-1.5 pt-1 backdrop-blur-md transition-all duration-300 ${
        ready ? 'border-accent-soft/40 bg-black/55 shadow-[0_0_18px_rgba(124,58,237,0.25)]' : 'border-white/10 bg-black/40'
      } ${flash ? 'animate-pop-in' : ''}`}
    >
      <span className="absolute left-1 top-1 text-[10px]" title={CATEGORY_LABEL[w.category]}>
        {CATEGORY_ICON[w.category]}
      </span>
      {ready ? (
        <GlyphPreview glyph={w.glyph} className="h-12 w-12" />
      ) : (
        <div className="flex h-12 w-12 items-center justify-center">
          <span className="animate-spin text-2xl">🎰</span>
        </div>
      )}
      <span className={`text-xl leading-none ${ready ? '' : 'opacity-40'}`}>{w.emoji}</span>
      <span className="mt-0.5 line-clamp-2 text-center text-[10px] font-semibold leading-tight">{w.name}</span>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
      <div className="text-[10px] text-white/50">{label}</div>
      <div className="font-mono text-lg font-bold">{value}</div>
    </div>
  )
}
