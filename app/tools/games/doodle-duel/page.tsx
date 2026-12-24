'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ToolShell } from '@/components/tool-shell'
import { LandscapeHint } from '@/components/games/doodle-duel/landscape-hint'
import { AchievementBoard } from '@/components/games/doodle-duel/achievement-board'
import { PlayerCardButton } from '@/components/games/doodle-duel/player-card'
import { GlovePicker } from '@/components/games/doodle-duel/glove-picker'
import { SeasonEvent, eventDaysLeft, eventFor } from '@/lib/games/doodle-duel/events'
import { PROFILE_KEY, Profile, emptyProfile, parseProfile } from '@/lib/games/doodle-duel/achievements'
import { AIM_KEY, DRILL_KEY, DRILL_MS, DrillKind, DrillRecord, emptyDrillRecord, parseDrillRecord, recordAim, recordDrill } from '@/lib/games/doodle-duel/drill'
import type { BattleMode, BattleSettings, BossMatchSession, DailyMatchSession, DrillSession, HandSensitivity, NetSession, TowerFloorSession } from '@/components/games/doodle-duel/battle'
import { DailyCard } from '@/components/games/doodle-duel/daily-card'
import { RankCard } from '@/components/games/doodle-duel/rank-card'
import { QuestBoard } from '@/components/games/doodle-duel/quest-board'
import { StreakCard } from '@/components/games/doodle-duel/streak-card'
import { PRACTICE_DECK_MAX, PracticeDeck } from '@/components/games/doodle-duel/practice-deck'
import { QUESTS_KEY, QuestState, emptyQuests, parseQuests } from '@/lib/games/doodle-duel/quests'
import { BossCards } from '@/components/games/doodle-duel/boss-cards'
import { BOSS_BY_ID, BOSS_KEY, BossId, BossRecords, nightmareBoss, nightmareUnlocked, parseBossRecords, recordBoss } from '@/lib/games/doodle-duel/boss'
import {
  RUSH_BOSS_HP,
  RUSH_KEY,
  RUSH_ORDER,
  RushRecord,
  RushRun,
  emptyRushRecord,
  isRushCleared,
  newRush,
  parseRushRecord,
  recordRush,
  rushBoss,
  rushWin,
} from '@/lib/games/doodle-duel/boss-rush'
import { RANK_KEY, RankState, emptyRank, isRankedMode, parseRank } from '@/lib/games/doodle-duel/rank'
import { ARENAS, ArenaChoice, isArenaChoice } from '@/lib/games/doodle-duel/arenas'
import { TUTORIAL_DONE_KEY } from '@/lib/games/doodle-duel/tutorial'
import { DAILY_KEY, DailyRecords, MUTATOR_BY_ID, dailyChallenge, dailySetup, dailyStreak, dateKey, parseDaily, recordDaily } from '@/lib/games/doodle-duel/daily'
import { PerkId, TOWER_BEST_KEY, TOWER_FLOORS, TowerRun, applyPerk, clearFloor, isTowerCleared, modsFor, newRun, perkChoices, readBest } from '@/lib/games/doodle-duel/tower'
import { OnlinePanel, isLocalNet, useOnlineRoom } from '@/components/games/doodle-duel/online-room'
import { GuestStart, HostMatch, PartyPanel, usePartyRoom } from '@/components/games/doodle-duel/party-room'
import { roomIsLegacy, roomStartCheck } from '@/lib/games/doodle-duel/party-room'
import { NET_CAPS_PARTY } from '@/lib/games/doodle-duel/netcode'
import type { PlayerCard } from '@/lib/games/doodle-duel/netcode'
import { CameraOption, LensChoice, openHandCamera, probeCameras, rememberUltra } from '@/components/games/doodle-duel/camera'
import { cameraDisplayName } from '@/lib/games/doodle-duel/lens-pick'
import { DIFFICULTIES, DIFFICULTY_ORDER } from '@/lib/games/doodle-duel/bot'
import { DEFAULT_GLOVE, GLOVES, GloveId, getGlove, isGloveId } from '@/lib/games/doodle-duel/gloves'
import { HAZARDS, HAZARD_IDS, HazardId, enabledHazards, parseHazardsOff, setHazardsMaster } from '@/lib/games/doodle-duel/hazards'
import { playWeapon, setMuted, setSfxVolume, sfx } from '@/lib/games/doodle-duel/sfx'
import { parseSfxVolume, volumeLabel } from '@/lib/games/doodle-duel/sound-preview'
import { HAND_SCALE_DEFAULT, HAND_SCALE_MAX, HAND_SCALE_MIN, HAND_SCALE_STEP, handScaleLabel, parseHandScale } from '@/lib/games/doodle-duel/hand-size'
import { Codex } from '@/components/games/doodle-duel/codex'
import type { GlyphId } from '@/lib/games/doodle-duel/glyphs'
import { CollapseHeader } from '@/components/games/doodle-duel/lobby-nav'
import {
  COLLAPSE_KEY,
  CollapsibleId,
  DEFAULT_OPEN,
  LobbySectionId,
  OpenState,
  collapsibleFor,
  isReturningPlayer,
  parseOpenState,
  playChipLabel,
  playKind,
  sectionAnchor,
  winRateLabel,
} from '@/lib/games/doodle-duel/lobby-nav'
import { QuickSection, QuickSetupSheet } from '@/components/games/doodle-duel/quick-setup-sheet'
import { HazardSettingsButton } from '@/components/games/doodle-duel/hazard-settings'
import { TAP } from '@/components/games/doodle-duel/ui'
import { UI_SFX_AREA, useLobbySfx } from '@/components/games/doodle-duel/use-ui-sfx'
import { setHapticsEnabled } from '@/lib/games/doodle-duel/haptics'
import { WEAPONS } from '@/lib/games/doodle-duel/weapons'
import type { QuickSettings } from '@/lib/games/doodle-duel/quick-settings'
import type { GraphicsChoice } from '@/lib/games/doodle-duel/renderer-choice'

// three.js + camera + MediaPipe only exist client-side.
const Battle = dynamic(() => import('@/components/games/doodle-duel/battle').then((m) => m.Battle), {
  ssr: false,
  // Shown for the moment between tapping VÀO TRẬN and the duel screen's own loader.
  loading: () => (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#08080E] text-sm text-white/80" role="status">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-accent-soft/30 border-t-accent-soft motion-reduce:animate-none" aria-hidden />
      Đang vào trận…
    </div>
  ),
})

// 📷 Kiểm tra camera: opens the camera + hand-tracking AI, so client-only and on demand.
const CameraCheck = dynamic(() => import('@/components/games/doodle-duel/camera-check').then((m) => m.CameraCheck), { ssr: false })

// Rarely-opened or below-the-fold screens: split out of the lobby's first load.
// Release notes (the changelog is large) sit at the very bottom; the update popup waits a few seconds anyway.
const WhatsNew = dynamic(() => import('@/components/games/doodle-duel/whats-new').then((m) => m.WhatsNew), { ssr: false })
const UpdatePopup = dynamic(() => import('@/components/games/doodle-duel/update-popup').then((m) => m.UpdatePopup), { ssr: false })
const StatsPanel = dynamic(() => import('@/components/games/doodle-duel/stats-panel').then((m) => m.StatsPanel), { ssr: false })
const GlyphTrainer = dynamic(() => import('@/components/games/doodle-duel/glyph-trainer').then((m) => m.GlyphTrainer), { ssr: false })
const PerkPick = dynamic(() => import('@/components/games/doodle-duel/tower-screens').then((m) => m.PerkPick), { ssr: false })
const TowerEnd = dynamic(() => import('@/components/games/doodle-duel/tower-screens').then((m) => m.TowerEnd), { ssr: false })

const SETTINGS_KEY = 'doodle-duel-settings-v2'

type InputMode = 'camera' | 'touch'

interface LobbySettings {
  mode: BattleMode
  input: InputMode
  /** Master switch for weather & distractions. */
  hazards: boolean
  /** Hazards switched off one by one in "Tuỳ chỉnh…" (missing in older saves = none). */
  hazardsOff: HazardId[]
  gyro: boolean
  sound: boolean
  music: boolean
  /** Âm lượng hiệu ứng 0..1 (missing in older saves = 1). */
  sfxVolume?: number
  glove: GloveId
  lens: LensChoice
  sensitivity: HandSensitivity
  /** A specific camera the player picked (deviceId), or null for automatic. */
  cameraId: string | null
  /** Name shown to friends in online matches. */
  name: string
  arena: ArenaChoice
  /** Luyện tập: weapons to deal (empty = random). */
  practiceDeck: string[]
  /** The on-screen hand is a left hand. */
  leftHanded: boolean
  /** 🎁 Hộp Quà Bí Ẩn in matches. */
  gifts: boolean
  /** 📳 Rung on hits / blocks / the result. */
  haptics: boolean
  /** ✋ Cỡ bàn tay (missing in older saves = default). */
  handScale?: number
  /** 👀 Phòng bạn bè: see opponents' drawings live (missing = on). */
  inkLive?: boolean
  /** 🎨 Đồ hoạ: Mới / Cũ (missing = Mới), changed from the ⏸ menu. */
  graphics?: GraphicsChoice
  /** 📊 Bảng FPS in matches (missing = off), changed from the ⏸ menu. */
  showFps?: boolean
  /** 💬 Hướng dẫn: magic-smoke hints in matches (missing = on), changed from the ⏸ menu. */
  hints?: boolean
}

const DEFAULTS: LobbySettings = {
  mode: 'normal',
  input: 'camera',
  hazards: true,
  hazardsOff: [],
  gyro: false,
  sound: true,
  music: true,
  sfxVolume: 1,
  handScale: HAND_SCALE_DEFAULT,
  glove: DEFAULT_GLOVE,
  lens: 'normal',
  sensitivity: 'mid',
  cameraId: null,
  name: '',
  arena: 'random',
  practiceDeck: [],
  leftHanded: false,
  gifts: true,
  haptics: true,
}

/** Jump-bar targets: clear the sticky header + chip bar, no focus ring when focused by a jump. */
const ANCHOR = 'scroll-mt-32 outline-none'

/** Keyboard focus ring + press feedback shared by every lobby control. */
const FOCUS = `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background ${TAP}`

/** Picked / idle look of the big selectable lobby cards. */
const CARD_ON = 'border-accent bg-accent/15 shadow-[0_0_24px_rgba(124,58,237,0.3)]'
const CARD_OFF = 'border-border bg-surface hover:border-accent/40'

/** The big start button (every variant). */
// Phone held sideways (short landscape): the start button sits beside the chips, one slim row.
const CTA = `min-h-[52px] w-full rounded-2xl bg-accent px-3 py-3 font-display text-base font-bold leading-tight text-white shadow-[0_0_30px_rgba(124,58,237,0.55)] transition active:scale-[0.98] disabled:opacity-60 motion-reduce:active:scale-100 [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:w-[44%] [@media(orientation:landscape)_and_(max-height:500px)]:shrink-0 [@media(orientation:landscape)_and_(max-height:500px)]:py-2 [@media(orientation:landscape)_and_(max-height:500px)]:text-sm ${FOCUS}`

