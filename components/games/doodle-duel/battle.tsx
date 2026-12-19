'use client'
// The duel screen: a 3D first-person scene (no camera feed — the camera only
// tracks your hand) with a light DOM HUD on top.
//
// Each frame (driven from the scene's render loop):
//   input (tracked hand or touch) → drawing recogniser → gesture controller
//   → engine step → bot → events → sound / FX / HUD.

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import { angleDiff, cameraAngles, CameraAngles } from '@/lib/games/doodle-duel/ar-view'
import { BotBrain, DIFFICULTIES, Difficulty } from '@/lib/games/doodle-duel/bot'
import { screenToWorld, worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import {
  GameEvent,
  GameState,
  castSpell,
  createGame,
  dropHeld,
  eat,
  fireShot,
  getFighter,
  hasStatus,
  heldWeapon,
  isSlotReady,
  recordFizzle,
  releaseBow,
  restingHand,
  setBeam,
  setHand,
  slam,
  slash,
  step,
  summon,
  throwHeld,
} from '@/lib/games/doodle-duel/engine'
import { GlyphId } from '@/lib/games/doodle-duel/glyphs'
import { HAZARDS, HazardId } from '@/lib/games/doodle-duel/hazards'
import { depthFromPalm, landmarksToWorld, placeTemplateHand, videoToScreen } from '@/lib/games/doodle-duel/hand-model'
import type { HandPose } from '@/lib/games/doodle-duel/hand-pose'
import type { HandTracker } from '@/lib/games/doodle-duel/hand-tracker'
import { HandAction, HandController, HandSample, handDistance } from '@/lib/games/doodle-duel/interaction'
import { MIN_DRAWING_SIZE, StrokePoint, drawingSize, recognize } from '@/lib/games/doodle-duel/recognizer'
import { setMuted, sfx, vibrate } from '@/lib/games/doodle-duel/sfx'
import { StrokeCollector } from '@/lib/games/doodle-duel/stroke'
import { Vec3, add, lerp3, sub, v3 } from '@/lib/games/doodle-duel/vec'
import { CATEGORY_LABEL, WeaponCategory, getWeapon } from '@/lib/games/doodle-duel/weapons'
import { GlyphPreview } from './glyph-preview'
import { OPPONENT_ID, OpponentLook, PLAYER_ID, Runtime, createRuntime, spawnBurst } from './scene/runtime'
import { WEAPON_COLOR } from './scene/weapon-models'

const DuelScene = dynamic(() => import('./scene/duel-scene').then((m) => m.DuelScene), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center text-sm text-white/60">Đang dựng sân đấu…</div>
  ),
})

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

const ME = PLAYER_ID
const OPP = OPPONENT_ID
/** Wind pushes your drawing sideways at this many px per second. */
const WIND_DRIFT_PX_PER_S = 110

const CATEGORY_ICON: Record<WeaponCategory, string> = { attack: '⚔️', defense: '🛡️', support: '💚', summon: '🐉' }

const SCAM_ADS = [
  { title: '🎉 CHÚC MỪNG!!!', body: 'Bạn là người thứ 1.000.000 truy cập! Nhận ngay iPhone 99 Pro Max' },
  { title: '💸 VAY TIỀN 5 PHÚT', body: 'Không cần thế chấp, chỉ cần CCCD + mật khẩu ngân hàng 🙂' },
  { title: '😱 BÁC SĨ SỐC', body: 'Mẹo giảm 10kg trong 1 đêm chỉ với vỏ chuối!' },
  { title: '🎁 TRÚNG THƯỞNG 1 TỶ', body: 'Bấm vào đây để nhận, chỉ còn 00:00:03 giây!' },
]

const STATUS_LABEL: Record<string, string> = { stun: '💫 Choáng!', stink: '🤢 Bốc mùi!', haste: '⚡ Tăng tốc!' }

// ── HUD snapshot (10 Hz) ─────────────────────────────────────

interface HudFighter {
  name: string
  avatar: string
  hp: number
  maxHp: number
  cards: { weaponId: string; ready: boolean }[]
  held: { weaponId: string; left: number; total: number; ammo: number; charges: number } | null
  intent: { weaponId: string; progress: number } | null
  stun: boolean
  stink: boolean
  haste: boolean
}

interface Hud {
  phase: GameState['phase']
  countdown: number
  me: HudFighter
  opp: HudFighter
  hazard: HazardId | null
  hazardLeft: number
  bowCharge: number
  eatProgress: number
}

function snapshotFighter(state: GameState, id: string): HudFighter {
  const f = getFighter(state, id)
  if (!f) throw new Error(`missing fighter ${id}`)
  return {
    name: f.name,
    avatar: f.avatar,
    hp: f.hp,
    maxHp: f.maxHp,
    cards: f.cards.map((s) => ({ weaponId: s.weaponId, ready: isSlotReady(state, s) })),
    held: f.held
      ? {
          weaponId: f.held.weaponId,
          left: Math.max(0, f.held.expiresAt - state.time),
          total: Math.max(1, f.held.expiresAt - f.held.since),
          ammo: f.held.ammo,
          charges: f.held.charges,
        }
      : null,
    intent: f.intent
      ? { weaponId: f.intent.weaponId, progress: (state.time - f.intent.startedAt) / Math.max(1, f.intent.castAt - f.intent.startedAt) }
      : null,
    stun: hasStatus(state, f, 'stun'),
    stink: hasStatus(state, f, 'stink'),
    haste: hasStatus(state, f, 'haste'),
  }
}

function snapshot(rt: Runtime): Hud {
  const { state } = rt
  return {
    phase: state.phase,
    countdown: Math.max(0, Math.ceil((state.countdownEndsAt - state.time) / 1000)),
    me: snapshotFighter(state, ME),
    opp: snapshotFighter(state, OPP),
    hazard: state.hazard?.id ?? null,
    hazardLeft: state.hazard ? Math.max(0, state.hazard.endsAt - state.time) : 0,
    bowCharge: rt.bowCharge,
    eatProgress: rt.eatProgress,
  }
}

interface Toast {
  id: number
  text: string
  tone: 'good' | 'bad' | 'info'
}