const SENSITIVITY_LABEL: Record<HandSensitivity, string> = { low: 'Thấp', mid: 'Vừa', high: 'Cao' }

/** Battle settings plus the lobby's SFX volume (the battle screen reads it when wired). */
type SessionSettings = BattleSettings & { sfxVolume?: number }

interface Session {
  key: number
  settings: SessionSettings
  stream: MediaStream | null
  mirrored: boolean
  net: NetSession | null
  tower?: TowerFloorSession | null
  daily?: DailyMatchSession | null
  boss?: BossMatchSession | null
  tutorial?: boolean
  drill?: DrillSession | null
}

/** Camera + sensors opened from a tap, ready to start a match with. */
interface Prepared {
  stream: MediaStream | null
  mirrored: boolean
  lens: LensChoice
  notice: string | null
  gyro: boolean
}

interface DeviceOrientationEventiOS {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export default function DoodleDuelPage() {
  const [s, setS] = useState<LobbySettings>(DEFAULTS)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile>(emptyProfile)
  const [rank, setRank] = useState<RankState>(emptyRank)
  const [quests, setQuests] = useState<QuestState | null>(null)
  const [statsOpen, setStatsOpen] = useState(false)
  const gloveLocked = (id: GloveId) => {
    const need = getGlove(id).unlock
    return !!need && !profile.unlocked.includes(need)
  }
  /** Quick settings changed in the ⏸ menu this session — a rematch keeps them. */
  const liveQuickRef = useRef<Partial<QuickSettings>>({})
  // Back in the lobby after a match: pick up new stats / unlocks.
  useEffect(() => {
    if (session) return
    liveQuickRef.current = {}
    try {
      setProfile(parseProfile(localStorage.getItem(PROFILE_KEY)))
      setRank(parseRank(localStorage.getItem(RANK_KEY)))
      setQuests(parseQuests(localStorage.getItem(QUESTS_KEY), dateKey(new Date())))
    } catch {
      setQuests(emptyQuests(dateKey(new Date())))
      /* storage off */
    }
  }, [session])
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cameras, setCameras] = useState<CameraOption[] | null>(null)
  const [probing, setProbing] = useState(false)