interface Floater {
  id: number
  text: string
  x: number
  y: number
  color: string
  size: number
}

type HandStatus = 'off' | 'loading' | 'ready' | 'error'

interface TouchState {
  x: number
  y: number
  down: boolean
  seen: boolean
  lastAt: number
}

interface DeviceOrientationEventiOS {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

function lookFor(mode: BattleMode): OpponentLook {
  return mode === 'practice' ? 'dummy' : DIFFICULTIES[mode].look
}

export function Battle({ settings, stream, mirrored, onExit, onRematch }: BattleProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const inkRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const rtRef = useRef<Runtime>(createRuntime(createGame({ seed: 1, hazardsEnabled: false }, []), lookFor(settings.mode)))
  const botRef = useRef<BotBrain | null>(null)
  const collectorRef = useRef(new StrokeCollector())
  const controllerRef = useRef(new HandController())
  const strokeStartRef = useRef(0)
  const trackerRef = useRef<HandTracker | null>(null)
  const poseStreakRef = useRef<{ pose: HandPose | 'none'; count: number; stable: HandPose | 'none' }>({ pose: 'none', count: 0, stable: 'none' })
  const smoothRef = useRef<{ palm: { x: number; y: number } | null; tip: { x: number; y: number } | null; joints: Vec3[] | null }>({ palm: null, tip: null, joints: null })
  const touchRef = useRef<TouchState>({ x: 0, y: 0, down: false, seen: false, lastAt: -1e9 })
  const touchQueueRef = useRef<{ t: number; x: number; y: number; down: boolean }[]>([])
  const gestureRef = useRef<{ down: boolean; weapon: boolean }>({ down: false, weapon: false })
  const inkFlashRef = useRef<{ points: StrokePoint[]; ok: boolean; born: number } | null>(null)
  const aimRef = useRef<{ x: number; y: number } | null>(null)
  const gyroRef = useRef<{ cam: CameraAngles | null; anchor: CameraAngles | null }>({ cam: null, anchor: null })
  const lastHudRef = useRef(0)
  const lastCountdownRef = useRef(-1)
  const toastIdRef = useRef(0)
  const lastToastAtRef = useRef<Record<string, number>>({})
  const lastZapRef = useRef(0)
  const handSeenRef = useRef(false)
  const tickRef = useRef<(dtMs: number, now: number) => void>(() => {})

  const [hud, setHud] = useState<Hud | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [banner, setBanner] = useState<{ emoji: string; text: string; key: number } | null>(null)
  const [handStatus, setHandStatus] = useState<HandStatus>(settings.useHand && stream ? 'loading' : 'off')
  const [handSeen, setHandSeen] = useState(false)
  const [gyroActive, setGyroActive] = useState(false)
  const [ad, setAd] = useState<{ title: string; body: string; corner: number } | null>(null)
  const [momCall, setMomCall] = useState<'ringing' | 'answered' | null>(null)
  const [cardsShake, setCardsShake] = useState(0)
  const [hurtKey, setHurtKey] = useState(0)
  const [result, setResult] = useState<'win' | 'lose' | null>(null)
  const [quality] = useState<'high' | 'low'>(() =>
    typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4 ? 'low' : 'high'
  )

  const pushToast = useCallback((text: string, tone: Toast['tone'] = 'info', throttleKey?: string) => {
    if (throttleKey) {
      const now = performance.now()
      if (now - (lastToastAtRef.current[throttleKey] ?? -1e9) < 2500) return
      lastToastAtRef.current[throttleKey] = now
    }
    const id = ++toastIdRef.current
    setToasts((t) => [...t.slice(-2), { id, text, tone }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 1900)
  }, [])

  const floatAt = useCallback((text: string, world: Vec3, color: string, size = 28) => {
    const cam = rtRef.current.cam
    const s = worldToScreen(cam, world)
    if (s.behind) return
    const id = ++toastIdRef.current
    const x = Math.max(30, Math.min(cam.width - 30, s.x))
    const y = Math.max(80, Math.min(cam.height - 160, s.y))
    setFloaters((f) => [...f.slice(-7), { id, text, x, y, color, size }])
    window.setTimeout(() => setFloaters((f) => f.filter((x2) => x2.id !== id)), 1100)
  }, [])

  // ── create the match ───────────────────────────────────────
  useEffect(() => {
    setMuted(!settings.sound)
    const practice = settings.mode === 'practice'
    const spec = practice ? null : DIFFICULTIES[settings.mode as Difficulty]
    const state = createGame({ seed: (Date.now() & 0x7fffffff) | 0, hazardsEnabled: settings.hazards }, [
      { id: ME, name: 'Bạn', avatar: '🫵', team: 0, isBot: false },
      practice
        ? { id: OPP, name: 'Bù Nhìn Tập Đánh', avatar: '🎃', team: 1, isBot: true, maxHp: 300 }
        : { id: OPP, name: spec?.botName ?? 'Bot', avatar: spec?.avatar ?? '🤖', team: 1, isBot: true, maxHp: spec?.maxHp },
    ])
    const rt = createRuntime(state, lookFor(settings.mode))
    rt.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    rtRef.current = rt
    botRef.current = practice ? null : new BotBrain(OPP, settings.mode as Difficulty)
    controllerRef.current = new HandController()
    collectorRef.current = new StrokeCollector()
    setHud(snapshot(rt))
    setResult(null)
  }, [settings])

  // ── camera (hidden — only used to track the hand) ──────────
  useEffect(() => {
    const v = videoRef.current
    if (!v || !stream) return
    v.srcObject = stream
    void v.play().catch(() => {})
  }, [stream])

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

  // ── gyroscope look-around (optional) ───────────────────────
  useEffect(() => {
    if (!settings.useGyro) return
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return
      const g = gyroRef.current
      g.cam = cameraAngles(e.alpha, e.beta, e.gamma)
      if (!g.anchor) {
        g.anchor = { ...g.cam }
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

  // ── ink overlay sizing ─────────────────────────────────────
  useEffect(() => {
    const resize = () => {
      const root = rootRef.current
      const canvas = inkRef.current
      if (!root || !canvas) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(root.clientWidth * dpr)
      canvas.height = Math.round(root.clientHeight * dpr)
      canvas.style.width = `${root.clientWidth}px`
      canvas.style.height = `${root.clientHeight}px`
      canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  // ── engine events → sound, FX, text ────────────────────────
  const handleEvents = useCallback((events: GameEvent[], now: number) => {
    const rt = rtRef.current
    const opp = getFighter(rt.state, OPP)
    const me = getFighter(rt.state, ME)
    const oppHead = opp ? add(opp.body, v3(0, 0.6, 0)) : v3(0, 2, -9)
    const myFront = me ? add(me.body, v3(0, -0.15, -1.2)) : v3(0, 1.4, -1.2)
    for (const e of events) {
      switch (e.type) {
        case 'fight-start':
          sfx.countdown(true)
          setBanner({ emoji: '⚔️', text: 'CHIẾN THÔI!', key: now })
          break
        case 'cast':
          if (e.fighterId === ME) {
            sfx.cast()
            if (me) spawnBurst(rt, me.hand, '#A78BFA', now, { count: 24, speed: 0.8 })
          } else if (opp) {
            spawnBurst(rt, opp.hand, '#C4B5FD', now, { count: 16, speed: 1.5 })
          }
          break
        case 'fizzle':
          if (e.fighterId === OPP && e.reason === 'unrecognized') {
            floatAt('Vẽ hỏng 😅', oppHead, '#FAFAFA', 20)
            if (opp) spawnBurst(rt, add(opp.body, v3(0, 0.2, 0.75)), '#71717A', now, { count: 14, speed: 1 })
          }
          break
        case 'launch':
          if (e.ownerId === ME) sfx.whoosh()
          break
        case 'hit':
          if (e.targetId === ME) {
            sfx.hurt()
            vibrate([60, 40, 120])
            rt.hurtAt = now
            rt.shakeUntil = now + 320
            setHurtKey(now)
            floatAt(`-${e.damage}`, myFront, '#F87171', 46)
            if (e.status) pushToast(STATUS_LABEL[e.status] ?? '', 'bad')
          } else {
            sfx.hit()
            rt.oppHitAt = now
            spawnBurst(rt, e.pos, WEAPON_COLOR[e.weaponId] ?? '#A78BFA', now, { count: 26, speed: 3.5 })
            floatAt(`-${e.damage}`, add(e.pos, v3(0, 0.4, 0)), '#FDE047', 40)
            if (e.status) floatAt(STATUS_LABEL[e.status] ?? '', add(oppHead, v3(0, 0.4, 0)), '#FAFAFA', 20)
          }
          break
        case 'blocked':
          sfx.block()
          spawnBurst(rt, e.pos, '#C4B5FD', now, { count: 16, speed: e.targetId === ME ? 0.8 : 2.5, ring: true })
          if (e.targetId === ME) {
            vibrate(30)
            floatAt('CHẶN! 🛡️', add(e.pos, v3(0, 0.08, 0)), '#C4B5FD', 30)
          } else {
            floatAt('Bị chặn!', add(e.pos, v3(0, 0.3, 0)), '#FAFAFA', 22)
          }
          break
        case 'reflected':
          sfx.reflect()
          spawnBurst(rt, e.pos, '#FDBA74', now, { count: 22, speed: 1.6, ring: true })
          floatAt(e.targetId === ME ? 'PHẢN ĐÒN! 🍳' : 'Bị phản đòn!', add(e.pos, v3(0, 0.1, 0)), '#FDE047', 32)
          break
        case 'intercept':
          sfx.block()
          spawnBurst(rt, e.pos, '#FAFAFA', now, { count: 30, speed: 3, ring: true })
          floatAt('VA CHẠM! 💥', e.pos, '#FAFAFA', 24)
          break
        case 'miss':
          if (e.ownerId === ME) pushToast('🎯 Trượt rồi — vung thẳng về phía đối thủ', 'bad', 'miss')
          break
        case 'heal': {
          sfx.heal()
          const f = getFighter(rt.state, e.fighterId)
          if (f) floatAt(`+${e.amount}`, e.fighterId === ME ? myFront : oppHead, '#4ADE80', 38)
          if (f && e.fighterId === OPP) spawnBurst(rt, f.body, '#4ADE80', now, { count: 20, speed: 1.2 })
          break
        }
        case 'status':
          if (e.fighterId === ME && e.status === 'haste') pushToast(STATUS_LABEL.haste, 'good')
          break
        case 'shield-broken':
          if (e.fighterId === ME) pushToast('🛡️ Khiên vỡ rồi!', 'bad')
          else floatAt('Khiên vỡ!', oppHead, '#FAFAFA', 22)
          break
        case 'held-expired':
          if (e.fighterId === ME) pushToast(`⌛ ${getWeapon(e.weaponId).name} tan biến`, 'info')
          break
        case 'chicken':
          sfx.chicken()
          floatAt(`🐔 ${e.label}`, add(e.pos, v3(0, 0.6, 0)), '#FAFAFA', 20)
          break
        case 'summon':
          sfx.cast()
          if (e.ownerId === ME) pushToast('🐉 Rồng giấy xuất kích!', 'good')
          else pushToast('🐉 Đối thủ thả rồng — ném trúng để hạ nó!', 'bad')
          break
        case 'creature-hit':
          sfx.hit()
          spawnBurst(rt, e.pos, '#FB923C', now, { count: 14, speed: 2 })
          break
        case 'creature-down':
          spawnBurst(rt, e.pos, '#FBBF24', now, { count: 34, speed: 3 })
          floatAt('💥 Rồng rụng!', e.pos, '#FBBF24', 22)
          break
        case 'beam-hit':
          if (e.targetId === ME) {
            rt.hurtAt = now
            setHurtKey(now)
          } else {
            rt.oppHitAt = now
            if (opp) spawnBurst(rt, opp.body, '#F43F5E', now, { count: 8, speed: 2 })
          }
          if (now - lastZapRef.current > 120) {
            lastZapRef.current = now
            sfx.zap()
          }
          break
        case 'shuffle':
          if (e.fighterId === ME) setCardsShake((k) => k + 1)
          break
        case 'hazard-start': {
          const hz = HAZARDS[e.hazard]
          sfx.hazard()
          vibrate(80)
          setBanner({ emoji: hz.emoji, text: hz.warning, key: now })
          if (e.hazard === 'mosquito') {
            rt.mosquitoes = Array.from({ length: 8 }, (_, i) => ({
              pos: v3((Math.random() - 0.5) * 1.2, 1.35 + Math.random() * 0.5, -0.7 - Math.random() * 1.3),
              vel: v3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.5, 0),
              phase: i,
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
          if (e.hazard === 'mosquito') rt.mosquitoes = []
          if (e.hazard === 'popup-ad') setAd(null)
          if (e.hazard === 'mom-call') setMomCall(null)
          break
        case 'ko': {
          const f = getFighter(rt.state, e.fighterId)
          if (f && e.fighterId === OPP) spawnBurst(rt, f.body, '#A78BFA', now, { count: 60, speed: 4, ring: true })
          break
        }
        case 'game-over': {
          const won = e.winnerTeam === 0
          window.setTimeout(() => {
            if (won) sfx.win()
            else sfx.lose()
            setResult(won ? 'win' : 'lose')
          }, 1200)
          break
        }
        default:
          break
      }
    }
  }, [floatAt, pushToast])

  // ── a finished drawing → recognise → weapon in hand ────────
  const finishDrawing = useCallback((points: StrokePoint[], now: number) => {
    const rt = rtRef.current
    const state = rt.state
    if (state.phase !== 'fight') return
    const me = getFighter(state, ME)
    if (!me || me.hp <= 0) return
    if (drawingSize(points) < MIN_DRAWING_SIZE) {
      pushToast('✏️ Vẽ to hơn chút!', 'info', 'small')
      return
    }
    if (hasStatus(state, me, 'stun')) {
      inkFlashRef.current = { points, ok: false, born: now }
      pushToast('💫 Đang choáng — chờ chút!', 'bad')
      return
    }
    const slots = me.cards
      .map((s, i) => ({ i, glyph: getWeapon(s.weaponId).glyph, ready: isSlotReady(state, s) }))
      .filter((s) => s.ready)
    const candidates: GlyphId[] = slots.map((s) => s.glyph)
    const res = recognize(points, candidates)
    if (!res.glyph) {
      inkFlashRef.current = { points, ok: false, born: now }
      handleEvents([recordFizzle(state, ME)], now)
      sfx.fizzle()
      pushToast('🤔 Không nhận ra — vẽ giống hình trên lá bài nhé', 'bad')
      return
    }
    const slot = slots.find((s) => s.glyph === res.glyph)
    if (!slot) return
    const weapon = getWeapon(me.cards[slot.i].weaponId)
    inkFlashRef.current = { points, ok: true, born: now }
    handleEvents(castSpell(state, ME, slot.i, res.quality), now)
    const pct = Math.round(res.quality * 100)
    const grade = pct >= 85 ? 'Tuyệt đẹp!' : pct >= 60 ? 'Đẹp' : pct >= 35 ? 'Tạm' : 'Xấu hoắc'
    pushToast(`${weapon.emoji} ${weapon.name} · nét ${pct}% ${grade}`, 'good')
  }, [handleEvents, pushToast])

  // ── apply a gesture action to the engine ───────────────────
  const applyAction = useCallback((a: HandAction, now: number) => {
    const state = rtRef.current.state
    let ev: GameEvent[] = []
    switch (a.type) {
      case 'throw':
        ev = throwHeld(state, ME, a.velocity, a.power)
        if (a.power > 1.15) pushToast('💪 Cú ném cực mạnh!', 'good', 'power')
        break
      case 'weak-throw':
        pushToast('↗️ Vung nhanh lên trên rồi mới thả tay để ném', 'info', 'weak')
        break
      case 'shot':
        ev = fireShot(state, ME, a.velocity)
        break
      case 'bow':
        ev = releaseBow(state, ME, a.velocity, a.charge)
        break
      case 'slam':
        ev = slam(state, ME, a.laneX)
        if (ev.length) rtRef.current.shakeUntil = now + 250
        break
      case 'slash':
        ev = slash(state, ME, a.velocities)
        break
      case 'beam':
        setBeam(state, ME, a.on, a.origin, a.dir)
        break
      case 'eat':
        ev = eat(state, ME)
        break
      case 'summon':
        ev = summon(state, ME)
        break
    }
    if (ev.length) handleEvents(ev, now)
  }, [handleEvents, pushToast])

  // ── the per-frame tick (called from the 3D scene) ──────────
  tickRef.current = (dt: number, now: number) => {
    const rt = rtRef.current
    const state = rt.state
    const me = getFighter(state, ME)
    const opp = getFighter(state, OPP)
    if (!me || !opp) return

    // Optional gyro look-around.
    const g = gyroRef.current
    if (settings.useGyro && g.cam && g.anchor) {
      const yaw = Math.max(-50, Math.min(50, angleDiff(g.cam.yaw, g.anchor.yaw)))
      const pitch = Math.max(-30, Math.min(30, g.cam.pitch - g.anchor.pitch))
      rt.cam = { ...rt.cam, yaw: (-yaw * Math.PI) / 180, pitch: -0.07 + (pitch * Math.PI) / 180 }
    }
    const cam = rt.cam
    const screen = { w: cam.width, h: cam.height }
    const currentWeapon = () => (hasStatus(state, me, 'stun') || me.hp <= 0 ? null : heldWeapon(me))

    // 1. Input → a list of samples for this frame. The camera gives one per
    //    video frame; touch gives one per pointer event (so a fast flick is
    //    measured properly even when the frame rate drops).
    interface Input {
      sample: HandSample
      pen: { down: boolean; x: number; y: number }
    }
    const inputs: Input[] = []
    let handFromCamera = false
    const tracker = trackerRef.current
    const video = videoRef.current
    if (tracker && video) {
      const frame = tracker.detect(video, now)
      if (frame.landmarks && frame.palm && frame.tip) {
        handFromCamera = true
        if (!handSeenRef.current) {
          handSeenRef.current = true
          setHandSeen(true)
        }
        const vid = { w: video.videoWidth || screen.w, h: video.videoHeight || screen.h }
        const toScreen = (l: { x: number; y: number }) => videoToScreen(l, vid, screen, mirrored)
        const sm = smoothRef.current
        const palm = toScreen(frame.palm)
        const tip = toScreen(frame.tip)
        sm.palm = sm.palm ? { x: sm.palm.x + (palm.x - sm.palm.x) * 0.6, y: sm.palm.y + (palm.y - sm.palm.y) * 0.6 } : palm
        sm.tip = sm.tip ? { x: sm.tip.x + (tip.x - sm.tip.x) * 0.55, y: sm.tip.y + (tip.y - sm.tip.y) * 0.55 } : tip
        // Pose must hold for 2 frames before it counts (one bad frame shouldn't break a stroke).
        const ps = poseStreakRef.current
        if (frame.pose === ps.pose) ps.count++
        else { ps.pose = frame.pose; ps.count = 1 }
        if (ps.count >= 2) ps.stable = ps.pose
        const depth = depthFromPalm(frame.palmSize)
        const drawing = ps.stable === 'point'
        const engaged = ps.stable === 'grab' || ps.stable === 'pinch'
        inputs.push({
          sample: { t: now, x: sm.palm.x, y: sm.palm.y, depth, engaged: engaged && !drawing, tracked: true },
          pen: { down: drawing, x: sm.tip.x, y: sm.tip.y },
        })
        const joints = landmarksToWorld(cam, frame.landmarks, toScreen, handDistance(depth), frame.palmSize)
        sm.joints = sm.joints ? sm.joints.map((j, i) => lerp3(j, joints[i], 0.6)) : joints
        rt.hand = { visible: true, joints: sm.joints, pose: ps.stable, engaged, drawing }
      } else {
        smoothRef.current = { palm: null, tip: null, joints: null }
        poseStreakRef.current = { pose: 'none', count: 0, stable: 'none' }
        touchQueueRef.current = []
      }
    }
    if (!handFromCamera) {
      const queue = touchQueueRef.current.splice(0)
      const t = touchRef.current
      const rest = { x: screen.w * 0.76, y: screen.h * 0.84 }
      if (!t.seen) touchRef.current = { ...t, ...rest, seen: true, lastAt: now }
      else if (!queue.length && !t.down && now - t.lastAt > 700 && currentWeapon()?.use !== 'shield') {
        // Idle: the hand drifts back down to its resting spot so it doesn't hide the opponent.
        const k = Math.min(1, dt / 220)
        touchRef.current = { ...t, x: t.x + (rest.x - t.x) * k, y: t.y + (rest.y - t.y) * k }
      }
      const tc = touchRef.current
      if (!queue.length) queue.push({ t: now, x: tc.x, y: tc.y, down: tc.down })
      for (const q of queue) {
        // A press that starts while holding a weapon is a weapon gesture until released —
        // it never turns into a drawing (even if the weapon is thrown or knocked away mid-press).
        if (q.down && !gestureRef.current.down) gestureRef.current = { down: true, weapon: !!currentWeapon() }
        if (!q.down) gestureRef.current = { down: false, weapon: false }
        const weaponGesture = gestureRef.current.weapon || !!currentWeapon()
        inputs.push({
          sample: { t: q.t, x: q.x, y: q.y, depth: 0.5, engaged: q.down && weaponGesture, tracked: true },
          pen: { down: q.down && !weaponGesture, x: q.x, y: q.y },
        })
      }
    }

    let lastFrame: ReturnType<HandController['update']> | null = null
    let last: Input | null = null
    const c = collectorRef.current
    for (const input of inputs) {
      const { sample, pen } = input
      // 2. Drawing (wind blows the ink sideways).
      let px = pen.x
      let py = pen.y
      if (state.hazard?.id === 'wind' && c.hasInk) {
        px += ((now - strokeStartRef.current) / 1000) * WIND_DRIFT_PX_PER_S * (state.windDir || 1)
        py += Math.sin(now / 120) * 6
      }
      if (pen.down && state.phase === 'fight') {
        if (!c.isDown) {
          if (!c.hasInk) strokeStartRef.current = now
          c.penDown(px, py, sample.t)
        } else c.penMove(px, py)
      } else if (c.isDown) c.penUp(sample.t)

      // 3. Gesture controller → actions.
      const ctlWeapon = pen.down ? null : currentWeapon()
      lastFrame = controllerRef.current.update(sample, { cam, weapon: ctlWeapon, target: opp.body })
      for (const a of lastFrame.actions) applyAction(a, now)
      last = input
    }
    const done = c.tick(now)
    if (done) finishDrawing(done, now)

    if (lastFrame && last) {
      const { sample, pen } = last
      const w = pen.down ? null : currentWeapon()
      rt.bowCharge = lastFrame.bowCharge
      rt.eatProgress = lastFrame.eatProgress
      rt.bowAnchor = w?.use === 'bow' && lastFrame.aim && sample.engaged ? screenToWorld(cam, lastFrame.aim.x, lastFrame.aim.y, handDistance(sample.depth)) : null
      aimRef.current = w && (w.use === 'gun' || w.use === 'beam') && sample.tracked ? lastFrame.aim : null
      setHand(state, ME, sample.tracked ? lastFrame.handWorld : restingHand(me.body, me.forwardZ, true), lastFrame.handVel)
      if (!handFromCamera) {
        // Template hand under the finger, in a pose that matches what you're doing.
        const pose: HandPose = pen.down ? 'point' : sample.engaged ? (w && ['bow', 'gun', 'beam'].includes(w.use) ? 'pinch' : 'grab') : 'open'
        const dist = handDistance(0.5)
        let joints = placeTemplateHand(cam, sample.x, sample.y, dist, pose, -0.25 + (sample.x / screen.w - 0.5) * 0.4)
        if (pen.down) {
          // Put the index fingertip exactly under the finger.
          const d = sub(screenToWorld(cam, sample.x, sample.y, dist), joints[8])
          joints = joints.map((j) => add(j, d))
        }
        rt.hand = { visible: true, joints, pose, engaged: sample.engaged, drawing: pen.down }
      }
    }

    // 4. Mosquitoes buzz around; swat them with your hand.
    if (rt.mosquitoes.length && last) {
      const h = dt / 1000
      const handScreen = { x: last.sample.x, y: last.sample.y }
      const tracked = last.sample.tracked
      const before = rt.mosquitoes.length
      rt.mosquitoes = rt.mosquitoes.filter((m) => {
        m.vel = v3(m.vel.x + (Math.random() - 0.5) * 6 * h, m.vel.y + (Math.random() - 0.5) * 4 * h, 0)
        m.vel = v3(Math.max(-1, Math.min(1, m.vel.x)), Math.max(-0.6, Math.min(0.6, m.vel.y)), 0)
        let p = add(m.pos, v3(m.vel.x * h, m.vel.y * h, 0))
        if (Math.abs(p.x) > 0.8) m.vel = v3(-m.vel.x, m.vel.y, 0)
        if (p.y < 1.2 || p.y > 2) m.vel = v3(m.vel.x, -m.vel.y, 0)
        p = v3(Math.max(-0.8, Math.min(0.8, p.x)), Math.max(1.2, Math.min(2, p.y)), p.z)
        m.pos = p
        const s = worldToScreen(cam, p)
        return !(tracked && Math.hypot(s.x - handScreen.x, s.y - handScreen.y) < 45)
      })
      if (rt.mosquitoes.length < before) {
        sfx.splat()
        pushToast('💥 Bốp! Chết con muỗi', 'good', 'swat')
      }
    }

    // 5. Simulate.
    const events = step(state, dt)
    if (botRef.current) events.push(...botRef.current.update(state, dt))
    if (events.length) handleEvents(events, now)
    if (state.phase === 'countdown') {
      const cd = Math.ceil((state.countdownEndsAt - state.time) / 1000)
      if (cd !== lastCountdownRef.current) {
        lastCountdownRef.current = cd
        if (cd > 0) sfx.countdown(false)
      }
    }

    // 6. Ink overlay.
    drawInk(now)

    // 7. HUD at 10 Hz.
    if (now - lastHudRef.current > 100) {
      lastHudRef.current = now
      setHud(snapshot(rt))
    }
  }

  const drawInk = (now: number) => {
    const canvas = inkRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    ctx.clearRect(0, 0, w, h)
    const strokeLine = (pts: StrokePoint[], color: string, alpha: number) => {
      if (pts.length < 2) return
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (const [width, col, blur] of [[14, color, 24], [5, '#FAFAFA', 8]] as [number, string, number][]) {
        ctx.strokeStyle = col
        ctx.lineWidth = width
        ctx.shadowColor = color
        ctx.shadowBlur = blur
        ctx.beginPath()
        let prevStroke = -1
        for (const p of pts) {
          if (p.stroke !== prevStroke) ctx.moveTo(p.x, p.y)
          else ctx.lineTo(p.x, p.y)
          prevStroke = p.stroke
        }
        ctx.stroke()
      }
      ctx.restore()
    }
    strokeLine(collectorRef.current.points, '#A78BFA', 0.95)
    const flash = inkFlashRef.current
    if (flash) {
      const age = (now - flash.born) / 450
      if (age >= 1) inkFlashRef.current = null
      else strokeLine(flash.points, flash.ok ? '#C4B5FD' : '#F87171', 1 - age)
    }
    const aim = aimRef.current
    if (aim) {
      ctx.save()
      ctx.strokeStyle = 'rgba(250,250,250,0.85)'
      ctx.shadowColor = '#F43F5E'
      ctx.shadowBlur = 10
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(aim.x, aim.y, 16, 0, Math.PI * 2)
      ctx.moveTo(aim.x - 26, aim.y)
      ctx.lineTo(aim.x - 8, aim.y)
      ctx.moveTo(aim.x + 8, aim.y)
      ctx.lineTo(aim.x + 26, aim.y)
      ctx.moveTo(aim.x, aim.y - 26)
      ctx.lineTo(aim.x, aim.y - 8)
      ctx.moveTo(aim.x, aim.y + 8)
      ctx.lineTo(aim.x, aim.y + 26)
      ctx.stroke()
      ctx.restore()
    }
  }

  // ── touch / mouse ──────────────────────────────────────────
  const localPoint = (e: React.PointerEvent) => {
    const r = rootRef.current?.getBoundingClientRect()
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) }
  }
  const onPointerDown = (e: React.PointerEvent) => {
    sfx.unlock()
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    const p = localPoint(e)
    const now = performance.now()
    touchRef.current = { ...p, down: true, seen: true, lastAt: now }
    touchQueueRef.current.push({ t: now, ...p, down: true })
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const p = localPoint(e)
    const t = touchRef.current
    // Mouse hover also moves the hand; touch only while pressed.
    if (t.down || e.pointerType === 'mouse') {
      const now = performance.now()
      touchRef.current = { ...t, ...p, seen: true, lastAt: now }
      touchQueueRef.current.push({ t: now, ...p, down: t.down })
      if (touchQueueRef.current.length > 120) touchQueueRef.current.shift()
    }
  }
  const onPointerUp = () => {
    const t = touchRef.current
    touchRef.current = { ...t, down: false }
    touchQueueRef.current.push({ t: performance.now(), x: t.x, y: t.y, down: false })
  }

  const dropWeapon = () => {
    dropHeld(rtRef.current.state, ME)
    controllerRef.current.reset()
  }

  const askGyroPermission = async () => {
    const DOE = DeviceOrientationEvent as unknown as DeviceOrientationEventiOS
    if (typeof DOE.requestPermission === 'function') await DOE.requestPermission().catch(() => 'denied')
  }
  const recenter = () => {
    const g = gyroRef.current
    if (g.cam) g.anchor = { ...g.cam }
  }

  const meStats = getFighter(rtRef.current.state, ME)?.stats
  const isPractice = settings.mode === 'practice'
  const usingCamera = settings.useHand && !!stream && handStatus !== 'error'
  const heldW = hud?.me.held ? getWeapon(hud.me.held.weaponId) : null
  const oppIntent = hud?.opp.intent ? getWeapon(hud.opp.intent.weaponId) : null
  const oppHeld = hud?.opp.held ? getWeapon(hud.opp.held.weaponId) : null

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-50 select-none overflow-hidden bg-[#08080E] text-white"
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* Camera feed is never shown: it only feeds the hand tracker. */}
      {stream && <video ref={videoRef} className="pointer-events-none absolute h-px w-px opacity-0" playsInline muted />}

      <DuelScene rt={rtRef} onTick={tickRef} quality={quality} />
      <canvas ref={inkRef} className="pointer-events-none absolute inset-0" />

      {/* Hurt flash */}
      {hurtKey > 0 && (
        <div
          key={hurtKey}
          className="pointer-events-none absolute inset-0 z-10 animate-[dd-hurt_0.5s_ease-out_forwards]"
          style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(239,68,68,0.55) 100%)' }}
        />
      )}

      {/* Floating numbers */}
      <div className="pointer-events-none absolute inset-0 z-10">
        {floaters.map((f) => (
          <span
            key={f.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 animate-[dd-float_1.1s_ease-out_forwards] whitespace-nowrap font-display font-black"
            style={{ left: f.x, top: f.y, color: f.color, fontSize: f.size, textShadow: '0 0 12px rgba(0,0,0,0.9), 0 2px 0 rgba(0,0,0,0.6)' }}
          >
            {f.text}
          </span>
        ))}
      </div>

      {hud && (
        <>
          {/* ── Top HUD ── */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
            <div className="flex items-center gap-2">
              <button
                onClick={onExit}
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/50 text-sm backdrop-blur-md transition hover:border-accent-soft"
                aria-label="Thoát"
              >
                ✕
              </button>
              <FighterBar f={hud.opp} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {oppIntent && (
                <span className="flex items-center gap-1.5 rounded-full border border-accent-soft/50 bg-accent/30 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md">
                  ✍️ Đang vẽ: {oppIntent.emoji} {oppIntent.name}
                  <span className="h-1 w-10 overflow-hidden rounded-full bg-white/20">
                    <span className="block h-full bg-accent-soft" style={{ width: `${Math.min(100, hud.opp.intent ? hud.opp.intent.progress * 100 : 0)}%` }} />
                  </span>
                </span>
              )}
              {!oppIntent && oppHeld && (
                <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md">
                  {oppHeld.category === 'defense' ? '🛡️ Đang cầm' : '⚠️ Sắp dùng'}: {oppHeld.emoji} {oppHeld.name}
                </span>
              )}
              {hud.hazard && (
                <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md">
                  {HAZARDS[hud.hazard].emoji} {HAZARDS[hud.hazard].name}{' '}
                  <span className="font-mono text-white/60">{Math.ceil(hud.hazardLeft / 1000)}s</span>
                </span>
              )}
              {settings.useHand && stream && (
                <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] backdrop-blur-md">
                  {handStatus === 'loading' && '✋ Đang tải AI nhận diện tay…'}
                  {handStatus === 'ready' && (handSeen ? '✋ Đã thấy tay' : '✋ Đưa tay ra trước camera sau')}
                  {handStatus === 'error' && '✋ Không tải được AI tay — chơi bằng cảm ứng'}
                </span>
              )}
              {settings.useGyro && gyroActive && (
                <button onClick={recenter} onPointerDown={(e) => e.stopPropagation()} className="pointer-events-auto rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] backdrop-blur-md">
                  🧭 Nhìn thẳng lại
                </button>
              )}
              {settings.useGyro && !gyroActive && (
                <button onClick={askGyroPermission} onPointerDown={(e) => e.stopPropagation()} className="pointer-events-auto rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] text-white/70 backdrop-blur-md">
                  🧭 Bật con quay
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
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/25">
              <div key={hud.countdown} className="animate-pop-in font-display text-8xl font-bold text-accent-soft drop-shadow-[0_0_30px_rgba(124,58,237,0.9)]">
                {hud.countdown}
              </div>
              <div className="mt-4 max-w-xs text-center text-sm text-white/85">
                {usingCamera
                  ? '☝️ Giơ ngón trỏ để vẽ bùa · ✊ nắm tay để cầm món đồ · dùng nó như đồ thật!'
                  : '✍️ Vẽ hình trên lá bài để triệu hồi · rồi chạm-kéo để dùng món đồ'}
              </div>
            </div>
          )}

          {/* ── Toasts ── */}
          <div className="pointer-events-none absolute inset-x-0 top-[40%] z-20 flex flex-col items-center gap-1.5 px-4">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`animate-msg-in rounded-full border px-3 py-1.5 text-center text-xs font-semibold backdrop-blur-md ${
                  t.tone === 'good' ? 'border-accent-soft/60 bg-accent/40' : t.tone === 'bad' ? 'border-white/20 bg-black/70 text-white/90' : 'border-white/15 bg-black/55'
                }`}
              >
                {t.text}
              </div>
            ))}
          </div>

          {/* ── Mouth zone for food ── */}
          {heldW?.use === 'eat' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex h-[20%] items-start justify-center border-t-2 border-dashed border-green-400/60 bg-gradient-to-t from-green-500/25 to-transparent pt-2">
              <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-semibold">
                👄 Đưa xuống đây & giữ {hud.eatProgress > 0 && <span className="font-mono">{Math.round(hud.eatProgress * 100)}%</span>}
              </span>
            </div>
          )}

          {/* ── Bottom HUD: held weapon, HP, cards ── */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 pt-3" style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}>
            <div className="mx-auto max-w-md">
              {heldW && hud.me.held && (
                <div className="mb-2 flex items-center gap-2 rounded-2xl border border-accent-soft/50 bg-black/60 px-3 py-2 backdrop-blur-md">
                  <span className="text-2xl">{heldW.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-display text-xs font-bold">{heldW.name}</span>
                      <span className="shrink-0 font-mono text-[10px] text-white/60">
                        {heldW.use === 'gun' && `${hud.me.held.ammo} phát`}
                        {heldW.use === 'beam' && `${(hud.me.held.ammo / 1000).toFixed(1)}s`}
                        {heldW.use === 'shield' && `${hud.me.held.charges} lần đỡ`}
                        {heldW.use === 'bow' && hud.bowCharge > 0 && `kéo ${Math.round(hud.bowCharge * 100)}%`}
                      </span>
                    </div>
                    <div className="text-[10px] leading-tight text-white/70">{heldW.howTo}</div>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-accent-soft" style={{ width: `${(hud.me.held.left / hud.me.held.total) * 100}%` }} />
                    </div>
                  </div>
                  <button
                    onClick={dropWeapon}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="pointer-events-auto shrink-0 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold"
                  >
                    Bỏ ✋
                  </button>
                </div>
              )}
              <FighterBar f={hud.me} mine />
              <div key={cardsShake} className={`relative mt-2 grid grid-cols-4 gap-1.5 ${cardsShake ? 'animate-[dd-shake_0.4s_ease-in-out]' : ''}`}>
                {hud.me.cards.map((card, i) => (
                  <Card key={i} weaponId={card.weaponId} ready={card.ready && !hud.me.stun} />
                ))}
                {hud.me.stun && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50 text-sm font-bold backdrop-blur-[2px]">💫 Choáng!</div>
                )}
              </div>
              <p className="mt-1 text-center text-[10px] text-white/55">
                {heldW
                  ? usingCamera
                    ? '☝️ Giơ ngón trỏ để vẽ món mới (thay món đang cầm)'
                    : 'Bấm “Bỏ” để vẽ món khác'
                  : usingCamera
                    ? '☝️ Ngón trỏ = vẽ · ✋ xòe tay = nhấc bút'
                    : '✍️ Vẽ lên màn hình'}
              </p>
            </div>
          </div>
        </>
      )}

      {/* ── Popup ad distraction ── */}
      {ad && (
        <div className="absolute inset-x-6 top-[30%] z-30 rounded-2xl border-4 border-yellow-300 bg-gradient-to-br from-red-600 to-orange-500 p-4 text-center shadow-2xl" onPointerDown={(e) => e.stopPropagation()}>
          <button
            onClick={() => { setAd(null); sfx.splat() }}
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full bg-black/40 text-[10px] ${['left-1 top-1', 'right-1 top-1', 'bottom-1 left-1', 'bottom-1 right-1'][ad.corner]}`}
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
        <div className="absolute inset-x-3 top-3 z-30 animate-panel-in rounded-3xl border border-white/15 bg-[#1c1c28]/95 p-4 shadow-2xl backdrop-blur-xl" onPointerDown={(e) => e.stopPropagation()}>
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
              👩 &quot;Con đang làm gì đó?&quot; — 🫵 &quot;Con đang đấu phép mẹ ơi!&quot; <span className="text-white/50">(chạm để cúp)</span>
            </button>
          )}
        </div>
      )}

      {/* ── Result ── */}
      {result && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm" onPointerDown={(e) => e.stopPropagation()}>
          <div className="w-full max-w-sm animate-pop-in rounded-3xl border border-accent-soft/40 bg-[#0F0F1A]/95 p-6 text-center shadow-[0_0_60px_rgba(124,58,237,0.35)]">
            <div className="text-6xl">{result === 'win' ? '🏆' : '💀'}</div>
            <h2 className="mt-2 font-display text-2xl font-bold">{result === 'win' ? 'CHIẾN THẮNG!' : 'THUA RỒI…'}</h2>
            <p className="mt-1 text-sm text-white/60">
              {result === 'win' ? (isPractice ? 'Bù nhìn đã gục ngã 🎃' : `Bạn đã hạ ${hud?.opp.name}`) : `${hud?.opp.name} quá mạnh — thử lại nhé!`}
            </p>
            {meStats && (
              <div className="mt-4 grid grid-cols-2 gap-2 text-left">
                <Stat label="Món đã vẽ" value={meStats.casts} />
                <Stat label="Vẽ hỏng" value={meStats.fizzles} />
                <Stat label="Sát thương" value={meStats.damageDealt} />
                <Stat label="Đỡ được" value={meStats.blocks} />
                <Stat label="Phản đòn" value={meStats.reflects} />
                <Stat label="Nét đẹp TB" value={`${meStats.casts ? Math.round((meStats.qualitySum / meStats.casts) * 100) : 0}%`} />
              </div>
            )}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button onClick={onExit} className="rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold">Về sảnh</button>
              <button onClick={onRematch} className="rounded-xl bg-accent py-2.5 text-sm font-bold shadow-[0_0_24px_rgba(124,58,237,0.6)]">Chơi lại ⚔️</button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes dd-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px) rotate(-1deg)}40%{transform:translateX(7px) rotate(1deg)}60%{transform:translateX(-5px)}80%{transform:translateX(4px)}}
        @keyframes dd-float{0%{opacity:0;transform:translate(-50%,-30%) scale(0.6)}15%{opacity:1;transform:translate(-50%,-60%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-180%) scale(1)}}
        @keyframes dd-hurt{0%{opacity:1}100%{opacity:0}}
      `}</style>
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

function Card({ weaponId, ready }: { weaponId: string; ready: boolean }) {
  const w = getWeapon(weaponId)
  return (
    <div
      className={`relative flex flex-col items-center rounded-2xl border px-1 pb-1 pt-1 backdrop-blur-md transition-all duration-300 ${
        ready ? 'animate-pop-in border-accent-soft/40 bg-black/55 shadow-[0_0_18px_rgba(124,58,237,0.25)]' : 'border-white/10 bg-black/40'
      }`}
    >
      <span className="absolute left-1 top-1 text-[9px]" title={CATEGORY_LABEL[w.category]}>
        {CATEGORY_ICON[w.category]}
      </span>
      {ready ? (
        <GlyphPreview glyph={w.glyph} className="h-11 w-11" />
      ) : (
        <div className="flex h-11 w-11 items-center justify-center">
          <span className="animate-spin text-xl">🎰</span>
        </div>
      )}
      <span className={`text-lg leading-none ${ready ? '' : 'opacity-40'}`}>{w.emoji}</span>
      <span className="mt-0.5 line-clamp-1 text-center text-[9px] font-semibold leading-tight">{w.name}</span>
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