  const findCameras = async () => {
    setProbing(true)
    try {
      setCameras(await probeCameras())
    } catch {
      setCameras([])
    }
    setProbing(false)
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      if (raw) {
        const saved = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<LobbySettings>) }
        const practiceDeck = Array.isArray(saved.practiceDeck)
          ? saved.practiceDeck.filter((id): id is string => typeof id === 'string' && WEAPONS.some((w) => w.id === id)).slice(0, PRACTICE_DECK_MAX)
          : []
        setS({ ...saved, practiceDeck, hazards: saved.hazards !== false, hazardsOff: parseHazardsOff(saved.hazardsOff), sfxVolume: parseSfxVolume(saved.sfxVolume), handScale: parseHandScale(saved.handScale), glove: isGloveId(saved.glove) ? saved.glove : DEFAULT_GLOVE, arena: isArenaChoice(saved.arena) ? saved.arena : 'random' })
      }
      else if (!window.matchMedia('(pointer: coarse)').matches) setS({ ...DEFAULTS, input: 'touch' })
    } catch {
      /* ignore bad saved settings */
    }
  }, [])

  // Keep the shared sound player in step with the lobby settings (codex previews, battle).
  useEffect(() => {
    setMuted(!s.sound)
    setSfxVolume(parseSfxVolume(s.sfxVolume))
  }, [s.sound, s.sfxVolume])

  // Lobby taps: tick / toggle / whoosh / bonk (+ a tiny Rung buzz on the ones that matter).
  useLobbySfx()
  useEffect(() => setHapticsEnabled(s.haptics !== false), [s.haptics])

  const update = (patch: Partial<LobbySettings>) => {
    setS((prev) => {
      const next = { ...prev, ...patch }
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
      return next
    })
  }

  const stopStream = (stream: MediaStream | null) => stream?.getTracks().forEach((t) => t.stop())

  /**
   * `forceCamera`: an AR-only online room opens the camera even when the lobby is set to touch.
   * `forceGyro`: the friends' room aims by turning the phone — ask for the motion sensor too.
   */
  const prepare = async (forceCamera = false, forceGyro = false): Promise<Prepared> => {
    sfx.unlock()
    setError(null)
    setStarting(true)
    // iOS only grants motion sensors from inside a tap — ask before any other await.
    let gyro = s.gyro || forceGyro
    if (gyro) {
      const DOE = typeof DeviceOrientationEvent !== 'undefined' ? (DeviceOrientationEvent as unknown as DeviceOrientationEventiOS) : null
      if (DOE && typeof DOE.requestPermission === 'function') {
        const res = await DOE.requestPermission().catch(() => 'denied' as const)
        if (res !== 'granted') gyro = false
      }
    }
    let stream: MediaStream | null = null
    let mirrored = false
    let lens: LensChoice = 'normal'
    let notice: string | null = null
    if (s.input === 'camera' || forceCamera) {
      try {
        const cam = await openHandCamera({ lens: s.lens, cameraId: s.cameraId })
        stream = cam.stream
        mirrored = cam.mirrored
        lens = cam.lens
        notice = cam.note
      } catch {
        setError(
          forceCamera
            ? 'Không mở được camera (chưa cấp quyền hoặc máy không có camera) — phòng bạn bè bắt buộc vẽ bằng cam AR nên chưa vào trận được. Cấp quyền camera trong cài đặt trình duyệt rồi thử lại.'
            : 'Không mở được camera (chưa cấp quyền hoặc máy không có camera) — vào trận với chế độ cảm ứng.'
        )
        stream = null
      }
    }
    setStarting(false)
    return { stream, mirrored, lens, notice, gyro }
  }

  const launch = (p: Prepared, net: NetSession | null) => {
    setSession({
      key: Date.now(),
      stream: p.stream,
      mirrored: p.mirrored,
      net,
      settings: {
        mode: s.mode,
        hazards: net ? net.hazards : s.hazards,
        hazardsOff: s.hazardsOff,
        useHand: !!p.stream,
        useGyro: p.gyro,
        sound: s.sound,
        music: s.music !== false,
        sfxVolume: parseSfxVolume(s.sfxVolume),
        handScale: parseHandScale(s.handScale),
        glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove,
        arena: s.arena,
        lens: p.lens,
        sensitivity: s.sensitivity,
        notice: p.notice,
        leftHanded: s.leftHanded,
        haptics: s.haptics !== false,
        gifts: s.gifts !== false,
        practiceDeck: !net && s.mode === 'practice' ? s.practiceDeck : undefined,
        inkLive: s.inkLive !== false,
        graphics: s.graphics,
        showFps: s.showFps === true,
        hints: s.hints !== false,
      },
    })
  }

  const start = async () => launch(await prepare(), null)

  // ── Lobby navigation: remembered open/closed lists + jump bar ──
  const [openLists, setOpenLists] = useState<OpenState>(DEFAULT_OPEN)
  useEffect(() => {
    try {
      setOpenLists(parseOpenState(localStorage.getItem(COLLAPSE_KEY)))
    } catch {
      /* storage off */
    }
  }, [])
  const setListOpen = (id: CollapsibleId, open: boolean) => {
    setOpenLists((prev) => {
      const next = { ...prev, [id]: open }
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next))
      } catch {
        /* storage off */
      }
      return next
    })
  }
  const jumpTo = (id: LobbySectionId) => {
    const list = collapsibleFor(id)
    if (list) setListOpen(list, true)
    // Wait a frame so a list that was just opened has its height.
    window.requestAnimationFrame(() => {
      const el = document.getElementById(sectionAnchor(id))
      if (!el) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
      el.focus({ preventScroll: true })
    })
  }

  // ── Start bar quick setup (opponent / arena / controls without scrolling) ──
  const [quick, setQuick] = useState<QuickSection | null>(null)
  const [camCheck, setCamCheck] = useState(false)
  const closeQuick = useCallback(() => setQuick(null), [])
  // The fixed start bar grows with its chips / an error line: pad the page by its real height.
  const [startBarH, setStartBarH] = useState(152)
  const startBarObs = useRef<ResizeObserver | null>(null)
  const startBarRef = useCallback((el: HTMLDivElement | null) => {
    startBarObs.current?.disconnect()
    startBarObs.current = null
    if (!el) return
    setStartBarH(el.offsetHeight)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setStartBarH(el.offsetHeight))
    ro.observe(el)
    startBarObs.current = ro
  }, [])

  // ── Sự kiện mùa ──
  const [season, setSeason] = useState<SeasonEvent | null>(null)
  useEffect(() => setSeason(eventFor(new Date())), [])
  const startEvent = async (e: SeasonEvent) => {
    const p = await prepare()
    setSession({
      key: Date.now(),
      stream: p.stream,
      mirrored: p.mirrored,
      net: null,
      settings: {
        mode: s.mode === 'practice' ? 'normal' : s.mode,
        hazards: s.hazards || e.hazards,
        hazardsOff: s.hazardsOff,
        useHand: !!p.stream,
        useGyro: p.gyro,
        sound: s.sound,
        music: s.music !== false,
        sfxVolume: parseSfxVolume(s.sfxVolume),
        handScale: parseHandScale(s.handScale),
        glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove,
        arena: e.arena,
        lens: p.lens,
        sensitivity: s.sensitivity,
        notice: p.notice,
        leftHanded: s.leftHanded,
        haptics: s.haptics !== false,
        gifts: s.gifts !== false,
        rules: e.rules,
      },
    })
  }

  // ── Leo Tháp ──
  const [towerMode, setTowerMode] = useState(false)
  const [run, setRun] = useState<TowerRun | null>(null)
  const [towerScreen, setTowerScreen] = useState<{ kind: 'perk'; choices: PerkId[] } | { kind: 'end'; won: boolean } | null>(null)
  const [towerBest, setTowerBest] = useState(0)
  const towerPreparedRef = useRef<Prepared | null>(null)
  useEffect(() => setTowerBest(readBest(localStorage.getItem(TOWER_BEST_KEY))), [])
  const saveBest = (cleared: number) => {
    const best = Math.max(readBest(localStorage.getItem(TOWER_BEST_KEY)), cleared)
    localStorage.setItem(TOWER_BEST_KEY, String(best))
    setTowerBest(best)
  }
  const endTower = (r: TowerRun, won: boolean) => {
    saveBest(r.floor)
    stopStream(towerPreparedRef.current?.stream ?? null)
    towerPreparedRef.current = null
    setSession(null)
    setRun(r)
    setTowerScreen({ kind: 'end', won })
  }
  const launchFloor = (p: Prepared, r: TowerRun) => {
    const floor = TOWER_FLOORS[r.floor]
    setRun(r)
    setTowerScreen(null)
    setSession({
      key: Date.now(),
      stream: p.stream,
      mirrored: p.mirrored,
      net: null,
      tower: {
        floor: r.floor,
        floors: TOWER_FLOORS.length,
        title: floor.title,
        hp: r.hp,
        maxHp: r.maxHp,
        mods: modsFor(r.perks),
        botHpMul: floor.hpMul,
        onWin: (hpLeft) => {
          const next = clearFloor(r, hpLeft)
          if (isTowerCleared(next)) endTower(next, true)
          else {
            saveBest(next.floor)
            setSession(null)
            setRun(next)
            setTowerScreen({ kind: 'perk', choices: perkChoices(next) })
          }
        },
        onLose: () => endTower(r, false),
      },
      settings: {
        mode: floor.difficulty,
        hazards: s.hazards,
        hazardsOff: s.hazardsOff,
        useHand: !!p.stream,
        useGyro: p.gyro,
        sound: s.sound,
        music: s.music !== false,
        sfxVolume: parseSfxVolume(s.sfxVolume),
        handScale: parseHandScale(s.handScale),
        glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove,
        arena: s.arena,
        lens: p.lens,
        sensitivity: s.sensitivity,
        notice: r.floor === 0 ? p.notice : null,
        leftHanded: s.leftHanded,
        haptics: s.haptics !== false,
        gifts: s.gifts !== false,
      },
    })
  }
  const startTower = async () => {
    const p = await prepare()
    towerPreparedRef.current = p
    launchFloor(p, newRun((Math.random() * 0x7fffffff) | 0))
  }
  const pickPerk = (id: PerkId) => {
    if (!run) return
    const p = towerPreparedRef.current ?? { stream: null, mirrored: false, lens: 'normal' as LensChoice, notice: null, gyro: false }
    launchFloor(p, applyPerk(run, id))
  }
  const quitTower = () => {
    stopStream(towerPreparedRef.current?.stream ?? null)
    towerPreparedRef.current = null
    setRun(null)
    setTowerScreen(null)
  }

  // ── Hướng dẫn chơi ──
  const [tutorialDone, setTutorialDone] = useState(true)
  useEffect(() => {
    if (session) return
    try {
      setTutorialDone(localStorage.getItem(TUTORIAL_DONE_KEY) === '1')
    } catch {
      /* storage off */
    }
  }, [session])
  const startTutorial = async () => {
    const p = await prepare()
    setSession({
      key: Date.now(),
      stream: p.stream,
      mirrored: p.mirrored,
      net: null,
      tutorial: true,
      settings: {
        mode: 'practice',
        hazards: false,
        useHand: !!p.stream,
        useGyro: p.gyro,
        sound: s.sound,
        music: s.music !== false,
        sfxVolume: parseSfxVolume(s.sfxVolume),
        handScale: parseHandScale(s.handScale),
        glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove,
        arena: s.arena,
        lens: p.lens,
        sensitivity: s.sensitivity,
        notice: p.notice,
        leftHanded: s.leftHanded,
        haptics: s.haptics !== false,
        gifts: s.gifts !== false,
      },
    })
  }

  // ── Thử Thách Hôm Nay ──
  const [dailyMode, setDailyMode] = useState(false)
  const [today, setToday] = useState<string | null>(null)
  const [dailyRecs, setDailyRecs] = useState<DailyRecords>({})
  useEffect(() => {
    setToday(dateKey(new Date()))
    try {
      setDailyRecs(parseDaily(localStorage.getItem(DAILY_KEY)))
    } catch {
      /* storage off */
    }
  }, [])
  const challenge = today ? dailyChallenge(today) : null
  const startDaily = async () => {
    if (!challenge) return
    const p = await prepare()
    const title = challenge.mutators.map((id) => `${MUTATOR_BY_ID[id].emoji} ${MUTATOR_BY_ID[id].name}`).join(' + ')
    setSession({
      key: Date.now(),
      stream: p.stream,
      mirrored: p.mirrored,
      net: null,
      daily: {
        title,
        seed: challenge.seed,
        setup: dailySetup(challenge),
        onFinish: (won, ms) => {
          try {
            const next = recordDaily(parseDaily(localStorage.getItem(DAILY_KEY)), challenge.key, won, ms)
            localStorage.setItem(DAILY_KEY, JSON.stringify(next))
            setDailyRecs(next)
          } catch {
            /* storage off */
          }
        },
      },
      settings: {
        mode: challenge.difficulty,
        hazards: s.hazards,
        hazardsOff: s.hazardsOff,
        useHand: !!p.stream,
        useGyro: p.gyro,
        sound: s.sound,
        music: s.music !== false,
        sfxVolume: parseSfxVolume(s.sfxVolume),
        handScale: parseHandScale(s.handScale),
        glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove,
        arena: s.arena,
        lens: p.lens,
        sensitivity: s.sensitivity,
        notice: p.notice,
        leftHanded: s.leftHanded,
        haptics: s.haptics !== false,
        gifts: s.gifts !== false,
      },
    })
  }

  // ── Đại Chiến Trùm ──
  const [rushMode, setRushMode] = useState(false)
  const [rushRec, setRushRec] = useState<RushRecord>(emptyRushRecord)
  const [rushEnd, setRushEnd] = useState<RushRun | null>(null)
  const rushPreparedRef = useRef<Prepared | null>(null)
  useEffect(() => {
    if (session) return
    try {
      setRushRec(parseRushRecord(localStorage.getItem(RUSH_KEY)))
    } catch {
      /* storage off */
    }
  }, [session])
  const endRush = (r: RushRun) => {
    try {
      const next = recordRush(parseRushRecord(localStorage.getItem(RUSH_KEY)), r)
      localStorage.setItem(RUSH_KEY, JSON.stringify(next))
      setRushRec(next)
    } catch {
      /* storage off */
    }
    stopStream(rushPreparedRef.current?.stream ?? null)
    rushPreparedRef.current = null
    setSession(null)
    setRushEnd(r)
  }
  const launchRush = (p: Prepared, r: RushRun) => {
    const spec = BOSS_BY_ID[rushBoss(r)]
    setSession({
      key: Date.now(),
      stream: p.stream,
      mirrored: p.mirrored,
      net: null,
      boss: {
        spec,
        onFinish: (won, ms, phase) => {
          try {
            const next = recordBoss(parseBossRecords(localStorage.getItem(BOSS_KEY)), spec.id, won, ms, phase)
            localStorage.setItem(BOSS_KEY, JSON.stringify(next))
          } catch {
            /* storage off */
          }
        },
        rush: {
          stage: r.stage,
          stages: RUSH_ORDER.length,
          hp: r.hp,
          maxHp: r.maxHp,
          bossHpMul: RUSH_BOSS_HP,
          onNext: (hpLeft, ms) => {
            const next = rushWin(r, hpLeft, ms)
            if (isRushCleared(next)) endRush(next)
            else launchRush(p, next)
          },
          onEnd: () => endRush(r),
        },
      },
      settings: {
        mode: spec.phases[0].brain,
        hazards: s.hazards,
        hazardsOff: s.hazardsOff,
        useHand: !!p.stream,
        useGyro: p.gyro,
        sound: s.sound,
        music: s.music !== false,
        sfxVolume: parseSfxVolume(s.sfxVolume),
        handScale: parseHandScale(s.handScale),
        glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove,
        arena: s.arena,
        lens: p.lens,
        sensitivity: s.sensitivity,
        notice: r.stage === 0 ? p.notice : null,
        leftHanded: s.leftHanded,
        haptics: s.haptics !== false,
        gifts: s.gifts !== false,
      },
    })
  }
  const startRush = async () => {
    const p = await prepare()
    rushPreparedRef.current = p
    setRushEnd(null)
    launchRush(p, newRush())
  }

  // ── Tập Đỡ Đòn ──
  // drillMode: which drill is picked on the lobby (false = none).
  const [drillMode, setDrillMode] = useState<DrillKind | false>(false)
  const [drillRec, setDrillRec] = useState<DrillRecord>(emptyDrillRecord)
  const [aimRec, setAimRec] = useState<DrillRecord>(emptyDrillRecord)
  useEffect(() => {
    if (session) return
    try {
      setDrillRec(parseDrillRecord(localStorage.getItem(DRILL_KEY)))
      setAimRec(parseDrillRecord(localStorage.getItem(AIM_KEY)))
    } catch {
      /* storage off */
    }
  }, [session])
  const startDrill = async (kind: DrillKind) => {
    const p = await prepare()
    const key = kind === 'aim' ? AIM_KEY : DRILL_KEY
    const best = (kind === 'aim' ? aimRec : drillRec).bestPoints
    setSession({
      key: Date.now(),
      stream: p.stream,
      mirrored: p.mirrored,
      net: null,
      drill: {
        kind,
        best,
        onFinish: (score, aim) => {
          try {
            const prev = parseDrillRecord(localStorage.getItem(key))
            const r = kind === 'aim' ? recordAim(prev, aim) : recordDrill(prev, score)
            localStorage.setItem(key, JSON.stringify(r.record))
            return r.newBest
          } catch {
            return false
          }
        },
      },
      settings: {
        mode: 'practice',
        hazards: false,
        useHand: !!p.stream,
        useGyro: p.gyro,
        sound: s.sound,
        music: s.music !== false,
        sfxVolume: parseSfxVolume(s.sfxVolume),
        handScale: parseHandScale(s.handScale),
        glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove,
        arena: s.arena,
        lens: p.lens,
        sensitivity: s.sensitivity,
        notice: p.notice,
        leftHanded: s.leftHanded,
        haptics: s.haptics !== false,
        gifts: false,
      },
    })
  }

  // ── Luyện Vẽ ──
  const [trainerOpen, setTrainerOpen] = useState(false)
  const [trainerGlyph, setTrainerGlyph] = useState<GlyphId | undefined>(undefined)

  // ── Đấu Trùm ──
  const [bossPick, setBossPick] = useState<BossId | null>(null)
  const [bossRecs, setBossRecs] = useState<BossRecords>({})
  useEffect(() => {
    if (session) return
    try {
      setBossRecs(parseBossRecords(localStorage.getItem(BOSS_KEY)))
    } catch {
      /* storage off */
    }
  }, [session])
  const [bossNm, setBossNm] = useState(false)
  const bossNmOn = !!bossPick && bossNm && nightmareUnlocked(bossRecs, bossPick)
  const startBoss = async () => {
    if (!bossPick) return
    const nm = bossNmOn
    const spec = nm ? nightmareBoss(BOSS_BY_ID[bossPick]) : BOSS_BY_ID[bossPick]
    const p = await prepare()
    setSession({
      key: Date.now(),
      stream: p.stream,
      mirrored: p.mirrored,
      net: null,
      boss: {
        spec,
        nightmare: nm,
        onFinish: (won, ms, phase) => {
          try {
            const next = recordBoss(parseBossRecords(localStorage.getItem(BOSS_KEY)), spec.id, won, ms, phase, nm)
            localStorage.setItem(BOSS_KEY, JSON.stringify(next))
          } catch {
            /* storage off */
          }
        },
      },
      settings: {
        mode: spec.phases[0].brain,
        hazards: s.hazards,
        hazardsOff: s.hazardsOff,
        useHand: !!p.stream,
        useGyro: p.gyro,
        sound: s.sound,
        music: s.music !== false,
        sfxVolume: parseSfxVolume(s.sfxVolume),
        handScale: parseHandScale(s.handScale),
        glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove,
        arena: s.arena,
        lens: p.lens,
        sensitivity: s.sensitivity,
        notice: p.notice,
        leftHanded: s.leftHanded,
        haptics: s.haptics !== false,
        gifts: s.gifts !== false,
      },
    })
  }

  // ── online ──
  const [online, setOnline] = useState(false)
  const [guestReady, setGuestReady] = useState(false)
  const [roomFromUrl, setRoomFromUrl] = useState<string | null>(null)
  const preparedRef = useRef<Prepared | null>(null)
  const me: PlayerCard = { name: s.name.trim() || 'Phù thuỷ', avatar: getGlove(s.glove).emoji, glove: gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove }
  /** This phone's camera wouldn't open (friends' rooms are AR-only). */
  const [arCamFailed, setArCamFailed] = useState(false)
  const sessionRef = useRef<Session | null>(null)
  sessionRef.current = session
  /**
   * Test-only (?net=local&legacy=1): the previous build's classic 1v1 room, kept so a same-browser
   * test can check that an older phone still plays a new host (and the other way round).
   */
  const [legacyUi, setLegacyUi] = useState(false)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    setLegacyUi(isLocalNet() && q.get('legacy') === '1')
  }, [])

  /** Guest: the host's start (or rematch) → this phone's session. */
  const guestNet = (g: GuestStart): NetSession => ({
    role: 'guest',
    link: g.link,
    seed: g.seed,
    hazards: g.hazards,
    me,
    rival: g.host,
    arOnly: g.arOnly,
    rivalCaps: g.hostCaps,
    party: g.party ? { start: g.party, links: [], broadcast: (m, o) => g.link.send(m, o) } : null,
  })
  /** Host: what startMatch handed back → this phone's session. */
  const hostNet = (m: HostMatch, seed: number): NetSession =>
    m.kind === 'legacy'
      ? { role: 'host', link: m.link, seed, hazards: s.hazards, me, rival: m.rival, arOnly: m.arOnly, rivalCaps: m.rivalCaps }
      : {
          role: 'host',
          link: m.group,
          seed,
          hazards: s.hazards,
          me,
          rival: m.start.players[1] ?? me,
          arOnly: true,
          rivalCaps: NET_CAPS_PARTY,
          party: { start: m.start, links: m.links, broadcast: m.broadcast },
        }
  const onPartyStart = (g: GuestStart) => {
    const cur = sessionRef.current
    if (cur?.net) {
      // Rematch: same camera, fresh match.
      setSession({ ...cur, key: Date.now(), net: guestNet(g), settings: { ...cur.settings, hazards: g.hazards, ...liveQuickRef.current } })
      return
    }
    const p = preparedRef.current
    if (p?.stream) {
      launch(p, guestNet(g))
      return
    }
    // Ready was pressed but the camera is gone (or never asked): open it now, the match waits for no one.
    void prepare(true, true).then((q) => {
      if (!q.stream) {
        setArCamFailed(true)
        return
      }
      preparedRef.current = q
      launch(q, guestNet(g))
    })
  }
  const party = usePartyRoom(me, onPartyStart)

  const hostStart = async () => {
    const room = party.room
    const h = room?.host
    if (!room || room.role !== 'host' || !h || !roomStartCheck(h).ok) return
    const p = await prepare(true, !roomIsLegacy(h))
    if (!p.stream) {
      // AR is mandatory: don't start a match this phone couldn't draw in.
      party.setHostCam(false)
      setArCamFailed(true)
      return
    }
    party.setHostCam(true)
    setArCamFailed(false)
    const seed = (Math.random() * 0x7fffffff) | 0
    const m = party.startMatch(seed, s.hazards, s.gifts !== false)
    if (!m) {
      stopStream(p.stream)
      return
    }
    launch(p, hostNet(m, seed))
  }
  const guestGetReady = async () => {
    const room = party.room
    const p = await prepare(true, !(room && room.hostCaps && !room.hostCaps.includes('party')))
    party.sendCam(!!p.stream)
    setArCamFailed(!p.stream)
    // No camera, no match: stay not-ready (the host sees why).
    if (!p.stream) return
    stopStream(preparedRef.current?.stream ?? null)
    preparedRef.current = p
    setGuestReady(true)
    party.sendReady()
  }

  // ── legacy (test-only) classic 1v1 room ──
  const legacyRoomRef = useRef<ReturnType<typeof useOnlineRoom>['room']>(null)
  const legacyNetFor = (seed: number, hazards: boolean, arOnly: boolean): NetSession | null => {
    const room = legacyRoomRef.current
    return room && room.rival ? { role: room.role, link: room.link, seed, hazards, me, rival: room.rival, arOnly, rivalCaps: room.rivalCaps } : null
  }
  const onLegacyHostStart = (seed: number, hazards: boolean, arOnly: boolean) => {
    setSession((cur) => {
      if (cur?.net) return { ...cur, key: Date.now(), net: { ...cur.net, seed, hazards, arOnly }, settings: { ...cur.settings, hazards } }
      return cur
    })
    if (!sessionRef.current) {
      const net = legacyNetFor(seed, hazards, arOnly)
      if (net) launch(preparedRef.current ?? { stream: null, mirrored: false, lens: 'normal', notice: null, gyro: false }, net)
    }
  }
  const legacyRoom = useOnlineRoom(me, onLegacyHostStart)
  legacyRoomRef.current = legacyRoom.room
  const legacyHostStart = async () => {
    const room = legacyRoom.room
    if (!room?.rival || !room.rivalReady) return
    const p = await prepare(room.arOnly)
    const seed = (Math.random() * 0x7fffffff) | 0
    room.link.send({ t: 'start', seed, hazards: s.hazards, arOnly: room.arOnly })
    const net = legacyNetFor(seed, s.hazards, room.arOnly)
    if (net) launch(p, net)
  }
  const legacyGetReady = async () => {
    const arOnly = !!legacyRoom.room?.arOnly
    const p = await prepare(arOnly)
    if (arOnly) legacyRoom.sendCam(!!p.stream)
    preparedRef.current = p
    setGuestReady(true)
    legacyRoom.sendReady()
  }

  const exit = useCallback(() => {
    setSession((cur) => {
      stopStream(cur?.stream ?? null)
      return null
    })
    setGuestReady(false)
    preparedRef.current = null
    towerPreparedRef.current = null
    setRun(null)
    setTowerScreen(null)
    party.resetAfterMatch()
    legacyRoom.resetReady()
  }, [party, legacyRoom])

  const partyRef = useRef(party)
  partyRef.current = party
  const rematch = useCallback(() => {
    const cur = sessionRef.current
    if (!cur) return
    const quick = liveQuickRef.current
    if (cur.net && cur.net.role === 'host') {
      // Host: a fresh match for every phone (same room, same seats).
      const seed = (Math.random() * 0x7fffffff) | 0
      if (cur.net.party || partyRef.current.room?.host) {
        const m = partyRef.current.startMatch(seed, cur.net.hazards, cur.settings.gifts !== false)
        if (!m) return
        setSession({ ...cur, key: Date.now(), net: { ...hostNet(m, seed), hazards: cur.net.hazards }, settings: { ...cur.settings, ...quick } })
        return
      }
      cur.net.link.send({ t: 'start', seed, hazards: cur.net.hazards, arOnly: !!cur.net.arOnly })
      setSession({ ...cur, key: Date.now(), net: { ...cur.net, seed }, settings: { ...cur.settings, ...quick } })
      return
    }
    setSession({ ...cur, key: Date.now(), settings: { ...cur.settings, ...quick } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ?room=CODE (from a friend's QR / link): open the online panel and join.
  const { join } = party
  const { join: legacyJoin } = legacyRoom
  // (The test-only legacy room joins once per page load: its old hook can't take a dev StrictMode
  // re-run, which would open a second link that its host turns away as "full".)
  const legacyJoinedRef = useRef(false)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const code = q.get('room')
    if (!code) return
    setOnline(true)
    setRoomFromUrl(code)
    if (isLocalNet() && q.get('legacy') === '1') {
      if (legacyJoinedRef.current) return
      legacyJoinedRef.current = true
      legacyJoin(code)
    } else join(code)
  }, [join, legacyJoin])

  /**
   * ⏸ menu: reopen the camera with the other lens mid-match (phones can't keep two cameras open,
   * so the old one is stopped first). If the new lens won't open, the previous one is reopened.
   */
  const switchLens = async (lens: LensChoice): Promise<{ lens: LensChoice; note: string | null } | null> => {
    const old = session?.stream ?? null
    // Only two lenses: the one in use is the other one.
    const prevLens: LensChoice = lens === 'ultra' ? 'normal' : 'ultra'
    stopStream(old)
    const open = (l: LensChoice) => openHandCamera({ lens: l, cameraId: l === 'ultra' && s.lens === 'ultra' ? s.cameraId : null })
    let cam: Awaited<ReturnType<typeof openHandCamera>> | null = null
    try {
      cam = await open(lens)
    } catch {
      cam = await open(prevLens).catch(() => null)
    }
    setSession((cur) => (cur ? { ...cur, stream: cam ? cam.stream : null, mirrored: cam ? cam.mirrored : cur.mirrored } : cur))
    if (!cam) return null
    update({ lens: cam.lens, cameraId: cam.lens === 'ultra' && s.lens === 'ultra' ? s.cameraId : null })
    return { lens: cam.lens, note: cam.lens !== lens ? cam.note ?? 'Máy không mở được ống góc rộng — đang dùng ống thường 1x.' : null }
  }

  // Release the camera if the user navigates away mid-battle.
  const streamRef = useRef<MediaStream | null>(null)
  streamRef.current = session?.stream ?? null
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), [])

  if (session) {
    return (
      <ToolShell name="Doodle Duel" icon="🪄" hideHeader fullBleed>
        <Battle
          key={session.key}
          settings={session.settings}
          stream={session.stream}
          mirrored={session.mirrored}
          onExit={exit}
          onRematch={rematch}
          net={session.net}
          tower={session.tower ?? null}
          daily={session.daily ?? null}
          boss={session.boss ?? null}
          tutorial={session.tutorial ?? false}
          drill={session.drill ?? null}
          onSettingsChange={(p) => {
            liveQuickRef.current = { ...liveQuickRef.current, ...p }
            update(p)
          }}
          onSwitchLens={switchLens}
        />
      </ToolShell>
    )
  }

  if (trainerOpen) {
    return (
      <ToolShell name="Doodle Duel" icon="🪄" description="Luyện Vẽ">
        <GlyphTrainer
          initialGlyph={trainerGlyph}
          onExit={() => {
            setTrainerOpen(false)
            setTrainerGlyph(undefined)
          }}
        />
      </ToolShell>
    )
  }

  if (towerScreen && run) {
    return (
      <ToolShell name="Doodle Duel" icon="🪄" description="Leo Tháp">
        {towerScreen.kind === 'perk' ? (
          <PerkPick run={run} choices={towerScreen.choices} onPick={pickPerk} onQuit={quitTower} />
        ) : (
          <TowerEnd
            run={run}
            won={towerScreen.won}
            best={towerBest}
            onLobby={quitTower}
            onAgain={() => {
              quitTower()
              void startTower()
            }}
          />
        )}
      </ToolShell>
    )
  }

  const wornGlove = getGlove(gloveLocked(s.glove) ? DEFAULT_GLOVE : s.glove)
  const pickedArena = ARENAS.find((a) => a.id === s.arena)
  const arenaLabel = pickedArena ? `${pickedArena.emoji} ${pickedArena.name}` : '🎲 Sân ngẫu nhiên'

  const modes: { id: BattleMode; avatar: string; name: string; label: string; style?: string }[] = [
    ...DIFFICULTY_ORDER.map((d) => ({ id: d, avatar: DIFFICULTIES[d].avatar, name: DIFFICULTIES[d].botName, label: DIFFICULTIES[d].label, style: DIFFICULTIES[d].style.title })),
    { id: 'practice', avatar: '🎃', name: 'Bù Nhìn Tập Đánh', label: 'Luyện tập' },
  ]
  /** Normal duel vs a bot: clears every special mode (boss, tower, daily…). */
  const pickMode = (id: BattleMode) => {
    update({ mode: id })
    setOnline(false)
    setTowerMode(false)
    setRushMode(false)
    setDrillMode(false)
    setDailyMode(false)
    setBossPick(null)
  }
  const kind = playKind({ online, boss: !!bossPick, daily: dailyMode && !!challenge, drill: drillMode, rush: rushMode, tower: towerMode })
  const duelPick = modes.find((m) => m.id === s.mode) ?? modes[1]
  const playChip = playChipLabel(kind, duelPick)
  const returning = isReturningPlayer(profile.matches, tutorialDone)

  return (
    <ToolShell name="Doodle Duel" icon="🪄" description="Vẽ Là Chiến — đấu phép góc nhìn thứ nhất bằng tay thật">
      {/* Bottom padding = the fixed start bar's measured height (it already includes the iPhone home indicator) + air. */}
      <div {...UI_SFX_AREA} className="space-y-6" style={{ paddingBottom: `calc(${startBarH}px + 1.5rem)` }}>
        <LandscapeHint />
        {/* Header: title + the two practice buttons (the tutorial is the obvious first step for a new player). */}
        <section className="relative overflow-hidden rounded-2xl border border-accent/30 bg-surface p-3">
          <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-accent/25 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-2xl">
              ✍️
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold leading-tight text-fg">
                Doodle Duel <span className="text-accent-soft">3D</span>
              </h2>
              {returning ? (
                <p className="text-[11px] text-muted">
                  <span className="font-mono text-fg">{profile.matches}</span> trận ·{' '}
                  <span className="font-mono text-fg">{winRateLabel(profile.wins, profile.matches)}</span> thắng
                  {profile.bestCombo > 1 && (
                    <>
                      {' '}
                      · combo <span className="font-mono text-fg">×{profile.bestCombo}</span>
                    </>
                  )}
                </p>
              ) : (
                <p className="text-[11px] text-muted">Vẽ bùa bằng tay → nhận món đồ → dùng nó như đồ thật</p>
              )}
            </div>
          </div>
          <div className="relative mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={startTutorial}
              disabled={starting}
              className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-semibold transition disabled:opacity-60 ${
                returning ? 'border-border bg-background/40 text-fg hover:border-accent/40' : 'border-accent bg-accent text-white'
              } ${FOCUS}`}
            >
              <span aria-hidden>📘</span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate">Hướng dẫn</span>
                <span className={`block truncate text-[10px] font-normal ${returning ? 'text-muted' : 'text-white/80'}`}>{returning ? '4 bước · 1 phút' : 'Lần đầu? Học 1 phút'}</span>
              </span>
              {tutorialDone && <span className="text-[10px] font-normal text-accent-soft">✓</span>}
            </button>
            <button
              type="button"
              onClick={() => {
                setTrainerOpen(true)
                window.scrollTo(0, 0)
              }}
              className={`flex min-h-[48px] items-center gap-2 rounded-xl border border-border bg-background/40 px-3 text-left text-xs font-semibold text-fg transition hover:border-accent/40 ${FOCUS}`}
            >
              <span aria-hidden>✍️</span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate">Luyện Vẽ</span>
                <span className="block truncate text-[10px] font-normal text-muted">Tập từng hình bùa</span>
              </span>
            </button>
          </div>
        </section>

        {/* Opponent: the bots, the practice dummy and friends — the main choice. */}
        <section id={sectionAnchor('play')} tabIndex={-1} className={ANCHOR}>
          <h3 className="mb-2 font-display text-sm font-semibold text-fg">Chọn đối thủ</h3>
          <button
            onClick={() => {
              setOnline(true)
              setTowerMode(false)
              setRushMode(false)
              setDrillMode(false)
              setDailyMode(false)
              setBossPick(null)
            }}
            type="button"
            aria-pressed={!!(online)}
            className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${online ? CARD_ON : CARD_OFF} ${FOCUS}`}
          >
            <span className="text-3xl">👥</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-fg">Đấu với bạn bè</span>
              <span className={`block text-[11px] ${online ? 'text-accent-soft' : 'text-muted'}`}>2–6 người · mỗi người một điện thoại · cam AR · vào bằng mã / QR</span>
            </span>
            {!(profile.winsBy.online ?? 0) && !online && <NewBadge />}
          </button>
          {online && (
            <div className="mt-2">
              {legacyUi ? (
                <OnlinePanel
                  room={legacyRoom.room}
                  me={{ ...me, name: s.name }}
                  onName={(name) => update({ name })}
                  onCreate={legacyRoom.create}
                  onJoin={legacyRoom.join}
                  onLeave={() => {
                    legacyRoom.leave()
                    setGuestReady(false)
                  }}
                  ready={guestReady}
                  initialCode={roomFromUrl}
                  onArOnly={legacyRoom.setArOnly}
                  input={s.input}
                  camFailed={arCamFailed}
                />
              ) : (
                <PartyPanel
                  room={party.room}
                  api={{
                    ...party,
                    leave: () => {
                      party.leave()
                      setGuestReady(false)
                      setArCamFailed(false)
                    },
                  }}
                  me={{ ...me, name: s.name }}
                  onName={(name) => update({ name })}
                  ready={guestReady}
                  initialCode={roomFromUrl}
                  camFailed={arCamFailed}
                  inkLive={s.inkLive !== false}
                  onInkLive={(on) => update({ inkLive: on })}
                />
              )}
            </div>
          )}
          <div className="mt-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {modes.map((m) => {
                const active = s.mode === m.id && !online && !towerMode && !rushMode && !drillMode && !dailyMode && !bossPick
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => pickMode(m.id)}
                    className={`rounded-2xl border p-3 text-left transition-all ${active ? CARD_ON : CARD_OFF} ${FOCUS} ${
                      m.id === 'practice' ? 'col-span-2 flex items-center gap-3 sm:col-span-1 sm:block' : ''
                    }`}
                  >
                    <div aria-hidden className="text-3xl">{m.avatar}</div>
                    <div className={m.id === 'practice' ? 'sm:mt-1' : 'mt-1'}>
                      <div className="text-xs font-semibold text-fg">{m.name}</div>
                      <div className={`text-[11px] ${active ? 'text-accent-soft' : 'text-muted'}`}>
                        {m.label}
                        {active && ' · đã chọn ✓'}
                      </div>
                      {m.style && <div className="mt-0.5 text-[10px] italic text-muted">“{m.style}”</div>}
                    </div>
                  </button>
                )
              })}
            </div>
            {s.mode === 'practice' && !online && !towerMode && !rushMode && !drillMode && !dailyMode && !bossPick && (
              <PracticeDeck deck={s.practiceDeck} onChange={(practiceDeck) => update({ practiceDeck })} />
            )}
          </div>
        </section>

        {/* Settings */}
        <section id={sectionAnchor('settings')} tabIndex={-1} className={`${ANCHOR} rounded-2xl border border-border bg-surface p-4`}>
          <h3 className="font-display text-sm font-semibold text-fg">⚙️ Cài đặt</h3>

          <SettingsGroup title="Điều khiển">
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'camera', icon: '✋', title: 'Tay thật', desc: 'Camera sau bắt cử động tay (không hiện hình camera)' },
                  { id: 'touch', icon: '👆', title: 'Cảm ứng / chuột', desc: 'Vẽ & kéo thả trên màn hình' },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={s.input === o.id}
                  onClick={() => update({ input: o.id })}
                  className={`rounded-xl border p-3 text-left transition ${FOCUS} ${
                    s.input === o.id ? 'border-accent bg-accent/15' : 'border-border hover:border-accent/40'
                  }`}
                >
                  <div aria-hidden className="text-xl">{o.icon}</div>
                  <div className="text-xs font-semibold text-fg">{o.title}</div>
                  <div className="text-[11px] text-muted">{o.desc}</div>
                </button>
              ))}
            </div>
            {s.input === 'camera' && (
              <button
                type="button"
                onClick={() => setCamCheck(true)}
                className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-accent/50 bg-accent/10 px-3 text-xs font-semibold text-fg transition hover:border-accent ${FOCUS}`}
              >
                📷 Kiểm tra camera
                <span className="font-normal text-muted">— xem máy có thấy tay không</span>
              </button>
            )}
            {s.input === 'camera' && (
              <div className="space-y-3 rounded-xl border border-border p-3">
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-fg">📷 Ống kính</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'normal', title: 'Thường 1x', desc: 'Ống chính' },
                        { id: 'ultra', title: 'Góc rộng 0.5–0.6x', desc: 'Thấy tay rộng hơn (tự tìm ống)' },
                      ] as const
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={s.lens === o.id && !s.cameraId}
                        onClick={() => update({ lens: o.id, cameraId: null })}
                        className={`min-h-[44px] rounded-lg border px-2 py-1.5 text-left transition ${FOCUS} ${
                          s.lens === o.id && !s.cameraId ? 'border-accent bg-accent/15' : 'border-border hover:border-accent/40'
                        }`}
                      >
                        <div className="text-xs font-semibold text-fg">{o.title}</div>
                        <div className="text-[10px] text-muted">{o.desc}</div>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={findCameras}
                    disabled={probing}
                    className={`mt-1 inline-flex min-h-[44px] items-center rounded-lg text-[11px] text-accent-soft underline-offset-2 hover:underline ${FOCUS}`}
                  >
                    {probing ? 'Đang dò camera…' : 'Chọn camera cụ thể…'}
                  </button>
                  {cameras && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {cameras.length === 0 && <span className="text-[11px] text-muted">Không đọc được danh sách camera.</span>}
                      {cameras.map((c, i) => (
                        <button
                          key={c.deviceId}
                          type="button"
                          aria-pressed={c.main ? !s.cameraId && s.lens === 'normal' : s.cameraId === c.deviceId}
                          onClick={() => {
                            if (!c.main) rememberUltra(c.deviceId)
                            update({ cameraId: c.main ? null : c.deviceId, lens: c.main ? 'normal' : 'ultra' })
                          }}
                          className={`min-h-[44px] rounded-full border px-3 py-1 text-[11px] transition ${FOCUS} ${
                            (c.main ? !s.cameraId && s.lens === 'normal' : s.cameraId === c.deviceId) ? 'border-accent bg-accent/15 text-fg' : 'border-border text-muted hover:border-accent/40'
                          }`}
                        >
                          {c.ultra ? '🔭 ' : '📷 '}
                          {cameraDisplayName(c.label, i, { ultra: c.ultra, main: c.main })}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div role="group" aria-labelledby="dd-sensitivity">
                  <div id="dd-sensitivity" className="mb-1.5 text-xs font-semibold text-fg">
                    ✋ Độ nhạy tay
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'mid', 'high'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={s.sensitivity === v}
                        onClick={() => update({ sensitivity: v })}
                        className={`min-h-[44px] rounded-lg border py-1.5 text-xs font-semibold transition ${FOCUS} ${
                          s.sensitivity === v ? 'border-accent bg-accent/15 text-fg' : 'border-border text-muted hover:border-accent/40'
                        }`}
                      >
                        {SENSITIVITY_LABEL[v]}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1 text-[10px] text-muted">Cao = cử động tay nhỏ cũng đi xa trên màn hình.</div>
                </div>
              </div>
            )}
            <Toggle on={s.gyro} onChange={(v) => update({ gyro: v })} label="🧭 Xoay máy để nhìn quanh" hint="Nghiêng / xoay điện thoại để ngó quanh sân đấu" />
            <Toggle
              on={s.leftHanded}
              onChange={(v) => update({ leftHanded: v })}
              label="🫲 Tay trái"
              hint="Bàn tay ảo là tay trái và nghỉ ở góc trái màn hình — cho người thuận tay trái"
            />
            <HandScaleSlider value={parseHandScale(s.handScale)} onChange={(v) => update({ handScale: v })} />
          </SettingsGroup>

          <div className="mt-3">
            <CollapseHeader
              open={openLists.audio}
              onToggle={() => setListOpen('audio', !openLists.audio)}
              controls="dd-audio-list"
              title="🔊 Âm thanh & trong trận"
              summary={`${s.sound ? 'Có tiếng' : 'Tắt tiếng'}${s.music && s.sound ? ' · nhạc' : ''} · thời tiết ${s.hazards ? 'bật' : 'tắt'} · hộp quà ${s.gifts !== false ? 'bật' : 'tắt'}`}
            />
            {openLists.audio && (
              <div id="dd-audio-list">
                <SettingsGroup title="Âm thanh">
                  <Toggle on={s.sound} onChange={(v) => update({ sound: v })} label="🔊 Âm thanh" hint="Hiệu ứng âm thanh tổng hợp" />
                  <SfxVolumeSlider
                    value={parseSfxVolume(s.sfxVolume)}
                    enabled={s.sound}
                    onChange={(v) => {
                      setSfxVolume(v)
                      update({ sfxVolume: v })
                    }}
                    onPreview={() => {
                      sfx.unlock()
                      playWeapon(WEAPONS[0].id, 'impact', { jitter: false })
                    }}
                  />
                  <Toggle
                    on={s.sound && s.music}
                    onChange={(v) => update(v ? { music: true, sound: true } : { music: false })}
                    label="🎵 Nhạc nền"
                    hint="Nhạc tự sinh theo từng đấu trường, dồn dập hơn khi ai đó sắp gục"
                  />
                  <Toggle
                    on={s.haptics !== false}
                    onChange={(v) => update({ haptics: v })}
                    label="📳 Rung"
                    hint="Rung nhẹ khi trúng đòn, đỡ đòn, thắng / thua (nếu máy hỗ trợ)"
                  />
                </SettingsGroup>

                <SettingsGroup title="Trong trận">
                  <Toggle
                    on={s.hazards}
                    onChange={(v) => update(setHazardsMaster(s, v))}
                    label="🌧️ Thời tiết & phân tâm"
                    hint="Mưa, gió, cúp điện, muỗi, quảng cáo, mẹ gọi…"
                  />
                  <HazardSettingsButton master={s.hazards} off={s.hazardsOff} onChange={update} />
                  <Toggle
                    on={s.gifts !== false}
                    onChange={(v) => update({ gifts: v })}
                    label="🎁 Hộp quà bí ẩn"
                    hint="Thỉnh thoảng có hộp quà bay giữa sân — ném/bắn trúng trước để nhận vũ khí Hợp Thể"
                  />
                </SettingsGroup>

                <p className="mt-4 rounded-xl bg-background/50 p-3 text-[11px] leading-relaxed text-muted">
                  🔒 Camera không hiển thị và không gửi đi đâu — chỉ xử lý ngay trên máy để bắt cử động tay. Lần đầu cần tải mô hình nhận diện tay (~8MB). Máy tính không có camera sau thì chọn Cảm ứng / chuột.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Gloves */}
        <section id={sectionAnchor('gloves')} tabIndex={-1} className={ANCHOR}>
          <CollapseHeader
            open={openLists.gloves}
            onToggle={() => setListOpen('gloves', !openLists.gloves)}
            controls="dd-gloves-list"
            title="🧤 Chọn găng tay"
            summary={
              <>
                Đang đeo {getGlove(s.glove).emoji} {getGlove(s.glove).name} ·{' '}
                <span className="font-mono">
                  {GLOVES.filter((g) => !gloveLocked(g.id)).length}/{GLOVES.length}
                </span>{' '}
                đã mở
              </>
            }
          />
          {openLists.gloves && <GlovePicker equipped={wornGlove.id} profile={profile} onEquip={(glove) => update({ glove })} />}
        </section>

        {/* Arena */}
        <section id={sectionAnchor('arenas')} tabIndex={-1} className={ANCHOR}>
          <CollapseHeader
            open={openLists.arenas}
            onToggle={() => setListOpen('arenas', !openLists.arenas)}
            controls="dd-arenas-list"
            title="🏙️ Chọn đấu trường"
            summary={`${arenaLabel} · chỉ đổi cảnh, luật chơi như nhau`}
          />
          {openLists.arenas && (
          <div id="dd-arenas-list" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[{ id: 'random' as const, name: 'Ngẫu nhiên', emoji: '🎲', blurb: 'Mỗi trận một nơi', sky: { top: '#7C3AED', mid: '#A78BFA', low: '#1A1A2E' } }, ...ARENAS].map((a) => {
              const active = s.arena === a.id
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update({ arena: a.id })}
                  className={`overflow-hidden rounded-2xl border text-left transition-all ${FOCUS} ${
                    active ? 'border-accent shadow-[0_0_24px_rgba(124,58,237,0.3)]' : 'border-border hover:border-accent/40'
                  } ${a.id === 'random' ? 'col-span-2 sm:col-span-1' : ''}`}
                >
                  <div className="flex h-12 items-end px-2.5 pb-1 text-2xl" style={{ background: `linear-gradient(180deg, ${a.sky.top}, ${a.sky.mid} 55%, ${a.sky.low})` }}>
                    {a.emoji}
                  </div>
                  <div className={`px-2.5 py-1.5 ${active ? 'bg-accent/15' : 'bg-surface'}`}>
                    <div className="text-xs font-semibold text-fg">{a.name}</div>
                    <div className={`text-[10px] leading-snug ${active ? 'text-accent-soft' : 'text-muted'}`}>{a.blurb}</div>
                  </div>
                </button>
              )
            })}
          </div>
          )}
        </section>

        {/* Everything else: smaller, below, folded (the choice is remembered). */}
        <div className="space-y-3 border-t border-border pt-5">
          <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-muted">Thêm</h3>
          {season && (
            <>
              <section>
                <CollapseHeader
                  open={openLists.event}
                  onToggle={() => setListOpen('event', !openLists.event)}
                  controls="dd-event-list"
                  title="🎉 Sự kiện mùa"
                  summary={`${season.emoji} ${season.name} · còn ${eventDaysLeft(season, new Date())} ngày`}
                />
                {openLists.event && (
                  <div id="dd-event-list" className="mt-2 space-y-2">
                    <section className="rounded-2xl border border-accent/60 bg-gradient-to-br from-accent/25 via-surface to-surface p-3 shadow-[0_0_30px_rgba(124,58,237,0.25)]">
                      <div className="flex items-center gap-3">
                        <span className="text-4xl">{season.emoji}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-display text-sm font-bold text-fg">Sự kiện: {season.name}</span>
                            <span className="font-mono text-[10px] text-accent-soft">còn {eventDaysLeft(season, new Date())} ngày</span>
                          </span>
                          <span className="block text-[11px] leading-snug text-muted">{season.blurb}</span>
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          onClick={() => startEvent(season)}
                          disabled={starting}
                          className={`min-h-[44px] rounded-xl bg-accent px-2 py-2 text-xs font-bold leading-tight text-white transition active:scale-[0.98] disabled:opacity-60 motion-reduce:active:scale-100 ${FOCUS}`}
                        >
                          {starting ? 'Đang mở camera…' : `⚔️ Đấu sự kiện · ${modes.find((m) => m.id === (s.mode === 'practice' ? 'normal' : s.mode))?.name ?? ''}`}
                        </button>
                        <button
                          onClick={() => {
                            setBossPick(season.boss)
                            setDailyMode(false)
                            setTowerMode(false)
                            setRushMode(false)
                            setDrillMode(false)
                            setOnline(false)
                            jumpTo('bosses')
                          }}
                          className={`min-h-[44px] rounded-xl border border-accent/50 px-2 py-2 text-xs font-semibold leading-tight text-accent-soft ${FOCUS}`}
                        >
                          👑 Trùm mùa: {BOSS_BY_ID[season.boss].avatar} {BOSS_BY_ID[season.boss].name}
                        </button>
                      </div>
                    </section>
                  </div>
                )}
              </section>
            </>
          )}
          <section id={sectionAnchor('quests')} tabIndex={-1} className={ANCHOR}>
            <CollapseHeader
              open={openLists.daily}
              onToggle={() => setListOpen('daily', !openLists.daily)}
              controls="dd-daily-list"
              title="📜 Quà ngày & nhiệm vụ"
              summary="Chuỗi ngày, quà hằng ngày, nhiệm vụ mở găng"
            />
            {openLists.daily && (
              <div id="dd-daily-list" className="mt-2 space-y-2">
                <StreakCard profile={profile} onProfile={setProfile} />

                <div>
                  {quests && <QuestBoard state={quests} />}
                </div>
              </div>
            )}
          </section>
          <section id={sectionAnchor('bosses')} tabIndex={-1} className={ANCHOR}>
            <CollapseHeader
              open={openLists.bosses}
              onToggle={() => setListOpen('bosses', !openLists.bosses)}
              controls="dd-bosses-list"
              title="👑 Đấu Trùm"
              summary={`${Object.values(bossRecs).filter((r) => r && r.wins > 0).length} trùm đã hạ · mỗi trùm 3 giai đoạn`}
            />
            {openLists.bosses && (
              <div id="dd-bosses-list" className="mt-2 space-y-2">
                <div>
                <BossCards
                  records={bossRecs}
                  picked={bossPick}
                  nightmare={bossNm}
                  onNightmare={setBossNm}
                  onPick={(id) => {
                    setBossPick(id)
                    setDailyMode(false)
                    setTowerMode(false)
                    setRushMode(false)
                    setDrillMode(false)
                    setOnline(false)
                  }}
                />
                </div>
              </div>
            )}
          </section>
          <section>
            <CollapseHeader
              open={openLists.modes}
              onToggle={() => setListOpen('modes', !openLists.modes)}
              controls="dd-modes-list"
              title="🗼 Thử thách & chế độ khác"
              summary="Thử thách hôm nay, Leo Tháp, Tập Đỡ Đòn, Tập Bắn Bia, Đại Chiến Trùm, hạng"
            />
            {openLists.modes && (
              <div id="dd-modes-list" className="mt-2 space-y-2">
                <RankCard
                  rank={rank}
                  mode={online ? 'online' : !towerMode && !rushMode && !drillMode && !dailyMode && !bossPick && isRankedMode(s.mode) ? s.mode : null}
                  onPickSuggested={pickMode}
                />
                {challenge && (
                  <DailyCard
                    challenge={challenge}
                    record={dailyRecs[challenge.key] ?? null}
                    streak={dailyStreak(dailyRecs, new Date())}
                    active={dailyMode}
                    onSelect={() => {
                      setDailyMode(true)
                      // Otherwise a boss picked earlier keeps the start button on "ĐẤU TRÙM".
                      setBossPick(null)
                      setTowerMode(false)
                      setRushMode(false)
                      setDrillMode(false)
                      setOnline(false)
                    }}
                  />
                )}
                <button
                  onClick={() => {
                    setTowerMode(true)
                    setRushMode(false)
                    setDrillMode(false)
                    setOnline(false)
                    setDailyMode(false)
                    setBossPick(null)
                  }}
                  type="button"
                  aria-pressed={!!(towerMode)}
                  className={`mt-2 flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${towerMode ? CARD_ON : CARD_OFF} ${FOCUS}`}
                >
                  <span className="text-3xl">🗼</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-fg">Leo Tháp</span>
                    <span className={`block text-[11px] ${towerMode ? 'text-accent-soft' : 'text-muted'}`}>
                      {TOWER_FLOORS.length} tầng mạnh dần · giữ máu · chọn bùa sau mỗi tầng · kỷ lục{' '}
                      <span className="font-mono">{towerBest}/{TOWER_FLOORS.length}</span>
                    </span>
                  </span>
                  {towerBest === 0 && <NewBadge />}
                </button>
                <button
                  onClick={() => {
                    setDrillMode('shield')
                    setRushMode(false)
                    setTowerMode(false)
                    setOnline(false)
                    setDailyMode(false)
                    setBossPick(null)
                  }}
                  type="button"
                  aria-pressed={!!(drillMode === 'shield')}
                  className={`mt-2 flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${drillMode === 'shield' ? CARD_ON : CARD_OFF} ${FOCUS}`}
                >
                  <span className="text-3xl">🛡️</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-fg">Tập Đỡ Đòn</span>
                    <span className={`block text-[11px] ${drillMode === 'shield' ? 'text-accent-soft' : 'text-muted'}`}>
                      {DRILL_MS / 1000} giây · bù nhìn chỉ ném, bạn chỉ có khiên · kỷ lục <span className="font-mono">{drillRec.bestPoints}</span> điểm
                      {drillRec.bestStars > 0 && <span> · {'⭐'.repeat(drillRec.bestStars)}</span>}
                    </span>
                  </span>
                  {drillRec.bestPoints === 0 && <NewBadge />}
                </button>
                <button
                  onClick={() => {
                    setDrillMode('aim')
                    setRushMode(false)
                    setTowerMode(false)
                    setOnline(false)
                    setDailyMode(false)
                    setBossPick(null)
                  }}
                  type="button"
                  aria-pressed={!!(drillMode === 'aim')}
                  className={`mt-2 flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${drillMode === 'aim' ? CARD_ON : CARD_OFF} ${FOCUS}`}
                >
                  <span className="text-3xl">🎯</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-fg">Tập Bắn Bia</span>
                    <span className={`block text-[11px] ${drillMode === 'aim' ? 'text-accent-soft' : 'text-muted'}`}>
                      {DRILL_MS / 1000} giây · bù nhìn chỉ đỡ, bạn chỉ có vũ khí · kỷ lục <span className="font-mono">{aimRec.bestPoints}</span> sát thương
                      {aimRec.bestStars > 0 && <span> · {'⭐'.repeat(aimRec.bestStars)}</span>}
                    </span>
                  </span>
                  {aimRec.bestPoints === 0 && <NewBadge />}
                </button>
                <button
                  onClick={() => {
                    setRushMode(true)
                    setDrillMode(false)
                    setTowerMode(false)
                    setOnline(false)
                    setDailyMode(false)
                    setBossPick(null)
                  }}
                  type="button"
                  aria-pressed={!!(rushMode)}
                  className={`mt-2 flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${rushMode ? CARD_ON : CARD_OFF} ${FOCUS}`}
                >
                  <span className="text-3xl">👑</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-fg">Đại Chiến Trùm</span>
                    <span className={`block text-[11px] ${rushMode ? 'text-accent-soft' : 'text-muted'}`}>
                      Hạ liền {RUSH_ORDER.length} trùm · giữ máu, hồi một nửa sau mỗi trận · xa nhất{' '}
                      <span className="font-mono">{rushRec.bestStage}/{RUSH_ORDER.length}</span>
                      {rushRec.bestMs !== null && <span className="font-mono"> · nhanh nhất {Math.round(rushRec.bestMs / 1000)}s</span>}
                    </span>
                    {rushEnd && (
                      <span className="mt-1 block text-[11px] text-fg">
                        {isRushCleared(rushEnd)
                          ? `🏆 Bá Chủ! Hạ cả ${RUSH_ORDER.length} trùm trong ${Math.round(rushEnd.timeMs / 1000)}s`
                          : `Lần vừa rồi: hạ ${rushEnd.stage}/${RUSH_ORDER.length} trùm — gục trước ${BOSS_BY_ID[rushBoss(rushEnd)].avatar} ${BOSS_BY_ID[rushBoss(rushEnd)].name}`}
                      </span>
                    )}
                  </span>
                  {rushRec.bestStage === 0 && !rushEnd && <NewBadge />}
                </button>
              </div>
            )}
          </section>
          <section>
            <CollapseHeader
              open={openLists.howto}
              onToggle={() => setListOpen('howto', !openLists.howto)}
              controls="dd-howto-list"
              title="📘 Cách chơi"
              summary="Vẽ bùa · cầm & dùng · đỡ đòn · thời tiết"
            />
            {openLists.howto && (
              <div id="dd-howto-list" className="mt-2 space-y-2">
                <section>
                  <ol className="grid gap-2 sm:grid-cols-3">
                    {[
                      ['☝️', 'Vẽ bùa', 'Giơ 1 ngón để vẽ hình trên lá bài · ✊ nắm tay để chốt · ✌️ hai ngón để xoá. Lá bài sáng lên = đang giống. Vẽ đẹp ≥85% = Hoàn hảo, lá bài quay lại nhanh x2.'],
                      ['✊', 'Cầm & dùng', 'Món đồ hiện trong tay (vẽ xong phải chờ hồi chiêu mới vẽ tiếp). Vung mạnh về phía đối thủ để ném, chụm ngón kéo cung / bóp cò, đập xuống cho búa… ✌️ để bỏ món đang cầm. Đánh trúng liên tiếp = combo +10% mỗi đòn.'],
                      ['🛡️', 'Đỡ đòn', 'Nhìn đối thủ vẽ gì trên không. Vòng đỏ = chỗ đòn sẽ bay tới — đưa khiên vào đúng đó!'],
                    ].map(([icon, title, desc], i) => (
                      <li key={title} className="rounded-2xl border border-border bg-surface p-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/20 font-mono text-[11px] text-accent-soft">{i + 1}</span>
                          <span className="text-lg">{icon}</span>
                          <span className="text-xs font-semibold text-fg">{title}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted">{desc}</p>
                      </li>
                    ))}
                  </ol>
                </section>

                <section>
                  <h4 className="mb-2 text-xs font-semibold text-fg">Thời tiết & phân tâm có thể gặp</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {HAZARD_IDS.map((id) => (
                      <span
                        key={id}
                        className={`rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-fg ${enabledHazards(s).includes(id) ? '' : 'opacity-40 line-through'}`}
                        title={HAZARDS[id].warning}
                      >
                        {HAZARDS[id].emoji} {HAZARDS[id].name}
                      </span>
                    ))}
                  </div>
                </section>

              </div>
            )}
          </section>
          {/* Kho đồ: every card + Hợp Thể, searchable, with a detail sheet per item */}
          <Codex
            id={sectionAnchor('codex')}
            className={ANCHOR}
            open={openLists.codex}
            onToggle={() => setListOpen('codex', !openLists.codex)}
            usage={profile.weapons}
            sound={s.sound}
            practiceDeck={s.practiceDeck}
            onPracticeDeck={(practiceDeck) => {
              pickMode('practice')
              update({ practiceDeck })
            }}
            onTrain={(glyph) => {
              setTrainerGlyph(glyph)
              setTrainerOpen(true)
              window.scrollTo({ top: 0 })
            }}
          />

          {/* Profile + achievements */}
          <div id={sectionAnchor('achievements')} tabIndex={-1} className={ANCHOR}>
            <AchievementBoard profile={profile} open={openLists.achievements} onToggle={() => setListOpen('achievements', !openLists.achievements)} />
            <PlayerCardButton profile={profile} rank={rank} onStats={() => setStatsOpen(true)} />
            {statsOpen && <StatsPanel profile={profile} rank={rank} history={quests?.history ?? []} onClose={() => setStatsOpen(false)} />}
          </div>

          {/* Release notes */}
          <WhatsNew />
        </div>
        <UpdatePopup blocked={starting || statsOpen || quick !== null || roomFromUrl !== null} />
      </div>

      {/* Start */}
      <div
        ref={startBarRef}
        {...UI_SFX_AREA}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/90 px-3 pt-2 backdrop-blur-md"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto max-w-4xl [@media(orientation:landscape)_and_(max-height:500px)]:flex [@media(orientation:landscape)_and_(max-height:500px)]:flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:items-center [@media(orientation:landscape)_and_(max-height:500px)]:gap-2">
          {error && (
            <p role="alert" className="mb-2 text-center text-xs text-accent-soft [@media(orientation:landscape)_and_(max-height:500px)]:mb-0 [@media(orientation:landscape)_and_(max-height:500px)]:basis-full">
              {error}
            </p>
          )}
          {/* What the start button will use — each chip is a shortcut to change it (camera opens on tap, so say it up front). */}
          <div className="mb-2 flex gap-1 [@media(orientation:landscape)_and_(max-height:500px)]:mb-0 [@media(orientation:landscape)_and_(max-height:500px)]:min-w-0 [@media(orientation:landscape)_and_(max-height:500px)]:flex-1" role="group" aria-label="Thiết lập trận — chạm để đổi">
            <StartChip quick="opponent" grow={false} label={`Đổi đối thủ (đang chọn: ${playChip})`} onClick={() => setQuick('opponent')}>
              {playChip}
            </StartChip>
            <StartChip quick="input" grow={false} label={`Đổi cách điều khiển (đang: ${s.input === 'camera' ? 'tay thật, mở camera' : 'cảm ứng'})`} onClick={() => setQuick('input')}>
              {s.input === 'camera' ? '✋ Camera' : '👆 Chạm'}
            </StartChip>
            <StartChip quick="glove" label={`Đổi găng (đang đeo: ${wornGlove.name})`} onClick={() => jumpTo('gloves')}>
              {wornGlove.emoji} {wornGlove.name}
            </StartChip>
            <StartChip quick="arena" label={`Đổi đấu trường (đang: ${pickedArena ? pickedArena.name : 'ngẫu nhiên'})`} onClick={() => setQuick('arena')}>
              {arenaLabel}
            </StartChip>
          </div>
          {bossPick && !online ? (
            <button
              onClick={startBoss}
              disabled={starting}
              className={CTA}
            >
              {starting ? 'Đang mở camera…' : `${bossNmOn ? '😈' : '👑'} ĐẤU TRÙM — ${BOSS_BY_ID[bossPick].avatar} ${BOSS_BY_ID[bossPick].name}${bossNmOn ? ' (Ác Mộng)' : ''}`}
            </button>
          ) : dailyMode && challenge ? (
            <button
              onClick={startDaily}
              disabled={starting}
              className={CTA}
            >
              {starting ? 'Đang mở camera…' : `📅 VÀO THỬ THÁCH — ${DIFFICULTIES[challenge.difficulty].botName}`}
            </button>
          ) : drillMode && !online ? (
            <button
              onClick={() => startDrill(drillMode)}
              disabled={starting}
              className={CTA}
            >
              {starting ? 'Đang mở camera…' : drillMode === 'aim' ? '🎯 BẮT ĐẦU TẬP BẮN BIA' : '🛡️ BẮT ĐẦU TẬP ĐỠ ĐÒN'}
            </button>
          ) : rushMode && !online ? (
            <button
              onClick={startRush}
              disabled={starting}
              className={CTA}
            >
              {starting ? 'Đang mở camera…' : '👑 BẮT ĐẦU ĐẠI CHIẾN TRÙM'}
            </button>
          ) : towerMode && !online ? (
            <button
              onClick={startTower}
              disabled={starting}
              className={CTA}
            >
              {starting ? 'Đang mở camera…' : '🗼 BẮT ĐẦU LEO THÁP'}
            </button>
          ) : online && legacyUi ? (
            (() => {
              const room = legacyRoom.room
              const connected = !!room?.rival && (room.status === 'open' || room.status === 'relay')
              const host = room?.role === 'host'
              const can = !starting && connected && (host ? !!room?.rivalReady : !guestReady)
              return (
                <button onClick={host ? legacyHostStart : legacyGetReady} disabled={!can} className={CTA}>
                  {!room ? '👥 Tạo hoặc vào phòng ở trên' : !connected ? '⏳ Đang chờ đối thủ…' : host ? '⚔️ BẮT ĐẦU (1v1 cũ)' : guestReady ? '✅ Đã sẵn sàng' : '✋ SẴN SÀNG'}
                </button>
              )
            })()
          ) : online ? (
            (() => {
              const room = party.room
              const host = room?.role === 'host'
              const h = room?.host ?? null
              const check = h ? roomStartCheck(h) : null
              const connected = !!room && (host || ((room.status === 'open' || room.status === 'relay') && !!room.hostCard))
              const n = h?.members.length ?? 0
              const label = starting
                ? 'Đang mở camera…'
                : !room
                  ? '👥 Tạo hoặc vào phòng ở trên'
                  : host
                    ? check?.ok
                      ? `⚔️ BẮT ĐẦU — ${n} người`
                      : n < 2
                        ? '⏳ Đang chờ bạn bè vào phòng…'
                        : '⏳ Chưa bắt đầu được'
                    : !connected
                      ? '⏳ Đang kết nối chủ phòng…'
                      : guestReady
                        ? '✅ Đã sẵn sàng — chờ chủ phòng bắt đầu'
                        : '✋ SẴN SÀNG (mở camera)'
              const can = !starting && !!room && (host ? !!check?.ok : connected && !guestReady && !room.refused && !room.hostLeft)
              return (
                <button onClick={host ? hostStart : guestGetReady} disabled={!can} className={CTA}>
                  {label}
                </button>
              )
            })()
          ) : (
            <button
              onClick={start}
              disabled={starting}
              className={CTA}
            >
              {starting ? 'Đang mở camera…' : `⚔️ VÀO TRẬN — ${modes.find((m) => m.id === s.mode)?.name ?? ''}`}
            </button>
          )}
        </div>
      </div>
      {quick && (
        <QuickSetupSheet
          focus={quick}
          onClose={closeQuick}
          modes={modes}
          mode={kind === 'duel' ? s.mode : null}
          modeNote={kind === 'duel' ? null : `Đang chọn ${playChip} — chọn một đối thủ để quay về đấu thường.`}
          onMode={pickMode}
          arena={s.arena}
          onArena={(arena) => update({ arena })}
          input={s.input}
          onInput={(input) => update({ input })}
        />
      )}
      {camCheck && (
        <CameraCheck
          lens={s.lens}
          cameraId={s.cameraId}
          sensitivity={s.sensitivity}
          leftHanded={s.leftHanded}
          onChange={update}
          onTouch={() => {
            update({ input: 'touch' })
            setCamCheck(false)
          }}
          onClose={() => setCamCheck(false)}
        />
      )}
    </ToolShell>
  )
}

/** One tappable chip in the start bar's summary row: shows a setting, opens the place to change it. */
function StartChip({ quick, label, grow = true, onClick, children }: { quick: string; label: string; grow?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      data-quick={quick}
      aria-label={label}
      onClick={onClick}
      className={`flex min-h-[40px] items-center justify-center rounded-full border border-border bg-surface px-2.5 text-[11px] font-semibold text-fg transition hover:border-accent/50 active:bg-accent/15 ${FOCUS} ${
        grow ? 'min-w-0 flex-1' : 'shrink-0'
      }`}
    >
      <span className="line-clamp-2 min-w-0 break-words text-center leading-tight">{children}</span>
    </button>
  )
}

/** "MỚI" on a mode the player hasn't tried yet (hidden once they have, so it keeps meaning something). */
function NewBadge() {
  return <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[9px] font-bold text-white">MỚI</span>
}

function SfxVolumeSlider({
  value,
  enabled,
  onChange,
  onPreview,
}: {
  value: number
  enabled: boolean
  onChange: (v: number) => void
  onPreview: () => void
}) {
  return (
    <label className={`flex w-full items-center gap-3 rounded-xl border border-border px-3 py-2 ${enabled ? '' : 'opacity-50'}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-fg">🎚️ Âm lượng hiệu ứng</span>
          <span className="font-mono text-[11px] text-accent-soft">{enabled ? volumeLabel(value) : 'tắt'}</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(value * 100)}
          disabled={!enabled}
          onChange={(e) => onChange(Number(e.target.value) / 100)}
          onPointerUp={onPreview}
          onKeyUp={onPreview}
          aria-label="Âm lượng hiệu ứng"
          aria-valuetext={enabled ? volumeLabel(value) : 'tắt'}
          className="mt-1.5 h-8 w-full cursor-pointer accent-accent disabled:cursor-not-allowed"
        />
        <div className="text-[11px] text-muted">Tiếng vũ khí, trúng đòn, đỡ đòn… (nhạc nền không đổi)</div>
      </div>
    </label>
  )
}

function HandScaleSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex w-full items-center gap-3 rounded-xl border border-border px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-fg">✋ Cỡ bàn tay</span>
          <span className="font-mono text-[11px] text-accent-soft">{handScaleLabel(value)}</span>
        </div>
        <input
          type="range"
          min={Math.round(HAND_SCALE_MIN * 100)}
          max={Math.round(HAND_SCALE_MAX * 100)}
          step={Math.round(HAND_SCALE_STEP * 100)}
          value={Math.round(value * 100)}
          onChange={(e) => onChange(parseHandScale(Number(e.target.value) / 100))}
          aria-label="Cỡ bàn tay"
          aria-valuetext={handScaleLabel(value)}
          className="mt-1.5 h-8 w-full cursor-pointer accent-accent"
        />
        <div className="text-[11px] text-muted">Tay nhỏ thì thấy sân đấu rộng hơn — chỉnh được cả trong trận (menu Tạm dừng)</div>
      </div>
    </label>
  )
}

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-border px-3 py-2 text-left transition hover:border-accent/40 ${FOCUS}`}
    >
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-fg">{label}</div>
        <div className="text-[11px] text-muted">{hint}</div>
      </div>
      <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-accent' : 'bg-border'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  )
}

/** One labelled block inside the settings card (Điều khiển / Âm thanh / Trong trận). */
function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={title} className="mt-4 space-y-2 border-t border-border pt-3 first-of-type:mt-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</div>
      {children}
    </div>
  )
}
