'use client'
// The duel screen: a 3D first-person scene (no camera feed — the camera only
// tracks your hand) with a light DOM HUD on top.
//
// Each frame (driven from the scene's render loop):
//   input (tracked hand or touch) → drawing recogniser → gesture controller
//   → engine step → bot → events → sound / FX / HUD.

import dynamic from 'next/dynamic'
import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cameraAngles } from '@/lib/games/doodle-duel/ar-view'
import { GYRO_LOOK, GYRO_LOOK_PARTY, GYRO_LOOK_REDUCED_MOTION, LookFilter } from '@/lib/games/doodle-duel/look-filter'
import { portraitMetric, readScreenAngle, ROTATE_SETTLE_MS } from '@/lib/games/doodle-duel/orientation'
import { BotBrain, DIFFICULTIES, Difficulty, QuipMoment } from '@/lib/games/doodle-duel/bot'
import { DEFAULT_PITCH, screenToWorld, worldToScreen } from '@/lib/games/doodle-duel/camera-model'
import {
  GameEvent,
  GameState,
  aimVelocity,
  castSpell,
  createGame,
  dodge,
  dodgeCooldownLeft,
  dodgeLean,
  canDodge,
  dropHeld,
  eat,
  enemyOf,
  fireBlast,
  forfeit,
  fireShot,
  getFighter,
  hasStatus,
  heldWeapon,
  Fighter,
  FighterMods,
  FighterSpec,
  MatchRules,
  START_HP,
  drawCooldownLeft,
  isPerfectDraw,
  isSlotReady,
  recordFizzle,
  releaseBow,
  restingHand,
  setBeam,
  setHand,
  setIntent,
  setTarget,
  slam,
  slash,
  snapFingers,
  step,
  summon,
  throwHeld,
  slamLaneAt,
} from '@/lib/games/doodle-duel/engine'
import { GlyphId } from '@/lib/games/doodle-duel/glyphs'
import { HAZARDS, HAZARD_IDS, HazardId, resolveHazardPool } from '@/lib/games/doodle-duel/hazards'
import {
  DRILL_BOT_HP,
  DRILL_MS,
  DRILL_PLAYER_HP,
  DRILL_RAMP_AT,
  AIM_STAR_DAMAGE,
  AimScore,
  DrillKind,
  DrillScore,
  aimAccuracy,
  aimBotDeck,
  aimPlayerDeck,
  aimPoints,
  aimStars,
  botDrillDeck,
  drillAccuracy,
  drillPoints,
  drillStars,
  playerDrillDeck,
} from '@/lib/games/doodle-duel/drill'
import { AirPen, AirPenFrame } from '@/lib/games/doodle-duel/air-pen'
import { AR_ONLY_BADGE, AR_ONLY_TOUCH_TOAST, arOnlyBattleNotice, inputAllowed } from '@/lib/games/doodle-duel/ar-only'
import { TargetChip, aimTargetFor, targetChips, targetHint } from '@/lib/games/doodle-duel/targeting'
import { DUEL_CONFIG } from '@/lib/games/doodle-duel/config'
import type { DailySetup } from '@/lib/games/doodle-duel/daily'
import {
  DUMMY_THROW_DELAY_MS,
  TUTORIAL_COUNT,
  TUTORIAL_DONE_KEY,
  TUTORIAL_HURT_HP,
  TUTORIAL_STEP_BY_ID,
  TutorialStepId,
  advanceTutorial,
  stepIndex,
} from '@/lib/games/doodle-duel/tutorial'
import { ArenaChoice, ArenaId, arenaForSeed, resolveArena } from '@/lib/games/doodle-duel/arenas'
import { Achievement, MatchMode, PROFILE_KEY, parseProfile, recordMatch } from '@/lib/games/doodle-duel/achievements'
import { RANK_KEY, RankResult, applyRanked, isRankedMode, parseRank } from '@/lib/games/doodle-duel/rank'
import { RankResultLine } from './rank-card'
import { MatchReportPanel } from './match-report-panel'
import { ShareResultButton } from './share-card'
import { buildShareCard } from '@/lib/games/doodle-duel/share-card'
import { MatchOutcome, matchOutcome, resultHeadline } from '@/lib/games/doodle-duel/match-result'
import { CardBlock, cardBlock, cardBlockLabel, formatCooldown, formatMatchClock, heldMeterFraction, hpTone, statusIcons } from '@/lib/games/doodle-duel/hud-format'
import { QUESTS_KEY, QuestDef, applyQuestMatch, parseQuests, questText } from '@/lib/games/doodle-duel/quests'
import { dateKey } from '@/lib/games/doodle-duel/daily'
import { BOSS_DODGE_SCALE, BossSpec, bossRules } from '@/lib/games/doodle-duel/boss'
import { OneEuro, PointSetFilter, easeFactor } from '@/lib/games/doodle-duel/filters'
import { GloveId, getGlove } from '@/lib/games/doodle-duel/gloves'
import { TEMPLATE_ROLL, depthFromPalm, landmarksToWorld, placeTemplateHand } from '@/lib/games/doodle-duel/hand-model'
import { mapHandToScreen, palmOfLandmarks } from '@/lib/games/doodle-duel/camera-frame'
import type { MonitorSample } from '@/lib/games/doodle-duel/hand-monitor'
import { FpsPanel } from './fps-panel'
import { HandMonitor } from './hand-monitor'
import { HandPose, INDEX_TIP, Landmark, palmCenter } from '@/lib/games/doodle-duel/hand-pose'
import { displayPivot, easePivotWeight } from '@/lib/games/doodle-duel/hand-size'
import { getWindUp } from '@/lib/games/doodle-duel/telegraph'
import type { HandFrame, HandTracker } from '@/lib/games/doodle-duel/hand-tracker'
import { HandAction, HandController, HandSample, handDistance, touchRestPoint } from '@/lib/games/doodle-duel/interaction'
import { MIN_DRAWING_SIZE, StrokePoint, drawingSize, recognize } from '@/lib/games/doodle-duel/recognizer'
import { SHIELD_HINT, SHIELD_HINT_KEY, ShieldHintState, noteShieldHintShown, notePerfectBlock, parseShieldHint, shouldShowShieldHint } from '@/lib/games/doodle-duel/shield-hint'
import { playCue, playSound, playWeapon, setMuted, setSfxVolume, sfx } from '@/lib/games/doodle-duel/sfx'
import { dodgeButtonSide, dodgeFeedback, dodgeKeyDir, dodgeRoll, dodgeYaw } from '@/lib/games/doodle-duel/dodge-ui'
import { buzzCue, hapticFor, hapticsSupported, setHapticsEnabled, vibrate } from '@/lib/games/doodle-duel/haptics'
import { QuickSettings, SETTINGS_KEY, applyQuick, mergeStoredSettings, quickDiff, quickFrom } from '@/lib/games/doodle-duel/quick-settings'
import { PauseSettings } from '@/components/games/doodle-duel/pause-settings'
import { enterFullscreen, exitFullscreen, fullscreenElement, fullscreenSupported, onFullscreenChange } from '@/components/games/doodle-duel/fullscreen'
import { UI_SOUNDS, weaponFx } from '@/lib/games/doodle-duel/weapon-fx'
import { hurtSound } from '@/lib/games/doodle-duel/hurt-sounds'
import { blockedStyle, comboBonusLabel, comboSize, comboTimeLeft, drawGrade, floaterShadow, healStyle } from '@/lib/games/doodle-duel/combat-feedback'
import { damageStyle, fizzleHint, heartbeatIntervalMs, HEARTBEAT, lowHpDanger, placeFloater, toastAllowed, type PlacedFloater } from '@/lib/games/doodle-duel/feel'
import { MatchReport, closeHp, emptyReport, reportEvents, sampleHp } from '@/lib/games/doodle-duel/match-report'
import { MusicPlayer } from '@/lib/games/doodle-duel/music-player'
import { intensityFor } from '@/lib/games/doodle-duel/music'
import { AIR_DRAWING_GAP_MS, AIR_MAX_DRAWING_MS, DRAWING_GAP_MS, MAX_DRAWING_MS, StrokeCollector } from '@/lib/games/doodle-duel/stroke'
import { Vec3, add, flatUnit, sub, v3 } from '@/lib/games/doodle-duel/vec'
import { CATEGORY_LABEL, HandSign, SIGN_HINT, WEAPONS, Weapon, WeaponCategory, fusionOf, getWeapon } from '@/lib/games/doodle-duel/weapons'
import {
  EMOTES,
  EMOTE_COOLDOWN_MS,
  EmoteId,
  NetAction,
  NetCap,
  NetMessage,
  PlayerCard,
  SNAPSHOT_HZ,
  applyNetAction,
  heroWeightsFor,
  applyRemoteHand,
  eventsForGuest,
  keepLocalDodge,
  keepLocalHand,
  mirrorAction,
  mirrorState,
} from '@/lib/games/doodle-duel/netcode'
import type { LinkStatus, PeerLink, SendOptions } from '@/lib/games/p2p'
import {
  PartyStart,
  SeatFrame,
  applyGuestAction,
  applyGuestHand,
  createPartyGame,
  eventToSeat,
  hostEventsToWorld,
  hostViewToWorld,
  partyId,
  pickTargetByYaw,
  bearingOf,
  seatFrame,
  seatOfId,
  snapshotHz,
  toSeatView,
} from '@/lib/games/doodle-duel/party'
import { InkBoard, InkMessage, InkPoint, InkSender, decodeInk, emptyInkBoard, forwardInk, inkChunk, inkClear, inkFlushMs, inkRecipients, mergeInk, newInkSender, pruneInk } from '@/lib/games/doodle-duel/ink'
import { StripEntry, partyHeadline, partyResults, partyStrip, stripKey } from '@/lib/games/doodle-duel/party-view'
import { CalibrateCard, PartyResultsTable, PartyStrip, PartyTags, SpectateBar } from './party-hud'
import { FROST, FrostGrid, frostClearedFraction, frostGrid, wipeFrost } from '@/lib/games/doodle-duel/frost'
import { GlyphPreview } from './glyph-preview'
import { GhostGlyph } from './ghost-glyph'
import { HintWisp } from './hint-wisp'
import { FloorHpBar } from './floor-hp-bar'
import { WatchFlash } from './watch-flash'
import { createHintQueue, hintClear, hintPush, hintSticky, hintTick } from '@/lib/games/doodle-duel/hint-queue'
import type { HintItem } from '@/lib/games/doodle-duel/hint-queue'
import { createWatchGesture, watchUpdate } from '@/lib/games/doodle-duel/watch-gesture'
import { DodgeButtons } from './dodge-buttons'
import { HUD_CARD, HUD_CHIP, HUD_CHIP_ACCENT, HUD_CHIP_NEUTRAL, HUD_PANEL, HUD_TOAST, TAP_PAD } from './hud-styles'
import { CameraFailureCard, HandTrackHint, LoadingScreen, TutorialChips, TutorialFlash, handTrackText } from './onboarding-ui'
import { clearCameraFailure, peekCameraFailure } from './camera'
import {
  FIRST_CAST_KEY,
  HandTrackState,
  TutorialFeedback,
  cameraFailureInfo,
  dayNumber,
  drawHintGlyph,
  handTrackState,
  loadingChecklist,
  loadingProgress,
  tipOfTheDay,
  tutorialChips,
  tutorialFeedback,
  tutorialNudge,
} from '@/lib/games/doodle-duel/onboarding'
import { OPPONENT_ID, OpponentLook, PLAYER_ID, Runtime, createRuntime, spawnBurst, spawnImpact } from './scene/runtime'
import { WEAPON_COLOR } from '@/lib/games/doodle-duel/weapon-colors'
import { GraphicsChoice, chooseRenderer } from '@/lib/games/doodle-duel/renderer-choice'
import { clearTabletLabels, placeTabletLabels } from './tablet-labels'
import { HERO_LIVE } from './hero-live'
import { holdFor } from '@/lib/games/doodle-duel/grip'
import { DoubleTap, SignPenGate, SignTracker, SnapDetector, classifySign, signEngaged, signHintDue } from '@/lib/games/doodle-duel/hand-sign'

const DuelScene = dynamic(() => import('./scene/duel-scene').then((m) => m.DuelScene), {
  ssr: false,
  // The battle screen draws its own loading screen (progress, checklist, tip) on top.
  loading: () => null,
})
// 🎨 Đồ hoạ: Mới — the PlayCanvas renderer (its own chunk; the three.js one above stays as Cũ / fallback).
const PcDuelScene = dynamic(() => import('./pc/pc-duel-scene').then((m) => m.PcDuelScene), {
  ssr: false,
  loading: () => null,
})

/** The PlayCanvas scene threw while starting (no WebGL, lost context, assets): report it, show nothing. */
class RendererBoundary extends Component<{ onError: (err: Error) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }
  componentDidCatch(err: Error, info: ErrorInfo) {
    console.warn('[pc] renderer fell back to three.js', err.message, info.componentStack?.slice(0, 200))
    this.props.onError(err)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** sessionStorage: the PlayCanvas renderer failed to start in this tab (use the three.js one). */
const PC_FAILED_KEY = 'doodle-duel-pc-failed'

export type BattleMode = Difficulty | 'practice'
export type HandSensitivity = 'low' | 'mid' | 'high'
export type CameraLens = 'normal' | 'ultra'

export interface BattleSettings {
  mode: BattleMode
  hazards: boolean
  /** Hazards switched off one by one in the lobby (a mode's only hazard still happens). */
  hazardsOff?: HazardId[]
  useHand: boolean
  useGyro: boolean
  sound: boolean
  /** Sound-effect volume 0..1 (default 1). */
  sfxVolume?: number
  /** Procedural arena music (only while sound is on). */
  music: boolean
  glove: GloveId
  /** Lens actually opened (a 0.5× ultra-wide sees the hand smaller). */
  lens: CameraLens
  sensitivity: HandSensitivity
  /** Đấu trường (looks only). */
  arena: ArenaChoice
  /** One-off message to show when the duel opens (e.g. the 0.5× lens wasn't available). */
  notice: string | null
  /** Luyện tập: only these weapons are dealt to you (empty / missing = the whole arsenal). */
  practiceDeck?: string[]
  /** Tay trái: the on-screen hand is a left hand and rests on the left. */
  leftHanded?: boolean
  /** 🎁 Hộp Quà Bí Ẩn floats into the arena now and then (default on). */
  gifts?: boolean
  /** Sự kiện mùa: extra match rules (deal weights, hazard pool). */
  rules?: Partial<MatchRules>
  /** Rung on hits / blocks / the result (default on). */
  haptics?: boolean
  /** Cỡ bàn tay: on-screen hand size (see lib/games/doodle-duel/hand-size.ts). */
  handScale?: number  /** 👀 Phòng bạn bè: see opponents' drawings live (default on; ⏸ menu toggles it). */
  inkLive?: boolean
  /** 🎨 Đồ hoạ: Mới (PlayCanvas, default) / Cũ (three.js); ⏸ menu switches it. */
  graphics?: GraphicsChoice
  /** 📊 Bảng FPS (default off; ⏸ menu toggles it). */
  showFps?: boolean
  /** 💬 Hướng dẫn: magic-smoke hints (default on; ⏸ menu toggles it). */
  hints?: boolean
}

/** A multiplayer match: the host runs the game, the guest mirrors it. */
export interface NetSession {
  role: 'host' | 'guest'
  link: PeerLink<NetMessage>
  seed: number
  hazards: boolean
  me: PlayerCard
  rival: PlayerCard
  /** Room rule "📷 Chỉ vẽ bằng cam AR": screen touches never draw / swing / throw (both phones). */
  arOnly?: boolean
  /** What the rival's build understands (from its `hello`); an older build without 'heroes' never gets dealt the hero items. */
  rivalCaps?: NetCap[] | null
  /**
   * Party room (2–6 players in a circle; both builds announce 'party'). The host runs the
   * engine on its own seat view and broadcasts the WORLD; guests turn it into theirs.
   * `link` is then: guest → the link to the host; host → all guests as one (status, emotes, leave).
   */
  party?: PartyNet | null
}

export interface PartyNet {
  start: PartyStart
  /** Host: the link to the guest on each seat (index = seat; seat 0 = the host itself: null). */
  links: (PeerLink<NetMessage> | null)[]
  /** Host: one message to every guest (one shared copy through the relay). */
  broadcast: (msg: NetMessage, opts?: SendOptions) => void
}

/** One floor of a Leo Tháp climb. */
export interface TowerFloorSession {
  /** 0-based floor and how many there are. */
  floor: number
  floors: number
  title: string
  hp: number
  maxHp: number
  mods: Partial<FighterMods>
  botHpMul: number
  onWin: (hpLeft: number) => void
  onLose: () => void
}

/** Thử Thách Hôm Nay: the day's seed and merged mutators. */
export interface DailyMatchSession {
  title: string
  seed: number
  setup: DailySetup
  onFinish: (won: boolean, durationMs: number) => void
}

interface BattleProps {
  settings: BattleSettings
  stream: MediaStream | null
  mirrored: boolean
  onExit: () => void
  onRematch: () => void
  /** Set for a match against a friend on another phone. */
  net?: NetSession | null
  /** Set while climbing Leo Tháp. */
  tower?: TowerFloorSession | null
  daily?: DailyMatchSession | null
  /** Đấu Trùm: a three-phase boss. */
  boss?: BossMatchSession | null
  /** Hướng dẫn chơi: practice against the dummy with guided steps. */
  tutorial?: boolean
  /** Tập Đỡ Đòn: a timed shields-only drill. */
  drill?: DrillSession | null
  /** A quick setting changed in the ⏸ menu (the lobby saves it). */
  onSettingsChange?: (patch: Partial<QuickSettings>) => void
  /**
   * ⏸ menu: reopen the camera with the other lens (1x / 0.5x) mid-match. Resolves with the lens
   * that actually opened (and a note when the wide lens wasn't available), or null if no camera opened.
   */
  onSwitchLens?: (lens: CameraLens) => Promise<{ lens: CameraLens; note: string | null } | null>
}

/** Tập Đỡ Đòn: the lobby's best, and where the score goes (returns true for a new best). */
/** What floats up when a summoned creature is knocked out. */
const CREATURE_DOWN: Record<string, string> = {
  'lucky-cat': '💥 Mèo chạy mất!',
  'cat-fortune': '💥 Mèo chạy mất!',
  hornets: '💥 Ong tan đàn!',
  'tho-ngoc': '💥 Thỏ về cung trăng!',
  'ong-gia-noel': '💥 Ông già Noel bay mất!',
  'ong-gia-tuyet': '💥 Ông Già Tuyết tan chảy!',
}

export interface DrillSession {
  /** shield = Tập Đỡ Đòn (you defend), aim = Tập Bắn Bia (you attack a shield-holding dummy). */
  kind: DrillKind
  best: number
  onFinish: (score: DrillScore, aim: AimScore) => boolean
}

/** Đấu Trùm: which boss, and where to report the result (phase = furthest phase reached, 0-based). */
export interface BossMatchSession {
  spec: BossSpec
  /** 😈 Ác Mộng: `spec` is already the harder version; this only marks it for the profile. */
  nightmare?: boolean
  onFinish: (won: boolean, durationMs: number, phase: number) => void
  /** Đại Chiến Trùm: one fight of a run through every boss. */
  rush?: {
    stage: number
    stages: number
    hp: number
    maxHp: number
    bossHpMul: number
    onNext: (hpLeft: number, durationMs: number) => void
    onEnd: () => void
  }
}

const ME = PLAYER_ID
const WEAPON_IDS = new Set(WEAPONS.map((w) => w.id))
const OPP = OPPONENT_ID
/** Party host: a guest whose link stays 'lost' this long (ms) is out of the match. */
const PARTY_DROP_GRACE_MS = 8000
/** Wind pushes your drawing sideways at this many px per second. */
const WIND_DRIFT_PX_PER_S = 110
/** How much further the virtual hand moves than the real one. */
const SENSITIVITY_GAIN: Record<HandSensitivity, number> = { low: 1, mid: 1.25, high: 1.55 }
/** Keep using the last hand for this long when the tracker briefly loses it. */
const HAND_LOST_GRACE_MS = 260
/** Half-life of the on-screen hand catching up with the (30 fps) tracker, so it moves at 60 fps. */
const HAND_DISPLAY_HALF_LIFE_MS = 22
/** The drawn hand is shrunk around the palm by this much so it hides less of the arena. */
const HAND_DISPLAY_SCALE = 0.8
/** Drop the stroke's last few ms when the pen lifts in the air (the finger curling leaves a hook). */
const AIR_TAIL_TRIM_MS = 170
/** Time runs this much slower for a moment after big hits. */
const HIT_STOP_SCALE = 0.3

/** Keyboard focus ring for HUD / menu buttons (chrome palette). */
const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-[#08080E]'

const CATEGORY_ICON: Record<WeaponCategory, string> = { attack: '⚔️', defense: '🛡️', support: '💚', summon: '🐉' }

const SCAM_ADS = [
  { title: '🎉 CHÚC MỪNG!!!', body: 'Bạn là người thứ 1.000.000 truy cập! Nhận ngay iPhone 99 Pro Max' },
  { title: '💸 VAY TIỀN 5 PHÚT', body: 'Không cần thế chấp, chỉ cần CCCD + mật khẩu ngân hàng 🙂' },
  { title: '😱 BÁC SĨ SỐC', body: 'Mẹo giảm 10kg trong 1 đêm chỉ với vỏ chuối!' },
  { title: '🎁 TRÚNG THƯỞNG 1 TỶ', body: 'Bấm vào đây để nhận, chỉ còn 00:00:03 giây!' },
]

const STATUS_LABEL: Record<string, string> = {
  stun: '💫 Choáng!',
  stink: '🤢 Bốc mùi!',
  haste: '⚡ Tăng tốc!',
  regen: '🍜 Hồi máu dần…',
  soaked: '💦 Ướt sũng — vẽ chậm!',
  spicy: '🌶️ Cay xé lưỡi — đánh đau hơn!',
  chill: '🥶 Lạnh cóng — bài quay chậm!',
  webbed: '🕸️ Dính tơ — không né được, ném chậm!',
}

// ── HUD snapshot (10 Hz) ─────────────────────────────────────

interface HudFighter {
  name: string
  avatar: string
  hp: number
  maxHp: number
  cards: { weaponId: string; ready: boolean }[]
  /** left/total: ms until a defensive item fades (null = kept until used). */
  held: { weaponId: string; left: number | null; total: number; ammo: number; charges: number } | null
  intent: { weaponId: string; progress: number } | null
  combo: number
  /** Share (1 → 0) of the combo window left before the combo fades. */
  comboLeft: number
  /** Drawing cooldown: ms left and its full length. */
  drawCooldown: { left: number; total: number } | null
  /** Nghiêng & né: cooldown ms left (0 = ready) and which ways a step fits (+x = right on your screen). */
  dodge: { left: number; canLeft: boolean; canRight: boolean }
  stun: boolean
  stink: boolean
  haste: boolean
  soaked: boolean
  spicy: boolean
  chill: boolean
}

interface Hud {
  phase: GameState['phase']
  countdown: number
  me: HudFighter
  opp: HudFighter
  hazard: HazardId | null
  hazardLeft: number
  /** Timed matches: ms left (null = no clock). */
  timeLeft: number | null
  bowCharge: number
  /** Repulsor-style blast: charge 0–1 while holding. */
  blastCharge: number
  eatProgress: number
  /** Live guess of what you're drawing right now. */
  match: { slot: number; quality: number } | null
  /** What the game thinks your real hand is doing (camera mode). */
  handPose: HandPose | 'none' | null
}

const POSE_LABEL: Record<HandPose | 'none', string> = {
  point: '☝️ đang vẽ',
  grab: '✊ nắm',
  pinch: '🤏 chụm',
  open: '✋ xòe',
  peace: '✌️',
  other: '🤙',
  none: '…',
}

/** Touch rest spot: worn gauntlets rest a little higher so the wrist device shows above the panel. */
function restHolding(w: Weapon | null): boolean | 'worn' {
  if (!w) return false
  return holdFor(w).grip === 'worn' ? 'worn' : true
}

/** Could f step that way, ignoring the cooldown (the button shows that as its own ring)? */
function canDodgeNow(state: GameState, f: Fighter, dir: 1 | -1): boolean {
  return canDodge(state, { ...f, dodgeReadyAt: 0 }, dir)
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
          left: f.held.expiresAt === null ? null : Math.max(0, f.held.expiresAt - state.time),
          total: f.held.expiresAt === null ? 1 : Math.max(1, f.held.expiresAt - f.held.since),
          ammo: f.held.ammo,
          charges: f.held.charges,
        }
      : null,
    intent: f.intent
      ? { weaponId: f.intent.weaponId, progress: (state.time - f.intent.startedAt) / Math.max(1, f.intent.castAt - f.intent.startedAt) }
      : null,
    combo: f.combo,
    comboLeft: comboTimeLeft(f.combo, f.comboUntil, state.time),
    drawCooldown:
      f.drawReadyAt > state.time && f.held
        ? { left: f.drawReadyAt - state.time, total: Math.max(1, f.drawReadyAt - f.held.since) }
        : f.drawReadyAt > state.time
          ? { left: f.drawReadyAt - state.time, total: f.drawReadyAt - state.time }
          : null,
    dodge: { left: dodgeCooldownLeft(state, f), canLeft: canDodgeNow(state, f, -1), canRight: canDodgeNow(state, f, 1) },
    stun: hasStatus(state, f, 'stun'),
    stink: hasStatus(state, f, 'stink'),
    haste: hasStatus(state, f, 'haste'),
    soaked: hasStatus(state, f, 'soaked'),
    spicy: hasStatus(state, f, 'spicy'),
    chill: hasStatus(state, f, 'chill'),
  }
}

/** `?foes=N` in practice: the extra dummies beyond the first (N clamped to 1–4). */
function extraPracticeFoes(param: string | null): FighterSpec[] {
  const n = Math.max(1, Math.min(4, Math.floor(Number(param)) || 1))
  return Array.from({ length: n - 1 }, (_, k) => ({ id: `${OPP}${k + 2}`, name: `Bù Nhìn ${k + 2}`, avatar: '🎃', team: 1, isBot: true, maxHp: 300 }))
}

/** Who the player is attacking (the only opponent, or the chosen one among several). */
function targetIdOf(state: GameState): string {
  const me = getFighter(state, ME)
  const t = me && enemyOf(state, me)?.id
  if (t) return t
  if (getFighter(state, OPP)) return OPP
  // Party with every opponent out (or a teams win): show the last one standing against me, else anyone.
  const other = state.fighters.find((f) => f.id !== ME && (!me || f.team !== me.team)) ?? state.fighters.find((f) => f.id !== ME)
  return other?.id ?? OPP
}

function snapshot(rt: Runtime, match: Hud['match'], handPose: Hud['handPose'] = null): Hud {
  const { state } = rt
  return {
    phase: state.phase,
    countdown: Math.max(0, Math.ceil((state.countdownEndsAt - state.time) / 1000)),
    me: snapshotFighter(state, ME),
    // Several opponents: the top bar follows the one you're attacking.
    opp: snapshotFighter(state, targetIdOf(state)),
    hazard: state.hazard?.id ?? null,
    hazardLeft: state.hazard ? Math.max(0, state.hazard.endsAt - state.time) : 0,
    timeLeft: state.endsAt !== null && state.phase === 'fight' ? Math.max(0, state.endsAt - state.time) : null,
    bowCharge: rt.bowCharge,
    blastCharge: HERO_LIVE.charge,
    eatProgress: rt.eatProgress,
    match,
    handPose,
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
  crit: boolean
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

interface ReadySlot {
  i: number
  glyph: GlyphId
  weaponId: string
}

function readySlots(state: GameState, f: Fighter): ReadySlot[] {
  return f.cards
    .map((s, i) => ({ i, glyph: getWeapon(s.weaponId).glyph, weaponId: s.weaponId, ready: isSlotReady(state, s) }))
    .filter((s) => s.ready)
}

/** Two cards with the same picture must not cancel each other out in recognition. */
function uniqueGlyphs(slots: ReadySlot[]): GlyphId[] {
  const out: GlyphId[] = []
  for (const s of slots) if (out.indexOf(s.glyph) < 0) out.push(s.glyph)
  return out
}

/** The card a recognised picture means — with twins, the one that fuses with what you hold. */
function pickSlot(slots: ReadySlot[], glyph: GlyphId, heldId: string | undefined): ReadySlot | undefined {
  const same = slots.filter((s) => s.glyph === glyph)
  return (heldId ? same.find((s) => fusionOf(heldId, s.weaponId)) : undefined) ?? same[0]
}

/** Luyện tập deck → deal weights: picked weapons only. */
function practiceDeckWeights(ids: string[] | undefined): Record<string, number> | null {
  const picked = (ids ?? []).filter((id) => WEAPON_IDS.has(id))
  if (!picked.length) return null
  return Object.fromEntries(WEAPONS.map((w) => [w.id, picked.includes(w.id) ? 1 : 0]))
}

function lookFor(mode: BattleMode): OpponentLook {
  return mode === 'practice' ? 'dummy' : DIFFICULTIES[mode].look
}

export function Battle({ settings, stream, mirrored, onExit, onRematch, net = null, tower = null, daily = null, boss = null, tutorial = false, drill = null, onSettingsChange, onSwitchLens }: BattleProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  /** Top HUD (bars, net chips, party strip, target chips) and its height, so prompts can sit under it. */
  const topHudRef = useRef<HTMLDivElement>(null)
  const [topHudH, setTopHudH] = useState(0)
  /** Cài đặt nhanh (⏸ menu): start from the lobby's, change live — never touches the match itself. */
  const [quick, setQuick] = useState<QuickSettings>(() => quickFrom(settings))
  // 🎨 Đồ hoạ: which 3D renderer draws the duel. ?gfx= beats the setting; once the PlayCanvas
  // scene fails to start in this tab, the three.js scene takes over (and stays for the session).
  const [pcFailed, setPcFailed] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(PC_FAILED_KEY) === '1'
    } catch {
      return false
    }
  })
  const usePc = chooseRenderer({ choice: quick.graphics, search: typeof window !== 'undefined' ? window.location.search : '', pcFailed }) === 'pc'
  const onPcError = useCallback(() => {
    setPcFailed(true)
    try {
      window.sessionStorage.setItem(PC_FAILED_KEY, '1')
    } catch {
      /* storage off: falls back for this match only */
    }
  }, [])
  const cardRowRef = useRef<HTMLDivElement>(null)
  const usePcRef = useRef(usePc)
  usePcRef.current = usePc
  const quickRef = useRef(quick)
  quickRef.current = quick
  const inkRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const rtRef = useRef<Runtime>(createRuntime(createGame({ seed: 1, hazardsEnabled: false }, []), lookFor(settings.mode)))
  const botRef = useRef<BotBrain | null>(null)
  const collectorRef = useRef(new StrokeCollector())
  const controllerRef = useRef(new HandController())
  const strokeStartRef = useRef(0)
  const trackerRef = useRef<HandTracker | null>(null)
  const airPenRef = useRef(new AirPen())
  // Siêu Anh Hùng hand signs (camera) + the touch double-tap snap.
  const signRef = useRef({ tracker: new SignTracker(), snap: new SnapDetector(), gate: new SignPenGate(), tap: new DoubleTap(), raw: null as ReturnType<typeof classifySign>, lastSignAt: -1e9, heldKey: '', heldSince: 0, hintAt: -1e9 })
  /** The sign the glove shows (touch: briefly after firing a sign item; camera: while you make it). */
  const shownSignRef = useRef<{ sign: HandSign | null; until: number }>({ sign: null, until: 0 })
  const lmFilterRef = useRef(new PointSetFilter())
  const depthFilterRef = useRef(new OneEuro({ minCutoff: 1, beta: 4, dCutoff: 1 }))
  /** Camera hand: filtered landmarks (screen px, after reach gain) and the eased copy that is drawn. */
  /** Latest palm position in the camera picture, for the corner hand monitor. */
  const handMonRef = useRef<MonitorSample | null>(null)
  const camHandRef = useRef<{
    frame: HandFrame | null
    seenAt: number
    screen: Landmark[] | null
    display: Landmark[] | null
    depth: number
    palmNorm: number
    pose: HandPose | 'none'
  }>({ frame: null, seenAt: -1e9, screen: null, display: null, depth: 0.5, palmNorm: 0.15, pose: 'none' })
  const airRef = useRef<{ pen: AirPenFrame | null; tip: { x: number; y: number } | null }>({ pen: null, tip: null })
  const inkSourceRef = useRef<'air' | 'touch'>('touch')
  const slowUntilRef = useRef(0)
  /** When the last 'perfect-block' event was shown (its paired blocked/reflected skip their caption). */
  const perfectBlockAtRef = useRef(-1)
  /** Camera mode: 0 = drawn hand shrinks around the palm, 1 = around the index tip (while drawing). */
  const camTipWeightRef = useRef(0)
  /** heldSince of the bot weapon we already announced as "waiting out your shield". */
  const waitToastRef = useRef(-1)
  /** Đỡ Hoàn Hảo coaching tip: read / write its small saved counter. */
  const updateShieldHint = useCallback((fn: (s: ShieldHintState) => ShieldHintState) => {
    try {
      const next = fn(parseShieldHint(window.localStorage.getItem(SHIELD_HINT_KEY)))
      window.localStorage.setItem(SHIELD_HINT_KEY, JSON.stringify(next))
    } catch {
      /* storage off: no tip bookkeeping */
    }
  }, [])
  /** performance.now() of the rival's last successful side-step (its "miss" then isn't your bad aim). */
  const oppDodgedAtRef = useRef(-1e9)
  /** Gyro look-around yaw (radians); the side-step's own turn is added on top each frame. */
  const lookYawRef = useRef(0)
  const touchRef = useRef<TouchState>({ x: 0, y: 0, down: false, seen: false, lastAt: -1e9 })
  const touchQueueRef = useRef<{ t: number; x: number; y: number; down: boolean; start?: boolean }[]>([])
  const gestureRef = useRef<{ down: boolean; weapon: boolean }>({ down: false, weapon: false })
  const inkFlashRef = useRef<{ points: StrokePoint[]; ok: boolean; born: number } | null>(null)
  const aimRef = useRef<{ x: number; y: number } | null>(null)
  /** Stabilised gyro look-around: sensor events go in, one smoothed camera angle per frame comes out. */
  const gyroRef = useRef<LookFilter>(new LookFilter())
  const lastHudRef = useRef(0)
  const lastCountdownRef = useRef(-1)
  const toastIdRef = useRef(0)
  const lastToastAtRef = useRef<Record<string, number>>({})
  const placedRef = useRef<PlacedFloater[]>([])
  const heartRef = useRef(0)
  const lastZapRef = useRef(0)
  const handSeenRef = useRef(false)
  const tickRef = useRef<(dtMs: number, now: number) => void>(() => {})
  /** Tạm dừng (offline only): the tick skips the simulation while the menu is open. */
  const pausedRef = useRef(false)
  // ── Onboarding: loading screen, camera failure, hand hint, first-draw ghost ──
  const [codeReady, setCodeReady] = useState(false)
  const [sceneLive, setSceneLive] = useState(false)
  const sceneLiveRef = useRef(false)
  const loadStartRef = useRef(0)
  const [loadNow, setLoadNow] = useState(0)
  const [loaderGone, setLoaderGone] = useState(false)
  const [tipOffset, setTipOffset] = useState(0)
  const [tipDay] = useState(() => dayNumber(new Date()))
  /** "Camera" was picked but didn't open: why (read once, from the lobby's attempt). */
  const [camFail, setCamFail] = useState(() => (stream ? null : peekCameraFailure()))
  // The lens in use (the ⏸ menu can switch it mid-match); a ref for the hand-tracking loop.
  const [lensNow, setLensNow] = useState<CameraLens>(settings.lens)
  const lensRef = useRef<CameraLens>(settings.lens)
  lensRef.current = lensNow
  const [lensBusy, setLensBusy] = useState(false)
  const [lensNote, setLensNote] = useState<string | null>(null)
  // Offline it's a card that holds the countdown; online (the rival can't be paused) just a toast.
  const camFailRef = useRef(camFail !== null && camFail !== 'declined' && !net)
  const [handTrack, setHandTrack] = useState<HandTrackState>('off')
  const handTrackRef = useRef<HandTrackState>('off')
  const [inkActive, setInkActive] = useState(false)
  const inkActiveRef = useRef(false)
  const [tutFlash, setTutFlash] = useState<(TutorialFeedback & { key: number }) | null>(null)
  const [castBefore, setCastBefore] = useState(true)
  const [castThisMatch, setCastThisMatch] = useState(false)
  // Multiplayer plumbing.
  /** Inbound messages (with the sender's seat: party host; else 1), applied at the start of the next tick. */
  const netInboxRef = useRef<{ m: NetMessage; seat: number }[]>([])
  const netOutEventsRef = useRef<GameEvent[]>([])
  const lastSnapSentRef = useRef(0)
  const lastHandSentRef = useRef(0)
  const sentIntentRef = useRef<string | null>(null)
  /** What the player did this match, for the profile / achievements. */
  const matchLogRef = useRef({ startedAt: 0, perfects: 0, bestCombo: 0, weapons: [] as string[], eats: 0, fusions: 0, gifts: 0, cleared: 0, recorded: false })
  const [unlocks, setUnlocks] = useState<Achievement[]>([])
  const [questsDone, setQuestsDone] = useState<{ list: QuestDef[]; all: boolean; streak: number }>({ list: [], all: false, streak: 0 })
  const [rankResult, setRankResult] = useState<RankResult | null>(null)
  // The bot's speech bubble (flavour; bot matches only).
  const [quip, setQuip] = useState<{ text: string; key: number } | null>(null)
  // Tutorial.
  const [tutStep, setTutStep] = useState<TutorialStepId>('draw')
  const tutRef = useRef<TutorialStepId>('draw')
  const dummyPlanRef = useRef<{ stage: 'wait' | 'intent' | 'held'; at: number }>({ stage: 'wait', at: 0 })
  const goTutorialStep = useCallback(
    (next: TutorialStepId, now: number) => {
      const fb = tutorialFeedback(tutRef.current, next)
      if (fb) setTutFlash({ ...fb, key: now })
      tutRef.current = next
      setTutStep(next)
      const state = rtRef.current.state
      const me = getFighter(state, ME)
      if (me) me.drawReadyAt = 0
      if (next === 'shield') dummyPlanRef.current = { stage: 'wait', at: now + 1200 }
      if (next === 'eat' && me && me.hp > TUTORIAL_HURT_HP) me.hp = TUTORIAL_HURT_HP
      if (next === 'done') {
        sfx.win()
        try {
          window.localStorage.setItem(TUTORIAL_DONE_KEY, '1')
        } catch {
          /* storage off */
        }
      } else sfx.heal()
    },
    []
  )
  // Online quick chat.
  const [emoteOpen, setEmoteOpen] = useState(false)
  const [myEmote, setMyEmote] = useState<{ text: string; key: number } | null>(null)
  const lastEmoteRef = useRef(-1e9)
  const showEmote = useCallback((who: 'me' | 'rival', text: string) => {
    const key = performance.now()
    if (who === 'rival') {
      setQuip({ text, key })
      window.setTimeout(() => setQuip((q) => (q?.key === key ? null : q)), 2800)
    } else {
      setMyEmote({ text, key })
      window.setTimeout(() => setMyEmote((q) => (q?.key === key ? null : q)), 2200)
    }
  }, [])
  const sendEmote = (id: EmoteId) => {
    const now = performance.now()
    if (!net || now - lastEmoteRef.current < EMOTE_COOLDOWN_MS) return
    lastEmoteRef.current = now
    net.link.send({ t: 'emote', id })
    const em = EMOTES.find((x) => x.id === id)
    if (em) showEmote('me', `${em.emoji} ${em.text}`)
    setEmoteOpen(false)
  }
  const quipRef = useRef({ lastAt: -1e9, lowSaid: false })
  const botQuips = boss ? boss.spec.quips : !net && settings.mode !== 'practice' ? DIFFICULTIES[settings.mode as Difficulty].style.quips : null
  const say = useCallback(
    (moment: QuipMoment, chance = 1, force = false) => {
      if (!botQuips || Math.random() > chance) return
      const now = performance.now()
      if (!force && now - quipRef.current.lastAt < 4000) return
      quipRef.current.lastAt = now
      const lines = botQuips[moment]
      const key = now
      setQuip({ text: lines[Math.floor(Math.random() * lines.length)], key })
      window.setTimeout(() => setQuip((q) => (q?.key === key ? null : q)), 2800)
    },
    [botQuips]
  )
  const [netStatus, setNetStatus] = useState<LinkStatus | null>(net ? net.link.status : null)
  const [rivalWantsRematch, setRivalWantsRematch] = useState(false)
  const [askedRematch, setAskedRematch] = useState(false)
  const isHost = net?.role === 'host'
  const isGuest = net?.role === 'guest'
  /** AR-only room: only the camera hand plays (see lib/games/doodle-duel/ar-only.ts). */
  const arOnly = !!net?.arOnly
  /** Several opponents: the chips row (empty with one opponent). */
  const [targets, setTargets] = useState<TargetChip[]>([])
  const targetsKeyRef = useRef('')
  /** A tapped target chip holds against the gyro aim until this performance.now() time. */
  const manualTargetUntilRef = useRef(0)
  // ── Party room (2–6 players in a circle) ──
  const party = net?.party ?? null
  /** My seat, the host's world team (to convert its view), and the frame to read world events in. */
  const partyRef = useRef<{ you: number; hostTeam: number; frame: SeatFrame | null; n: number } | null>(null)
  /** Live ink of the other players, by fighter id in my view. */
  const inkBoardsRef = useRef<Record<string, InkBoard>>({})
  /** My own drawing going out: which collector stroke is streaming, and its points so far (card space). */
  const inkOutRef = useRef<{ sender: InkSender; stroke: number | null; pts: InkPoint[]; had: boolean; lastAt: number }>({ sender: newInkSender(), stroke: null, pts: [], had: false, lastAt: 0 })
  /** Host: which seats want to see the others' ink (their 👀 switch). */
  const wantsInkRef = useRef<Record<number, boolean>>({})
  /** Finishing place of everyone knocked out (fighter id in my view). */
  const placesRef = useRef<Record<string, number>>({})
  const [strip, setStrip] = useState<StripEntry[]>([])
  const stripKeyRef = useRef('')
  const tagsUpdaterRef = useRef<((now: number) => void) | null>(null)
  /** "Face the middle of the circle" card (party, before the fight). */
  const [calibrating, setCalibrating] = useState(!!party)
  const [myPlace, setMyPlace] = useState<number | null>(null)
  /** Host: when each seat's link went 'lost' (forfeit after a grace period). */
  const lostAtRef = useRef<Record<number, number>>({})
  /** Host: seats already out because their phone left. */
  const goneSeatsRef = useRef<Set<number>>(new Set())
  /** ?net=local test hook: a fixed look yaw (deg, + = left) instead of the gyro. */
  const debugYawRef = useRef<number | null>(null)
  /** Who asked for a rematch (party: names). */
  const [rematchNames, setRematchNames] = useState<string[]>([])
  /** The other players' ids in my view (their world ids). */
  const partyOthers = useMemo(() => (party ? party.start.players.map((_, k) => partyId(k)).filter((_, k) => k !== party.start.you) : []), [party])

  const [hud, setHud] = useState<Hud | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [banner, setBanner] = useState<{ emoji: string; text: string; key: number } | null>(null)
  const [handStatus, setHandStatus] = useState<HandStatus>(settings.useHand && stream ? 'loading' : 'off')
  const [handSeen, setHandSeen] = useState(false)
  const [gyroActive, setGyroActive] = useState(false)
  const [ad, setAd] = useState<{ title: string; body: string; corner: number } | null>(null)
  const [momCall, setMomCall] = useState<'ringing' | 'answered' | null>(null)
  // Thả Đèn Trời: sky lanterns drift up over the drawing area; tap each to let it go.
  const [skyLanterns, setSkyLanterns] = useState<{ id: number; x: number; delay: number; gone: boolean }[] | null>(null)
  // Kính Đóng Băng: the screen frosts over; your hand (or finger) wipes it clean.
  const [frost, setFrost] = useState(false)
  const frostCanvasRef = useRef<HTMLCanvasElement>(null)
  const frostRef = useRef<{ grid: FrostGrid; painted: boolean; melted: boolean; last: { x: number; y: number } | null } | null>(null)
  // Múa Lân: a lion dance prances across the screen until you tap it (lì xì) or it's over.
  const [lion, setLion] = useState<'dancing' | 'leaving' | null>(null)
  const [cardsShake, setCardsShake] = useState(0)
  /** Hợp Thể on touch: the next press draws (instead of using the held weapon). */
  const [drawArmed, setDrawArmed] = useState(false)
  const drawArmRef = useRef(false)
  const armDraw = (on: boolean) => {
    drawArmRef.current = on
    setDrawArmed(on)
  }
  const [hurtKey, setHurtKey] = useState(0)
  /** Bumps on every hit I land → the opponent's HP bar flashes (and shakes unless reduced motion). */
  const [oppHitKey, setOppHitKey] = useState(0)
  const [result, setResult] = useState<MatchOutcome | null>(null)
  /** The in-match menu (⏸). Offline it also freezes the match; online the duel keeps going. */
  const [menuOpen, setMenuOpen] = useState(false)
  const replayRef = useRef<HTMLButtonElement>(null)
  // Tập Đỡ Đòn: running tally + the final score shown on the result card.
  const drillRef = useRef<DrillScore & AimScore & { ramped: boolean; sent: boolean }>({ blocks: 0, reflects: 0, hits: 0, damage: 0, landed: 0, stopped: 0, ramped: false, sent: false })
  const [drillResult, setDrillResult] = useState<{ score: DrillScore; aim: AimScore; newBest: boolean } | null>(null)
  const aimDrill = drill?.kind === 'aim'
  const reportRef = useRef<MatchReport>(emptyReport())
  const [report, setReport] = useState<MatchReport | null>(null)
  const musicRef = useRef<MusicPlayer | null>(null)
  const glove = getGlove(settings.glove)
  // Online / daily: from the seed so everyone sees the same place.
  const [arenaId] = useState<ArenaId>(() =>
    net
      ? arenaForSeed(net.seed)
      : daily
        ? arenaForSeed(daily.seed)
        : boss?.spec.arena && settings.arena === 'random'
          ? boss.spec.arena
          : resolveArena(settings.arena, Math.random())
  )
  const [quality] = useState<'high' | 'low'>(() =>
    typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4 ? 'low' : 'high'
  )

  const pushToast = useCallback((text: string, tone: Toast['tone'] = 'info', throttleKey?: string) => {
    if (!text) return
    // Keyed toasts: once per 2.5s. Everything else: the same text at most once per 1.5s.
    const now = performance.now()
    if (throttleKey ? !toastAllowed(lastToastAtRef.current, throttleKey, now, 2500) : !toastAllowed(lastToastAtRef.current, `t:${text}`, now)) return
    const id = ++toastIdRef.current
    setToasts((t) => [...t.slice(-2), { id, text, tone }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 1900)
  }, [])

  // 💬 Hướng dẫn: advice rises in a puff of magic smoke (top right) instead of the toast lane,
  // one at a time and never nagging; the ⏸ menu turns it off. Feedback (hits, misses…) stays a toast.
  const hintQRef = useRef(createHintQueue())
  const [wisp, setWisp] = useState<HintItem | null>(null)
  const syncWisp = useCallback(() => {
    const item = hintTick(hintQRef.current, performance.now())
    setWisp((w) => (w?.id === item?.id ? w : item))
  }, [])
  const pushHint = useCallback(
    (text: string, key?: string, limit?: number) => {
      if (!quickRef.current.hints) return
      if (hintPush(hintQRef.current, text, performance.now(), key, limit)) syncWisp()
    },
    [syncWisp],
  )
  useEffect(() => {
    const id = window.setInterval(syncWisp, 250)
    return () => window.clearInterval(id)
  }, [syncWisp])
  useEffect(() => {
    if (quick.hints) return
    hintClear(hintQRef.current)
    syncWisp()
  }, [quick.hints, syncWisp])
  // 👁️ "I'm watching you" sign → look straight at the opponent again.
  const watchRef = useRef(createWatchGesture())
  const watchBusyRef = useRef(false)
  const watchArmedRef = useRef(false)
  const [watchFx, setWatchFx] = useState(0)

  const floatAt = useCallback((text: string, world: Vec3, color: string, size = 28, crit = false) => {
    const cam = rtRef.current.cam
    const s = worldToScreen(cam, world)
    if (s.behind) return
    const id = ++toastIdRef.current
    const now = performance.now()
    // Keep long labels on a 390px screen: clamp by the label's rough half-width, not a fixed 30px.
    const half = Math.min(cam.width / 2 - 8, Math.max(30, text.length * size * 0.28))
    const x = Math.max(half + 8, Math.min(cam.width - half - 8, s.x))
    // Stack instead of overlapping when several labels pop at once.
    const y = placeFloater(placedRef.current, x, Math.max(80, Math.min(cam.height - 160, s.y)), size, now)
    placedRef.current = [...placedRef.current.filter((p) => now - p.born < 1100).slice(-7), { x, y, size, born: now }]
    setFloaters((f) => [...f.slice(-7), { id, text, x, y, color, size, crit }])
    window.setTimeout(() => setFloaters((f) => f.filter((x2) => x2.id !== id)), 1100)
  }, [])

  // ── create the match ───────────────────────────────────────
  useEffect(() => {
    setMuted(!quickRef.current.sound)
    setSfxVolume(quickRef.current.sfxVolume)
    const practice = settings.mode === 'practice' && !net
    const spec = practice || net ? null : DIFFICULTIES[settings.mode as Difficulty]
    let state: GameState
    if (net?.party) {
      // Party: everyone builds the host's WORLD from the same start, then looks at it from their seat.
      const ps = net.party.start
      const world = createPartyGame({
        seed: net.seed,
        hazards: net.hazards,
        gifts: ps.rules.gifts,
        mode: ps.mode,
        players: ps.players,
        teams: ps.teams,
        rules: net.role === 'host' ? { hazardPool: resolveHazardPool(null, settings.hazardsOff ?? []) } : undefined,
      })
      partyRef.current = { you: ps.you, hostTeam: ps.teams[0] ?? 0, frame: seatFrame(world, ps.you), n: ps.players.length }
      state = toSeatView(world, ps.you)
    } else if (net) {
      // Both phones build the same match from the host's point of view; the guest then turns it around.
      const host = net.role === 'host' ? net.me : net.rival
      const guest = net.role === 'host' ? net.rival : net.me
      // The host's hazard switches decide the room: the guest mirrors the host's snapshots (rules included).
      const hostRules = net.role === 'host' ? { hazardPool: resolveHazardPool(null, settings.hazardsOff ?? []), weaponWeights: heroWeightsFor(net.rivalCaps) } : undefined
      const hostView = createGame({ seed: net.seed, hazardsEnabled: net.hazards, pvp: true, gifts: net.role === 'host' && settings.gifts !== false, rules: hostRules }, [
        { id: ME, name: host.name, avatar: host.avatar, team: 0, isBot: false },
        { id: OPP, name: guest.name, avatar: guest.avatar, team: 1, isBot: false },
      ])
      state = net.role === 'host' ? hostView : mirrorState(hostView)
    } else if (drill) {
      state = createGame({ seed: (Date.now() & 0x7fffffff) | 0, hazardsEnabled: false, gifts: false, timeLimitMs: DRILL_MS }, [
        { id: ME, name: 'Bạn', avatar: '🫵', team: 0, isBot: false, maxHp: DRILL_PLAYER_HP, deck: drill.kind === 'aim' ? aimPlayerDeck() : playerDrillDeck() },
        drill.kind === 'aim'
          ? { id: OPP, name: 'Bù Nhìn Cầm Khiên', avatar: '🛡️', team: 1, isBot: true, maxHp: DRILL_BOT_HP, deck: aimBotDeck() }
          : { id: OPP, name: 'Bù Nhìn Ném Đồ', avatar: '🎯', team: 1, isBot: true, maxHp: DRILL_BOT_HP, deck: botDrillDeck() },
      ])
    } else {
      const dset = daily?.setup
      // Practice only: ?hazard=lion-dance makes that hazard come back again and again (to try it out).
      const forcedHazard = practice ? HAZARD_IDS.find((h) => h === new URLSearchParams(window.location.search).get('hazard')) : undefined
      const modeRules = dset?.rules ?? settings.rules
      state = createGame(
        {
          seed: daily ? daily.seed : (Date.now() & 0x7fffffff) | 0,
          hazardsEnabled: settings.hazards || !!dset?.hazards || !!forcedHazard,
          gifts: (settings.gifts !== false || !!dset?.gifts) && !tutorial,
          rules: forcedHazard
            ? { ...(dset?.rules ?? {}), hazardPool: [forcedHazard], hazardGap: 0.3 }
            : { ...modeRules, hazardPool: resolveHazardPool(modeRules?.hazardPool, settings.hazardsOff ?? []) },
          boss: boss ? { fighterId: OPP, phases: bossRules(boss.spec) } : undefined,
        },
        [
        tower
          ? { id: ME, name: 'Bạn', avatar: '🫵', team: 0, isBot: false, hp: tower.hp, maxHp: tower.maxHp, mods: tower.mods }
          : boss?.rush
            ? { id: ME, name: 'Bạn', avatar: '🫵', team: 0, isBot: false, hp: boss.rush.hp, maxHp: boss.rush.maxHp }
          : dset
            ? { id: ME, name: 'Bạn', avatar: '🫵', team: 0, isBot: false, maxHp: Math.round(START_HP * dset.playerHpMul), mods: dset.playerMods }
            : { id: ME, name: 'Bạn', avatar: '🫵', team: 0, isBot: false, deck: practice ? practiceDeckWeights(settings.practiceDeck) : null },
        practice
          ? arenaId === 'noel'
            ? { id: OPP, name: 'Người Tuyết Tập Đánh', avatar: '⛄', team: 1, isBot: true, maxHp: 300 }
            : { id: OPP, name: 'Bù Nhìn Tập Đánh', avatar: '🎃', team: 1, isBot: true, maxHp: 300 }
          : boss
            ? { id: OPP, name: boss.spec.name, avatar: boss.spec.avatar, team: 1, isBot: true, maxHp: Math.round(boss.spec.maxHp * (boss.rush?.bossHpMul ?? 1)) }
            : {
              id: OPP,
              name: tower && tower.floor === tower.floors - 1 ? `👑 ${spec?.botName ?? 'Trùm'}` : spec?.botName ?? 'Bot',
              avatar: spec?.avatar ?? '🤖',
              team: 1,
              isBot: true,
              maxHp: Math.round((spec?.maxHp ?? 100) * (tower?.botHpMul ?? 1) * (dset?.botHpMul ?? 1)),
              mods: dset?.botMods,
            },
          // Practice only: ?foes=3 lines up 2–4 training dummies (to try several-opponent targeting).
          ...(practice ? extraPracticeFoes(new URLSearchParams(window.location.search).get('foes')) : []),
        ],
      )
    }
    // Practice only: ?cards=fireworks,non-la,… (or the picked practice deck) deals those cards first.
    const forced = practice && !drill ? new URLSearchParams(window.location.search).get('cards') ?? (settings.practiceDeck?.length ? settings.practiceDeck.join(',') : null) : null
    if (forced) {
      const me = getFighter(state, ME)
      forced.split(',').filter((id) => WEAPON_IDS.has(id)).slice(0, me?.cards.length ?? 0).forEach((id, i) => {
        if (me) me.cards[i] = { weaponId: id, readyAt: 0 }
      })
    }
    lookYawRef.current = 0
    const rt = createRuntime(state, net ? 'rival' : boss ? boss.spec.look : practice && !drill && arenaId === 'noel' ? 'snowman' : lookFor(settings.mode))
    rt.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    rt.handScale = quickRef.current.handScale
    rt.leftHanded = !!quickRef.current.leftHanded
    rtRef.current = rt
    botRef.current = drill ? new BotBrain(OPP, 'normal', { canDodge: false }) : practice || net ? null : new BotBrain(OPP, boss ? boss.spec.phases[0].brain : (settings.mode as Difficulty), boss ? { dodgeScale: BOSS_DODGE_SCALE } : {})
    controllerRef.current = new HandController()
    collectorRef.current = new StrokeCollector()
    netInboxRef.current = []
    netOutEventsRef.current = []
    sentIntentRef.current = null
    inkBoardsRef.current = {}
    inkOutRef.current = { sender: newInkSender(), stroke: null, pts: [], had: false, lastAt: 0 }
    placesRef.current = {}
    lostAtRef.current = {}
    goneSeatsRef.current = new Set()
    stripKeyRef.current = ''
    setStrip([])
    setMyPlace(null)
    setRematchNames([])
    setCalibrating(!!net?.party)
    setRivalWantsRematch(false)
    setAskedRematch(false)
    reportRef.current = emptyReport()
    setReport(null)
    setHud(snapshot(rt, null))
    setResult(null)
    pausedRef.current = false
    setMenuOpen(false)
    drillRef.current = { blocks: 0, reflects: 0, hits: 0, damage: 0, landed: 0, stopped: 0, ramped: false, sent: false }
    setDrillResult(null)
    matchLogRef.current = { startedAt: 0, perfects: 0, bestCombo: 0, weapons: [], eats: 0, fusions: 0, gifts: 0, cleared: 0, recorded: false }
    setUnlocks([])
    setQuestsDone({ list: [], all: false, streak: 0 })
    setRankResult(null)
    quipRef.current = { lastAt: -1e9, lowSaid: false }
    setQuip(null)
    tutRef.current = 'draw'
    setTutStep('draw')
    setTutFlash(null)
    setCastThisMatch(false)
    if (settings.notice) pushToast(settings.notice, 'info')
    if (tower) setBanner({ emoji: '🗼', text: tower.title, key: performance.now() })
    if (daily) setBanner({ emoji: '📅', text: daily.title, key: performance.now() })
    if (boss)
      setBanner({
        emoji: boss.spec.avatar,
        text: boss.rush ? `👑 Trùm ${boss.rush.stage + 1}/${boss.rush.stages}: ${boss.spec.name}` : `${boss.spec.name} · ${boss.spec.phases[0].title}`,
        key: performance.now(),
      })
    if (drill)
      setBanner(
        drill.kind === 'aim'
          ? { emoji: '🎯', text: 'Tập Bắn Bia · 60 giây — bù nhìn chỉ biết đỡ, gây càng nhiều sát thương càng tốt!', key: performance.now() }
          : { emoji: '🛡️', text: 'Tập Đỡ Đòn · 60 giây — chỉ có khiên, đỡ càng nhiều càng tốt!', key: performance.now() },
      )
  }, [settings, pushToast, net, tower, daily, boss, tutorial, drill, arenaId])

  // ── arena music: plays while a match is on, fades out at the result ──
  useEffect(() => {
    if (!quick.music || !quick.sound || tutorial || result || (menuOpen && !net)) return
    const player = musicRef.current ?? (musicRef.current = new MusicPlayer())
    player.setIntensity(0.25)
    player.start(arenaId, Math.floor(Math.random() * 0x7fffffff))
    return () => player.stop()
  }, [quick.music, quick.sound, tutorial, result, arenaId, menuOpen, net])

  // ── Cài đặt nhanh: apply at once (sound player, Rung) ──
  useEffect(() => {
    setMuted(!quick.sound)
    setSfxVolume(quick.sfxVolume)
  }, [quick.sound, quick.sfxVolume])
  useEffect(() => {
    setHapticsEnabled(quick.haptics)
  }, [quick.haptics])
  const changeQuick = useCallback(
    (patch: Partial<QuickSettings>) => {
      const prev = quickRef.current
      const next = applyQuick(prev, patch)
      const diff = quickDiff(prev, next)
      if (!Object.keys(diff).length) return
      quickRef.current = next
      setQuick(next)
      // 👀 Party: the host only forwards live ink to those who want it.
      if (diff.inkLive !== undefined && net?.party) {
        if (net.role === 'guest') net.link.send({ t: 'inkpref', on: next.inkLive })
        if (!next.inkLive) inkBoardsRef.current = {}
      }
      // Cỡ bàn tay shows at once, even while paused (the scene reads it every frame).
      rtRef.current.handScale = next.handScale
      rtRef.current.leftHanded = !!next.leftHanded
      if (onSettingsChange) onSettingsChange(diff)
      else {
        try {
          window.localStorage.setItem(SETTINGS_KEY, mergeStoredSettings(window.localStorage.getItem(SETTINGS_KEY), diff))
        } catch {
          /* storage off: the change still applies to this match */
        }
      }
    },
    [onSettingsChange, net],
  )
  const [canVibrate] = useState(() => hapticsSupported())

  // ── Toàn màn hình (⏸ menu) ──
  const [fsSupported, setFsSupported] = useState(false)
  const [fsActive, setFsActive] = useState(false)
  useEffect(() => {
    setFsSupported(fullscreenSupported(rootRef.current))
    const sync = () => setFsActive(!!fullscreenElement())
    sync()
    const off = onFullscreenChange(sync)
    return () => {
      off()
      // Leaving the duel leaves fullscreen too (the lobby is a normal page).
      void exitFullscreen()
    }
  }, [])
  const toggleFullscreen = useCallback(() => {
    const root = rootRef.current
    if (!root) return
    if (fullscreenElement()) void exitFullscreen()
    else void enterFullscreen(root)
  }, [])

  // ── multiplayer link ───────────────────────────────────────
  /** Party: a player's display name by seat. */
  const seatName = useCallback((seat: number | undefined) => (seat !== undefined && party ? party.start.players[seat]?.name : undefined) ?? 'Đối thủ', [party])
  /** Live ink from `seat` arrived (fighter id in my view = its world id; never my own seat). */
  const takeInk = useCallback((seat: number, raw: unknown) => {
    const msg = decodeInk(raw)
    const p = partyRef.current
    if (!msg || !p || seat === p.you) return
    const id = partyId(seat)
    inkBoardsRef.current[id] = mergeInk(inkBoardsRef.current[id] ?? emptyInkBoard(), msg, performance.now())
  }, [])
  useEffect(() => {
    if (!net) return
    const offs: (() => void)[] = []
    if (net.party && net.role === 'host') {
      // Party host: one link per guest seat — everything is tagged with the sender's seat.
      const pn = net.party
      pn.links.forEach((l, seat) => {
        if (!l) return
        offs.push(
          l.onMessage((m) => {
            if (m.t === 'rematch') setRematchNames((list) => (list.includes(seatName(seat)) ? list : [...list, seatName(seat)]))
            else if (m.t === 'emote') {
              const em = EMOTES.find((x) => x.id === m.id)
              if (!em) return
              showEmote('rival', `${seatName(seat)}: ${em.emoji} ${em.text}`)
              // Pass it on to everyone else, saying who sent it.
              pn.links.forEach((o, k) => k !== seat && o?.send({ t: 'emote', id: m.id, from: seat }))
            } else if (m.t === 'inkpref') wantsInkRef.current[seat] = m.on === true
            else if (m.t === 'ink') {
              const msg = decodeInk(m)
              if (!msg) return
              if (quickRef.current.inkLive) takeInk(seat, msg)
              const fwd = forwardInk(msg, seat)
              for (const k of inkRecipients(wantsInkRef.current, seat)) pn.links[k]?.send(fwd, { fast: true })
            } else netInboxRef.current.push({ m, seat })
          })
        )
        offs.push(
          l.onStatus((st) => {
            if (st === 'lost') {
              lostAtRef.current[seat] ??= performance.now()
              pushToast(`📡 ${seatName(seat)} mạng chập chờn…`, 'bad', `lost${seat}`)
            } else if (st === 'open' || st === 'relay') delete lostAtRef.current[seat]
            else if (st === 'closed') netInboxRef.current.push({ m: { t: 'leave' }, seat })
          })
        )
      })
      const offStatus = net.link.onStatus((st) => setNetStatus(st))
      offs.push(offStatus)
      setNetStatus(net.link.status)
      return () => offs.forEach((o) => o())
    }
    const offMsg = net.link.onMessage((m) => {
      if (m.t === 'rematch') setRivalWantsRematch(true)
      else if (m.t === 'leave') setNetStatus('closed')
      else if (m.t === 'emote') {
        // Ignore anything that isn't one of ours (old / odd clients).
        const em = EMOTES.find((x) => x.id === m.id)
        if (em) showEmote('rival', net.party ? `${seatName(m.from ?? 0)}: ${em.emoji} ${em.text}` : `${em.emoji} ${em.text}`)
      } else if (m.t === 'ink') {
        if (net.party && quickRef.current.inkLive) takeInk(typeof m.from === 'number' ? m.from : 0, m)
      } else netInboxRef.current.push({ m, seat: 0 })
    })
    const offStatus = net.link.onStatus((st) => {
      setNetStatus(st)
      if (st === 'lost') pushToast('📡 Mạng chập chờn — đang chờ đối thủ…', 'bad', 'netlost')
    })
    setNetStatus(net.link.status)
    // Party guest: tell the host whether I want the others' live ink.
    if (net.party) net.link.send({ t: 'inkpref', on: quickRef.current.inkLive })
    return () => {
      offMsg()
      offStatus()
    }
  }, [net, pushToast, showEmote, seatName, takeInk])

  /** Guest: send something you did to the host (the host's game is the real one). */
  const sendAct = useCallback((action: NetAction) => {
    net?.link.send({ t: 'act', action })
  }, [net])

  // ── loading screen ─────────────────────────────────────────
  useEffect(() => {
    loadStartRef.current = performance.now()
    let alive = true
    // Same chunk as the 3D scene in use: resolves once its code has arrived.
    const chunk = usePcRef.current ? import('./pc/pc-duel-scene') : import('./scene/duel-scene')
    chunk.then(() => alive && setCodeReady(true)).catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  // Đồ hoạ Mới: the stone tablets are drawn in 3D right under the card strip — tell the scene where it is.
  useEffect(() => {
    const r = rtRef.current
    const row = cardRowRef.current
    const root = rootRef.current
    if (!usePc || !row || !root) {
      r.tabletRect = null
      r.hintWisp = null
      r.hpPlate = null
      r.hpRect = null
      return
    }
    const a = row.getBoundingClientRect()
    const b = root.getBoundingClientRect()
    r.tabletRect = { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }
    // 💬 smoke hint and your floor HP bar: drawn in the scene too, behind your hand (pc/hud/hud-plates-layer.ts).
    r.hintWisp = quick.hints ? wisp : null
    r.hintTop = Math.max(108, topHudH + 4)
    const hpEl = root.querySelector('[data-floor-hp]')
    const c = hpEl?.getBoundingClientRect()
    r.hpRect = c ? { x: c.left - b.left, y: c.top - b.top, w: c.width, h: c.height } : null
    r.hpPlate = hud ? { hp: hud.me.hp, maxHp: hud.me.maxHp, statuses: statusIcons(hud.me).map((st) => st.icon).join('') } : null
  })
  // The tablets stand in the world: keep each card's label (name, badges) under its slab as the view moves.
  useEffect(() => {
    if (!usePc) return
    let raf = 0
    const follow = () => {
      raf = requestAnimationFrame(follow)
      const row = cardRowRef.current
      const root = rootRef.current
      if (row && root) placeTabletLabels(row, root, rtRef.current.tabletScreen)
    }
    raf = requestAnimationFrame(follow)
    return () => {
      cancelAnimationFrame(raf)
      // The strip on screen now, not the one at mount (a card shake remounts it).
      // eslint-disable-next-line react-hooks/exhaustive-deps
      clearTabletLabels(cardRowRef.current)
    }
  }, [usePc])
  useEffect(() => {
    if (sceneLive) {
      const id = window.setTimeout(() => setLoaderGone(true), 350)
      return () => window.clearTimeout(id)
    }
    const id = window.setInterval(() => setLoadNow(performance.now()), 120)
    return () => window.clearInterval(id)
  }, [sceneLive])
  useEffect(() => {
    // Read once, then forget, so a later touch match doesn't show it again.
    clearCameraFailure()
    try {
      const pro = parseProfile(window.localStorage.getItem(PROFILE_KEY))
      setCastBefore(window.localStorage.getItem(FIRST_CAST_KEY) === '1' || pro.matches > 0)
    } catch {
      /* storage off: no first-draw ghost */
    }
  }, [])
  useEffect(() => {
    if (!camFail || !sceneLive) return
    if (camFail === 'declined') pushHint('✍️ Đang chơi bằng cảm ứng · đổi sang camera ở sảnh', 'camdeclined')
    else if (net && !arOnly) pushToast(`📷 ${cameraFailureInfo(camFail).title} — trận này chơi bằng cảm ứng`, 'bad', 'camfail')
  }, [camFail, sceneLive, pushToast, pushHint, net, arOnly])
  const dismissCamFail = useCallback(() => {
    camFailRef.current = false
    touchQueueRef.current.length = 0
    setCamFail(null)
  }, [])
  useEffect(() => {
    if (!tutFlash) return
    const id = window.setTimeout(() => setTutFlash((f) => (f?.key === tutFlash.key ? null : f)), 1600)
    return () => window.clearTimeout(id)
  }, [tutFlash])

  // ── camera (hidden — only used to track the hand) ──────────
  useEffect(() => {
    const v = videoRef.current
    if (!v || !stream) return
    v.srcObject = stream
    void v.play().catch(() => {})
  }, [stream])

  const hasStream = !!stream
  useEffect(() => {
    if (!settings.useHand || !hasStream) return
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
        if (cancelled) return
        setHandStatus('error')
        pushToast('✋ Không tải được AI nhận tay (mạng yếu?) — trận này chơi bằng cảm ứng', 'bad', 'handai')
      })
    return () => {
      cancelled = true
      trackerRef.current?.close()
      trackerRef.current = null
    }
  }, [settings.useHand, hasStream, pushToast])

  // ── gyroscope look-around (optional) ───────────────────────
  useEffect(() => {
    if (!settings.useGyro) return
    // The event handler only records the sample; the camera moves once per
    // rendered frame (in the tick), smoothed and independent of sensor rate.
    const g = gyroRef.current
    g.reset()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Party: you turn to face whoever you attack, so the look range is much wider.
    g.setParams(partyRef.current ? { ...(reduced ? GYRO_LOOK_REDUCED_MOTION : GYRO_LOOK_PARTY), yawLimitDeg: GYRO_LOOK_PARTY.yawLimitDeg } : reduced ? GYRO_LOOK_REDUCED_MOTION : GYRO_LOOK)
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return
      const first = !g.ready
      g.push(cameraAngles(e.alpha, e.beta, e.gamma), performance.now())
      if (first && g.ready) setGyroActive(true)
    }
    window.addEventListener('deviceorientation', onOrient)
    return () => window.removeEventListener('deviceorientation', onOrient)
  }, [settings.useGyro])

  // ── screen rotation (portrait ↔ landscape, mid-match too) ──
  // The 3D view, FOV and aim follow the canvas size on their own (duel scene).
  // Here: the camera frames rotate with the screen, so the tracked hand starts
  // afresh instead of leaping across; the touch hand goes back to its resting
  // spot; and once the phone settles in its new grip, where it points becomes
  // the gyro's new centre (a glide, not a jump). Yaw/pitch themselves need no
  // fixing: they come from the rear camera's axis, which turning the phone
  // sideways doesn't move (see cameraAngles).
  useEffect(() => {
    const angle = () => readScreenAngle(window.screen?.orientation?.angle, (window as Window & { orientation?: number }).orientation)
    let last = angle()
    let settle = 0
    const onTurn = () => {
      const a = angle()
      if (a === last) return
      last = a
      const ch = camHandRef.current
      ch.screen = null
      ch.display = null
      lmFilterRef.current.reset()
      depthFilterRef.current.reset()
      airPenRef.current.reset()
      airRef.current = { pen: null, tip: null }
      if (!touchRef.current.down) touchRef.current = { ...touchRef.current, seen: false }
      window.clearTimeout(settle)
      // Party: the centre is the circle's middle (calibrated) — turning the phone sideways mustn't move it.
      if (!partyRef.current) settle = window.setTimeout(() => gyroRef.current.recentre(), ROTATE_SETTLE_MS)
    }
    const so = window.screen?.orientation
    so?.addEventListener?.('change', onTurn)
    window.addEventListener('orientationchange', onTurn)
    window.addEventListener('resize', onTurn)
    return () => {
      window.clearTimeout(settle)
      so?.removeEventListener?.('change', onTurn)
      window.removeEventListener('orientationchange', onTurn)
      window.removeEventListener('resize', onTurn)
    }
  }, [])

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
    if (net?.role === 'host') netOutEventsRef.current.push(...(net.party ? hostEventsToWorld(events, partyRef.current?.hostTeam ?? 0) : eventsForGuest(events)))
    reportEvents(reportRef.current, events, ME)
    if (drill) {
      const d = drillRef.current
      for (const e of events) {
        if (e.type === 'blocked' && e.targetId === ME) d.blocks++
        else if ((e.type === 'reflected' && e.targetId === ME) || (e.type === 'caught' && e.fighterId === ME)) d.reflects++
        else if (e.type === 'hit' && e.targetId === ME && e.ownerId !== ME) d.hits++
        // Tập Bắn Bia: what you land on the dummy, and what its shields stop.
        if (e.type === 'hit' && e.targetId === OPP && e.ownerId === ME) {
          d.damage += e.damage
          d.landed++
        } else if ((e.type === 'blocked' || e.type === 'reflected') && e.targetId === OPP) d.stopped++
        else if (e.type === 'caught' && e.fighterId === OPP) d.stopped++
      }
    }
    if (tutorial) {
      const next = advanceTutorial(tutRef.current, events, ME, OPP)
      if (next !== tutRef.current) {
        if (next === 'draw') pushToast('🎯 Trượt rồi — vẽ quả cầu lửa khác nhé!', 'info')
        goTutorialStep(next, now)
      } else if (next === 'shield' && events.some((e) => e.type === 'hit' && e.targetId === ME)) {
        pushToast('Trúng rồi 😅 — lần này giơ khiên chắn nhé!', 'bad')
        dummyPlanRef.current = { stage: 'wait', at: now + DUMMY_THROW_DELAY_MS }
      }
    }
    const rt = rtRef.current
    const opp = getFighter(rt.state, OPP)
    const me = getFighter(rt.state, ME)
    const oppHead = opp ? add(opp.body, v3(0, 0.6, 0)) : v3(0, 2, -9)
    const myFront = me ? add(me.body, v3(0, -0.15, -1.2)) : v3(0, 1.4, -1.2)
    const myTeam = me?.team ?? 0
    for (const e of events) {
      // Rung: one pattern per event (hit / landed / blocked / perfect / result), gated so they never pile up.
      const cue = hapticFor(e, { me: ME, myTeam })
      if (cue) buzzCue(cue)
      switch (e.type) {
        case 'fight-start':
          // Party: the "face the middle" card steps aside a few seconds into the fight (🧭 redoes it).
          if (partyRef.current) window.setTimeout(() => setCalibrating(false), 5000)
          matchLogRef.current.startedAt = rt.state.time
          window.setTimeout(() => say('start', 1, true), 700)
          sfx.countdown(true)
          setBanner({ emoji: '⚔️', text: 'CHIẾN THÔI!', key: now })
          break
        case 'cast':
          if (e.fighterId === ME) {
            armDraw(false)
            setCastThisMatch(true)
            try {
              window.localStorage.setItem(FIRST_CAST_KEY, '1')
            } catch {
              /* storage off */
            }
            const log = matchLogRef.current
            log.weapons.push(e.weaponId)
            if (e.perfect) log.perfects++
            if (getWeapon(e.weaponId).use === 'eat') log.eats++
            if (getWeapon(e.weaponId).use === 'shield') updateShieldHint((h) => {
              if (!shouldShowShieldHint(h)) return h
              pushHint(SHIELD_HINT.text, 'shield-hint')
              return noteShieldHintShown(h)
            })
            playWeapon(e.weaponId, 'cast')
            if (me) spawnBurst(rt, me.hand, e.perfect ? '#FDE047' : glove.ink, now, { count: e.perfect ? 40 : 24, speed: e.perfect ? 1.2 : 0.8, ring: e.perfect })
            if (e.perfect) sfx.heal()
          } else if (opp) {
            playWeapon(e.weaponId, 'cast', { vol: 0.45 })
            spawnBurst(rt, opp.hand, '#C4B5FD', now, { count: 16, speed: 1.5 })
            // Găng Lục Ngọc: no shield stops it — say so loudly while there is time to lean away.
            if (getWeapon(e.weaponId).snap) {
              pushToast('💎 Đối thủ đeo Găng Lục Ngọc — khi ngọc loé sáng, bấm Nghiêng né ngay!', 'bad', 'opp-snap')
              spawnBurst(rt, opp.hand, '#34D399', now, { count: 30, speed: 1.2, ring: true })
            }
            if (e.perfect) {
              floatAt('✨ Hoàn hảo', add(oppHead, v3(0, 0.5, 0)), '#FDE047', 18)
              say('perfect', 0.4)
            }
          }
          break
        case 'fused': {
          const fw = getWeapon(e.weaponId)
          const color = WEAPON_COLOR[e.weaponId] ?? '#A78BFA'
          const f = getFighter(rt.state, e.fighterId)
          if (f) {
            spawnBurst(rt, f.hand, color, now, { count: 60, speed: 2.4, ring: true })
            spawnBurst(rt, f.hand, '#FDE047', now, { count: 26, speed: 1.4 })
          }
          sfx.reflect()
          if (e.fighterId === ME) {
            armDraw(false)
            matchLogRef.current.fusions++
            setBanner({ emoji: '⚗️', text: `HỢP THỂ: ${fw.emoji} ${fw.name}!`, key: now })
            vibrate([30, 30, 60])
          } else {
            pushToast(`⚗️ Đối thủ hợp thể ${fw.emoji} ${fw.name}!`, 'bad', 'oppfuse')
            floatAt(`⚗️ ${fw.name}`, add(oppHead, v3(0, 0.5, 0)), color, 20)
          }
          break
        }
        case 'gift-spawn':
          sfx.gift()
          spawnBurst(rt, e.pos, '#FDE047', now, { count: 30, speed: 1.6, ring: true })
          pushHint('🎁 Hộp quà! Ném/bắn trúng để lấy vũ khí Hợp Thể', 'gift')
          break
        case 'gift-taken': {
          const gw = getWeapon(e.weaponId)
          spawnBurst(rt, e.pos, '#FDE047', now, { count: 50, speed: 2.6, ring: true })
          spawnBurst(rt, e.pos, '#DC2626', now, { count: 24, speed: 1.8 })
          sfx.reflect()
          if (e.fighterId === ME) {
            matchLogRef.current.gifts++
            armDraw(false)
            setBanner({ emoji: '🎁', text: `QUÀ: ${gw.emoji} ${gw.name}!`, key: now })
            pushHint(`🎁 ${gw.howTo}`, 'gifthow')
            vibrate([30, 30, 60])
            controllerRef.current.reset()
          } else {
            pushToast(`🎁 Đối thủ giật quà: ${gw.emoji} ${gw.name}!`, 'bad', 'oppgift')
            floatAt(`🎁 ${gw.name}`, add(oppHead, v3(0, 0.5, 0)), '#FDE047', 20)
          }
          break
        }
        case 'li-xi': {
          const f = getFighter(rt.state, e.fighterId)
          if (f) {
            spawnBurst(rt, f.body, '#DC2626', now, { count: 30, speed: 2, ring: true })
            if (e.outcome !== 'empty') spawnBurst(rt, f.body, '#FDE047', now, { count: 40, speed: 2.6 })
          }
          const lw = e.weaponId ? getWeapon(e.weaponId) : null
          if (e.outcome === 'empty') sfx.chicken()
          else sfx.reflect()
          if (e.fighterId === ME) {
            if (lw) {
              armDraw(false)
              setBanner({ emoji: '🧧', text: `LÌ XÌ: ${lw.emoji} ${lw.name}!`, key: now })
              pushHint(`🧧 ${lw.howTo}`, 'lixihow')
              controllerRef.current.reset()
            } else {
              pushToast(e.label, e.outcome === 'empty' ? 'bad' : 'good', 'lixi')
            }
            vibrate(e.outcome === 'empty' ? 40 : [30, 30, 60])
          } else {
            floatAt(lw ? `🧧 ${lw.emoji} ${lw.name}!` : e.label, add(oppHead, v3(0, 0.5, 0)), '#FDE047', 20)
            if (lw) pushToast(`🧧 Đối thủ mở lì xì ra ${lw.emoji} ${lw.name}!`, 'bad', 'opplixi')
          }
          break
        }
        case 'gift-expired':
          spawnBurst(rt, e.pos, '#A78BFA', now, { count: 16, speed: 0.8 })
          floatAt('🎁 Quà bay mất…', e.pos, '#A78BFA', 18)
          break
        case 'combo':
          if (e.fighterId === ME) {
            matchLogRef.current.bestCombo = Math.max(matchLogRef.current.bestCombo, e.count)
            floatAt(`🔥 COMBO x${e.count}`, add(oppHead, v3(0, 0.75, 0)), '#FB923C', 26 + Math.min(3, e.count) * 4)
            if (e.count >= 3) slowUntilRef.current = now + 160
          } else {
            pushToast(`⚠️ Đối thủ combo x${e.count} — đỡ đòn để cắt!`, 'bad', 'oppcombo')
          }
          break
        case 'combo-broken':
          if (e.fighterId === ME) pushToast(`💔 Mất combo x${e.count}`, 'bad')
          else floatAt('✂️ Cắt combo!', add(oppHead, v3(0, 0.75, 0)), '#FAFAFA', 22)
          break
        case 'fizzle':
          if (e.fighterId === OPP && e.reason === 'unrecognized') {
            floatAt('Vẽ hỏng 😅', oppHead, '#FAFAFA', 20)
            if (opp) spawnBurst(rt, add(opp.body, v3(0, 0.2, 0.75)), '#71717A', now, { count: 14, speed: 1 })
          } else if (e.fighterId === ME && e.reason !== 'unrecognized') {
            // Online: the host turned my drawing down — say why (my own checks normally catch this first).
            const me2 = getFighter(rt.state, ME)
            pushToast(fizzleHint(e.reason, { cooldownMs: me2 ? drawCooldownLeft(rt.state, me2) : undefined }), 'bad', 'fizzle')
          }
          break
        case 'launch':
          playWeapon(e.weaponId, 'launch', e.ownerId === ME ? {} : { vol: 0.55 })
          if (e.ownerId === ME && e.weaponId === 'web-shooter') {
            // Tơ Nhện: the hand kicks a little and a puff of web leaves the wrist.
            rt.recoilAt = now
            if (rt.wristOk) spawnBurst(rt, { ...rt.wrist }, '#F8FAFC', now, { count: 8, speed: 0.7, shape: 'puff', colors: ['#FFFFFF', '#E5E7EB'], gravity: -0.3, life: 0.35, scale: 0.7 })
          }
          break
        case 'hit':
          if (e.targetId === ME) {
            // Every weapon hurts differently: its own impact up close + how you react (burnt, soaked, frozen…).
            playSound(hurtSound(e.weaponId, e.damage))
            rt.hurtAt = now
            if (!rt.reducedMotion) rt.shakeUntil = now + 320
            setHurtKey(now)
            const ds = damageStyle(e.damage, true)
            floatAt(ds.text, myFront, ds.color, ds.size, ds.crit)
            // (chill is announced by its own 'status' event)
            if (e.status && e.status !== 'chill') pushToast(STATUS_LABEL[e.status] ?? '', 'bad')
          } else {
            playWeapon(e.weaponId, 'impact')
            if (weaponFx(e.weaponId).fx.heavy) {
              slowUntilRef.current = Math.max(slowUntilRef.current, now + 90)
              if (!rt.reducedMotion) rt.shakeUntil = now + 160
            }
            rt.oppHitAt = now
            if (e.targetId === OPP && e.damage > 0) setOppHitKey(now)
            spawnImpact(rt, e.pos, weaponFx(e.weaponId).fx, now)
            const ds = damageStyle(e.damage, false)
            floatAt(ds.text, add(e.pos, v3(0, 0.4, 0)), ds.color, ds.size, ds.crit)
            if (e.status && e.status !== 'chill') floatAt(STATUS_LABEL[e.status] ?? '', add(oppHead, v3(0, 0.4, 0)), '#FAFAFA', 20)
            if (opp && opp.hp > 0 && opp.hp < opp.maxHp * 0.3 && !quipRef.current.lowSaid) {
              quipRef.current.lowSaid = true
              say('low', 1, true)
            } else if (e.damage >= 12) say('hurt', 0.35)
          }
          break
        case 'perfect-block':
          // Fires just before its 'blocked' / 'reflected': those skip their own caption this frame.
          perfectBlockAtRef.current = now
          sfx.perfectBlock()
          spawnBurst(rt, e.pos, '#FDE047', now, { count: 28, speed: 1.2, ring: true })
          if (e.fighterId === ME) {
            updateShieldHint(notePerfectBlock)
            floatAt('ĐỠ HOÀN HẢO! ✨', add(e.pos, v3(0, 0.12, 0)), '#FDE047', 34, true)
            pushToast('✨ Đỡ hoàn hảo — không mất lượt khiên, bùa hồi ngay, đòn bật lại ×1,5', 'good', 'perfect-block')
          } else floatAt('Đỡ hoàn hảo!', add(e.pos, v3(0, 0.3, 0)), '#FAFAFA', 24)
          break
        case 'blocked':
          playWeapon(e.shieldWeaponId, 'impact', e.targetId === ME ? {} : { vol: 0.6 })
          if (perfectBlockAtRef.current === now) break
          if (e.targetId === ME) spawnBurst(rt, e.pos, '#C4B5FD', now, { count: 16, speed: 0.8, ring: true })
          else spawnImpact(rt, e.pos, weaponFx(e.shieldWeaponId).fx, now)
          if (e.targetId === ME) {
            floatAt(e.free ? 'PHẨY BAY! 🍃' : e.shieldWeaponId === 'ice-wall' ? 'ĐÓNG BĂNG! 🧊' : e.shieldWeaponId === 'banh-chung' ? 'CHẶN! 🟩 Măm!' : 'CHẶN! 🛡️', add(e.pos, v3(0, 0.08, 0)), '#C4B5FD', 30)
          } else {
            const bs = blockedStyle()
            floatAt(bs.text, add(e.pos, v3(0, 0.15, 0)), bs.color, bs.size)
            floatAt('Bị đỡ!', add(e.pos, v3(0, 0.3, 0)), '#FAFAFA', 22)
          }
          break
        case 'reflected':
          sfx.reflect()
          slowUntilRef.current = now + 200
          spawnBurst(rt, e.pos, '#FDBA74', now, { count: 22, speed: 1.6, ring: true })
          if (perfectBlockAtRef.current !== now) floatAt(e.targetId === ME ? 'PHẢN ĐÒN! 🍳' : 'Bị phản đòn!', add(e.pos, v3(0, 0.1, 0)), '#FDE047', 32)
          break
        case 'intercept':
          playSound(UI_SOUNDS.intercept)
          spawnBurst(rt, e.pos, '#FAFAFA', now, { count: 30, speed: 3, ring: true })
          floatAt('VA CHẠM! 💥', e.pos, '#FAFAFA', 24)
          break
        case 'miss':
          if (e.ownerId === ME) {
            // Side-stepped (already said "Né mất rồi!"): not a bad throw, so no aiming tip.
            const dodged = now - oppDodgedAtRef.current < 900
            if (!dodged) {
              floatAt('Trượt!', add(oppHead, v3(0.45, 0.2, 0)), '#E4E4E7', 26)
              pushToast('🎯 Trượt rồi — vung thẳng về phía đối thủ', 'bad', 'miss')
            }
          }
          break
        case 'dodge': {
          // Nghiêng & né: a whoosh from the side the dodger goes (yours is centred, the rival's panned).
          const f = getFighter(rt.state, e.fighterId)
          const pan = e.fighterId === ME ? e.dir * 0.3 : Math.max(-0.8, Math.min(0.8, (f?.body.x ?? 0) / 3 + e.dir * 0.3))
          playCue('whoosh', { vol: e.fighterId === ME ? 0.7 : 0.5, pan })
          break
        }
        case 'dodged': {
          const fb = dodgeFeedback(e, ME)
          if (!fb) break
          if (fb.mine) {
            floatAt(fb.text, add(myFront, v3(0, 0.25, 0)), fb.perfect ? '#FDE047' : '#A5F3FC', fb.perfect ? 32 : 26, fb.perfect)
          } else {
            oppDodgedAtRef.current = now
            floatAt(fb.text, add(oppHead, v3(0, 0.3, 0)), '#E4E4E7', 24)
          }
          break
        }
        case 'eaten':
          playWeapon(e.weaponId, 'launch', e.fighterId === ME ? {} : { vol: 0.55 })
          break
        case 'heal': {
          if (e.amount <= 0) break
          // Small regen ticks: no sound spam.
          if (e.amount > 3) sfx.heal()
          const f = getFighter(rt.state, e.fighterId)
          if (f) {
            const hs = healStyle(e.amount)
            floatAt(hs.text, e.fighterId === ME ? myFront : oppHead, hs.color, hs.size)
          }
          if (f && e.fighterId === OPP) spawnBurst(rt, f.body, '#4ADE80', now, { count: 20, speed: 1.2 })
          break
        }
        case 'status':
          if (e.fighterId === ME && (e.status === 'haste' || e.status === 'regen' || e.status === 'spicy')) pushToast(STATUS_LABEL[e.status], 'good')
          if (e.fighterId === OPP && e.status === 'spicy') pushToast('🌶️ Đối thủ ăn cay — đòn sắp tới đau hơn!', 'bad', 'oppspicy')
          // Lạnh cóng (Cầu Tuyết hit or Tường Băng block).
          if (e.status === 'chill') {
            const f = getFighter(rt.state, e.fighterId)
            if (f) spawnBurst(rt, f.body, '#A5F3FC', now, { count: 20, speed: 1, ring: true })
            if (e.fighterId === ME) pushToast(STATUS_LABEL.chill, 'bad', 'chill')
            else floatAt('🥶 Lạnh cóng!', add(oppHead, v3(0, 0.35, 0)), '#A5F3FC', 20)
          }
          break
        case 'cleansed': {
          const f = getFighter(rt.state, e.fighterId)
          if (f) spawnBurst(rt, f.body, '#FDE68A', now, { count: 26, speed: 1.2, ring: true })
          if (e.fighterId === ME) pushToast(e.statuses.length ? '☕ Ấm người — hết hiệu ứng xấu!' : '☕ Ca cao nóng hổi!', 'good', 'cleanse')
          else if (e.statuses.length) floatAt('☕ Giải hiệu ứng!', add(oppHead, v3(0, 0.45, 0)), '#FDE68A', 20)
          break
        }
        case 'shield-broken':
          if (e.fighterId === ME) pushToast('🛡️ Khiên vỡ rồi!', 'bad')
          else floatAt('Khiên vỡ!', oppHead, '#FAFAFA', 22)
          break
        case 'boss-phase': {
          const ph = boss?.spec.phases[e.phase]
          if (ph) {
            botRef.current?.setDifficulty(ph.brain)
            setBanner({ emoji: boss?.spec.avatar ?? '👑', text: `Giai đoạn ${e.phase + 1}/${boss?.spec.phases.length ?? 3} · ${e.title}`, key: now })
            showEmote('rival', ph.shout)
          }
          const f = getFighter(rt.state, e.fighterId)
          if (f) spawnBurst(rt, f.body, e.phase > 1 ? '#EF4444' : '#FB923C', now, { count: 70, speed: 3.5, ring: true })
          if (!rt.reducedMotion) rt.shakeUntil = now + 450
          sfx.reflect()
          vibrate([40, 40, 80])
          break
        }
        case 'held-expired':
          if (e.fighterId === ME) armDraw(false)
          if (e.fighterId === ME) pushToast(`⌛ ${getWeapon(e.weaponId).name} hết thời gian`, 'info')
          break
        case 'chicken':
          sfx.chicken()
          floatAt(`🐔 ${e.label}`, add(e.pos, v3(0, 0.6, 0)), '#FAFAFA', 20)
          break
        case 'summon': {
          const cw = rt.state.creatures.find((c) => c.id === e.creatureId)?.weaponId
          if (cw) playWeapon(cw, 'launch', e.ownerId === ME ? {} : { vol: 0.6 })
          else playSound(UI_SOUNDS.summonPoof)
          if (cw === 'lucky-cat' || cw === 'cat-fortune') {
            if (e.ownerId === ME) pushToast('🐱 Mèo Thần Tài vẫy tay — hồi máu dần cho bạn!', 'good')
            else pushToast('🐱 Đối thủ có Mèo Thần Tài hồi máu — ném trúng để hạ nó!', 'bad')
          } else if (cw === 'hornets') {
            if (e.ownerId === ME) pushToast('🐝 Bầy ong xuất kích!', 'good')
            else pushToast('🐝 Đối thủ thả ong — ném trúng tổ để giải tán!', 'bad')
          } else if (e.ownerId === ME) pushToast('🐉 Rồng giấy xuất kích!', 'good')
          else pushToast('🐉 Đối thủ thả rồng — ném trúng để hạ nó!', 'bad')
          break
        }
        case 'burst':
          playWeapon(e.weaponId, 'impact')
          spawnBurst(rt, e.pos, '#F472B6', now, { count: 36, speed: 3, ring: true })
          spawnBurst(rt, e.pos, '#FDE047', now, { count: 20, speed: 2 })
          break
        case 'returned':
          if (e.fighterId === ME) {
            pushToast(e.weaponId === 'boomerang-shield' ? '🥏 Khiên bay về tay — đỡ tiếp hoặc phóng lần nữa!' : '🪃 Nón lá bay về tay — ném lại!', 'good', 'returned')
            if (me) spawnBurst(rt, me.hand, '#FDE68A', now, { count: 14, speed: 0.8, ring: true })
            controllerRef.current.reset()
          }
          break
        case 'bounced':
          playSound(UI_SOUNDS.bounce)
          spawnBurst(rt, e.pos, '#FDE68A', now, { count: 14, speed: 2 })
          floatAt(e.targetId === ME ? '🌟 Đèn nảy lại — đỡ tiếp!' : '🌟 Nảy lại!', add(e.pos, v3(0, 0.2, 0)), '#FDE68A', 24)
          break
        case 'pierced':
          playSound(UI_SOUNDS.pierce)
          spawnBurst(rt, e.pos, '#E5E7EB', now, { count: 18, speed: 2.4 })
          floatAt(e.targetId === ME ? 'XUYÊN KHIÊN! 🪀' : 'Xuyên khiên!', add(e.pos, v3(0, 0.15, 0)), '#FDE047', 26)
          if (e.targetId === ME) vibrate(40)
          break
        case 'portal': {
          playWeapon('portal-ring', 'impact')
          spawnImpact(rt, e.pos, weaponFx('portal-ring').fx, now)
          if (e.fighterId === ME) floatAt('🌀 NUỐT! Rơi xuống đầu nó…', add(e.pos, v3(0, 0.15, 0)), '#67E8F9', 26)
          else pushToast('🌀 Đòn của bạn chui vào cổng — nhìn lên trời, né đi!', 'bad', 'portal')
          break
        }
        case 'portal-exit':
          spawnImpact(rt, e.pos, weaponFx('portal-ring').fx, now)
          spawnBurst(rt, e.pos, '#E879F9', now, { count: 0, ring: true, scale: 1.4 })
          break
        case 'snap': {
          HERO_LIVE.snapAt = performance.now()
          playWeapon('six-gem-gauntlet', 'launch', e.fighterId === ME ? {} : { vol: 0.8 })
          spawnImpact(rt, e.pos, weaponFx('six-gem-gauntlet').fx, now)
          if (!e.hit) floatAt('💨 Né được cú búng!', add(e.pos, v3(0, 0.5, 0)), '#A7F3D0', 24)
          else if (e.stripped) {
            const lost = getWeapon(e.stripped).name
            if (e.targetId === ME) pushToast(`💎 Búng tay! ${lost} bị đánh rơi`, 'bad', 'snapped')
            else floatAt(`💎 Rơi ${lost}!`, add(oppHead, v3(0, 0.55, 0)), '#6EE7B7', 24)
          } else if (e.targetId !== ME) floatAt('💎 BÚNG!', add(oppHead, v3(0, 0.55, 0)), '#6EE7B7', 26)
          if (e.targetId === ME) {
            armDraw(false)
            controllerRef.current.reset()
          }
          break
        }
        case 'caught':
          sfx.block()
          spawnBurst(rt, e.pos, '#F87171', now, { count: 24, speed: 1.4, ring: true })
          if (e.fighterId === ME) {
            floatAt('HÚT DÍNH! 🧲', add(e.pos, v3(0, 0.1, 0)), '#FDE047', 30)
            pushToast(`🧲 ${getWeapon(e.weaponId).name} giờ là của bạn — ném trả đi!`, 'good')
            controllerRef.current.reset()
          } else floatAt('🧲 Bị hút mất!', add(oppHead, v3(0, 0.5, 0)), '#FAFAFA', 22)
          break
        case 'creature-hit':
          sfx.hit()
          spawnBurst(rt, e.pos, '#FB923C', now, { count: 14, speed: 2 })
          break
        case 'creature-fire':
          playSound(UI_SOUNDS.creatureFire, { vol: 0.6 })
          break
        case 'creature-down':
          playSound(UI_SOUNDS.creatureDown)
          spawnBurst(rt, e.pos, '#FBBF24', now, { count: 34, speed: 3 })
          floatAt(CREATURE_DOWN[e.weaponId] ?? '💥 Rồng rụng!', e.pos, '#FBBF24', 22)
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
          if (e.hazard === 'lion-dance') setLion('dancing')
          if (e.hazard === 'frost-glass') {
            frostRef.current = { grid: frostGrid(), painted: false, melted: false, last: null }
            setFrost(true)
          }
          if (e.hazard === 'sky-lanterns')
            setSkyLanterns(Array.from({ length: 6 }, (_, i) => ({ id: i, x: 8 + ((i * 37 + Math.random() * 14) % 80), delay: i * 0.9, gone: false })))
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
          if (e.hazard === 'lion-dance') setLion(null)
          if (e.hazard === 'sky-lanterns') setSkyLanterns(null)
          if (e.hazard === 'frost-glass') {
            frostRef.current = null
            setFrost(false)
          }
          break
        case 'ko': {
          slowUntilRef.current = now + 700
          const f = getFighter(rt.state, e.fighterId)
          if (f && e.fighterId !== ME) spawnBurst(rt, f.body, '#A78BFA', now, { count: 60, speed: 4, ring: true })
          break
        }
        case 'eliminated': {
          // Party: someone is out — they keep their place; the match goes on until one side is left.
          placesRef.current[e.fighterId] = e.place
          const f = getFighter(rt.state, e.fighterId)
          if (e.fighterId === ME) {
            setMyPlace(e.place)
            if (rt.state.phase !== 'over') setBanner({ emoji: '💀', text: `Bạn bị hạ — hạng ${e.place}. Xem tiếp nhé!`, key: now })
          } else if (f && rt.state.phase !== 'over') pushToast(`💀 ${f.name} bị hạ — hạng ${e.place}`, 'info')
          break
        }
        case 'time-up':
          setBanner({ emoji: '⏱️', text: 'Hết giờ!', key: now })
          break
        case 'game-over': {
          if (drill) {
            // Tập Đỡ Đòn ends on the clock: show the score, skip quests / rank / profile.
            const d = drillRef.current
            if (!d.sent) {
              d.sent = true
              const score: DrillScore = { blocks: d.blocks, reflects: d.reflects, hits: d.hits }
              const aim: AimScore = { damage: d.damage, landed: d.landed, stopped: d.stopped }
              const newBest = drill.onFinish(score, aim)
              // Practice for the profile (no wins / rank), but blocks, damage and the drill stars count.
              const log = matchLogRef.current
              if (me && !log.recorded) {
                log.recorded = true
                try {
                  const { profile, unlocked } = recordMatch(parseProfile(window.localStorage.getItem(PROFILE_KEY)), {
                    mode: 'practice',
                    won: false,
                    durationMs: Math.max(0, rt.state.time - log.startedAt),
                    hpLeft: me.hp,
                    maxHp: me.maxHp,
                    casts: me.stats.casts,
                    perfects: log.perfects,
                    bestCombo: log.bestCombo,
                    reflects: me.stats.reflects,
                    blocks: me.stats.blocks,
                    damageDealt: me.stats.damageDealt,
                    weapons: log.weapons,
                    eats: log.eats,
                    fusions: log.fusions,
                    gifts: log.gifts,
                    cleared: log.cleared,
                    arena: arenaId,
                    ...(drill.kind === 'aim' ? { aimStars: aimStars(aim) } : { drillStars: drillStars(score) }),
                  })
                  window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
                  setUnlocks(unlocked)
                } catch {
                  // Storage off: the drill still ends normally.
                }
              }
              window.setTimeout(() => {
                sfx.win()
                setDrillResult({ score, aim, newBest })
                setResult('win')
              }, 900)
            }
            break
          }
          const outcome = matchOutcome(e.winnerTeam, me?.team ?? 0)
          const won = outcome === 'win'
          // The bot's quip is from its side; a draw gets none.
          if (outcome !== 'draw') say(won ? 'lose' : 'win', 1, true)
          const log = matchLogRef.current
          if (!log.recorded && me) {
            log.recorded = true
            const mode: MatchMode = net ? 'online' : tower ? 'tower' : daily ? 'daily' : boss ? 'boss' : settings.mode
            let rankPoints: number | undefined
            if (isRankedMode(mode)) {
              try {
                const r = applyRanked(parseRank(window.localStorage.getItem(RANK_KEY)), { mode, won, draw: outcome === 'draw', hpLeft: me.hp, maxHp: me.maxHp })
                window.localStorage.setItem(RANK_KEY, JSON.stringify(r.state))
                setRankResult(r)
                rankPoints = r.state.points
              } catch {
                // Storage off: no ladder this time.
              }
            }
            let questTotal: number | undefined
            const summaryBase = {
              mode,
              won,
              durationMs: Math.max(0, rt.state.time - log.startedAt),
              hpLeft: me.hp,
              maxHp: me.maxHp,
              casts: me.stats.casts,
              perfects: log.perfects,
              bestCombo: log.bestCombo,
              reflects: me.stats.reflects,
              blocks: me.stats.blocks,
              damageDealt: me.stats.damageDealt,
              weapons: log.weapons,
              eats: log.eats,
              fusions: log.fusions,
              gifts: log.gifts,
              cleared: log.cleared,
              arena: arenaId,
            }
            if (!tutorial) {
              try {
                const day = dateKey(new Date())
                const q = applyQuestMatch(parseQuests(window.localStorage.getItem(QUESTS_KEY), day), day, summaryBase)
                window.localStorage.setItem(QUESTS_KEY, JSON.stringify(q.state))
                setQuestsDone({ list: q.completed, all: q.allDone, streak: q.state.streak })
                questTotal = q.state.done
              } catch {
                // Storage off: no quests this time.
              }
            }
            try {
              const { profile, unlocked } = recordMatch(parseProfile(window.localStorage.getItem(PROFILE_KEY)), {
                ...summaryBase,
                questsDone: questTotal,
                towerCleared: !!tower && won && tower.floor + 1 >= tower.floors,
                rushCleared: !!boss?.rush && won && boss.rush.stage + 1 >= boss.rush.stages,
                rankPoints,
                bossId: boss?.spec.id,
                bossNightmare: !!boss?.nightmare,
              })
              window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
              setUnlocks(unlocked)
            } catch {
              // Private mode / storage full: the match still ends normally.
            }
            daily?.onFinish(won, Math.max(0, rt.state.time - log.startedAt))
            boss?.onFinish(won, Math.max(0, rt.state.time - log.startedAt), rt.state.boss?.phase ?? 0)
          }
          {
            const meF = getFighter(rt.state, ME)
            const oppF = getFighter(rt.state, OPP)
            if (meF && oppF) closeHp(reportRef.current, rt.state.time - matchLogRef.current.startedAt, meF.hp, oppF.hp)
            const rep = reportRef.current
            setReport({ ...rep, dealt: { ...rep.dealt }, taken: { ...rep.taken }, hp: rep.hp.slice() })
          }
          window.setTimeout(() => {
            if (outcome === 'win') sfx.win()
            else if (outcome === 'draw') sfx.draw()
            else sfx.lose()
            setResult(outcome)
          }, 1200)
          break
        }
        default:
          break
      }
    }
  }, [floatAt, pushToast, pushHint, glove.ink, net, tower, daily, boss, settings.mode, say, tutorial, goTutorialStep, showEmote, arenaId, drill, updateShieldHint])

  // ── a finished drawing → recognise → weapon in hand ────────
  const finishDrawing = useCallback((points: StrokePoint[], now: number) => {
    const rt = rtRef.current
    const state = rt.state
    if (state.phase !== 'fight') return
    const me = getFighter(state, ME)
    if (!me || me.hp <= 0) return
    const size = drawingSize(points)
    // A tiny blip (a pose flickering through ☝️ for a moment) is not a drawing — ignore it quietly.
    if (size < MIN_DRAWING_SIZE * 0.45) return
    if (size < MIN_DRAWING_SIZE) {
      pushHint('✏️ Vẽ to hơn chút!', 'small')
      return
    }
    if (hasStatus(state, me, 'stun')) {
      inkFlashRef.current = { points, ok: false, born: now }
      pushToast(fizzleHint('stunned'), 'bad', 'stun')
      return
    }
    const cooling = drawCooldownLeft(state, me)
    if (cooling > 0) {
      inkFlashRef.current = { points, ok: false, born: now }
      pushToast(fizzleHint('cooldown', { cooldownMs: cooling }), 'info', 'cooldown')
      return
    }
    const slots = readySlots(state, me)
    if (!slots.length) {
      // Every card is still spinning: not a bad drawing, so don't count it as one — just say when.
      inkFlashRef.current = { points, ok: false, born: now }
      const nextCardMs = Math.min(...me.cards.map((c) => c.readyAt - state.time))
      pushToast(fizzleHint('not-ready', { nextCardMs: Number.isFinite(nextCardMs) ? nextCardMs : undefined }), 'info', 'notready')
      return
    }
    const candidates = uniqueGlyphs(slots)
    const res = recognize(points, candidates)
    if (!res.glyph) {
      inkFlashRef.current = { points, ok: false, born: now }
      if (net?.role === 'guest') sendAct({ a: 'fizzle' })
      else handleEvents([recordFizzle(state, ME)], now)
      sfx.fizzle()
      const near = res.ranking[0] ? slots.find((s) => s.glyph === res.ranking[0].glyph) : undefined
      const nw = near ? getWeapon(near.weaponId) : null
      pushToast(fizzleHint('unrecognized', { closest: nw ? `${nw.emoji} ${nw.name}` : undefined }), 'bad', 'unrec')
      return
    }
    const slot = pickSlot(slots, res.glyph, me.held?.weaponId)
    if (!slot) return
    const weapon = getWeapon(me.cards[slot.i].weaponId)
    inkFlashRef.current = { points, ok: true, born: now }
    if (net?.role === 'guest') sendAct({ a: 'cast', slot: slot.i, quality: res.quality })
    else handleEvents(castSpell(state, ME, slot.i, res.quality), now)
    const pct = Math.round(res.quality * 100)
    if (isPerfectDraw(res.quality)) {
      pushToast(`✨ HOÀN HẢO ${pct}% · ${weapon.emoji} ${weapon.name} · lá bài quay lại nhanh x2`, 'good')
    } else {
      const g = drawGrade(res.quality)
      pushToast(`${weapon.emoji} ${weapon.name} · nét ${pct}% ${g.icon} ${g.label}`, 'good')
    }
  }, [handleEvents, pushToast, pushHint, net, sendAct])

  // ── Nghiêng & né: the side-step buttons / A–D keys ─────────
  const doDodge = useCallback((dir: 1 | -1) => {
    if (pausedRef.current) return
    const now = performance.now()
    const state = rtRef.current.state
    // Online guest: step straight away on this phone (predicted) and tell the host, which runs the real one;
    // snapshots keep the prediction until the host's copy lands (netcode keepLocalDodge).
    const ev = dodge(state, ME, dir)
    if (!ev.length) return
    if (net?.role === 'guest') sendAct({ a: 'dodge', dir })
    handleEvents(ev, now)
  }, [handleEvents, net, sendAct])

  // ── apply a gesture action to the engine ───────────────────
  const applyAction = useCallback((a: HandAction, now: number) => {
    const state = rtRef.current.state
    // Touch: the glove forms the item's hand sign for a moment as it fires (camera players make it themselves).
    const heldNow = getFighter(state, ME)?.held
    const heldSign = heldNow ? getWeapon(heldNow.weaponId).sign : undefined
    if (heldSign && heldSign !== 'fist' && (a.type === 'shot' || a.type === 'blast' || a.type === 'snap')) shownSignRef.current = { sign: heldSign, until: now + (a.type === 'snap' ? 650 : 500) }
    if (net?.role === 'guest') {
      // The guest's game is a mirror: actions go to the host, results come back as events.
      if (a.type === 'weak-throw') pushHint('↗️ Vung nhanh, dứt khoát về phía đối thủ để ném', 'weak')
      else if (a.type === 'throw') {
        sendAct({ a: 'throw', velocity: a.velocity, power: a.power })
        if (a.power > 1.15) pushToast('💪 Cú ném cực mạnh!', 'good', 'power')
      } else if (a.type === 'shot') sendAct({ a: 'shot', velocity: a.velocity })
      else if (a.type === 'bow') sendAct({ a: 'bow', velocity: a.velocity, charge: a.charge })
      else if (a.type === 'slam') {
        sendAct({ a: 'slam', laneX: a.laneX })
        if (!rtRef.current.reducedMotion) rtRef.current.shakeUntil = now + 250
      } else if (a.type === 'slash') sendAct({ a: 'slash', velocities: a.velocities })
      else if (a.type === 'beam') {
        sendAct({ a: 'beam', on: a.on, origin: a.origin, dir: a.dir })
        setBeam(state, ME, a.on, a.origin, a.dir)
      } else if (a.type === 'eat') sendAct({ a: 'eat' })
      else if (a.type === 'summon') sendAct({ a: 'summon' })
      else if (a.type === 'blast') sendAct({ a: 'blast', velocity: a.velocity, charge: a.charge })
      else if (a.type === 'snap') sendAct({ a: 'snap' })
      return
    }
    let ev: GameEvent[] = []
    switch (a.type) {
      case 'throw':
        ev = throwHeld(state, ME, a.velocity, a.power)
        if (a.power > 1.15) pushToast('💪 Cú ném cực mạnh!', 'good', 'power')
        break
      case 'weak-throw':
        pushHint('↗️ Vung nhanh, dứt khoát về phía đối thủ để ném', 'weak')
        break
      case 'shot':
        ev = fireShot(state, ME, a.velocity)
        break
      case 'bow':
        ev = releaseBow(state, ME, a.velocity, a.charge)
        break
      case 'slam':
        ev = slam(state, ME, a.laneX)
        if (ev.length && !rtRef.current.reducedMotion) rtRef.current.shakeUntil = now + 250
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
      case 'blast':
        ev = fireBlast(state, ME, a.velocity, a.charge)
        if (ev.length && !rtRef.current.reducedMotion) rtRef.current.shakeUntil = now + 120
        break
      case 'snap':
        ev = snapFingers(state, ME)
        break
    }
    if (ev.length) handleEvents(ev, now)
  }, [handleEvents, pushToast, pushHint, net, sendAct])

  // ── live guess of the drawing in progress (for the cards) ──
  const liveMatch = (): Hud['match'] => {
    const c = collectorRef.current
    const state = rtRef.current.state
    const me = getFighter(state, ME)
    if (!me || c.points.length < 6 || drawingSize(c.points) < MIN_DRAWING_SIZE * 0.7) return null
    const slots = readySlots(state, me)
    const res = recognize(c.points, uniqueGlyphs(slots))
    const slot = res.glyph ? pickSlot(slots, res.glyph, me.held?.weaponId) : undefined
    return slot ? { slot: slot.i, quality: res.quality } : null
  }

  // ── multiplayer: send our side of the game ─────────────────
  const syncNet = (now: number) => {
    if (!net) return
    const rt = rtRef.current
    const link = net.link
    if (net.party && net.role === 'host') {
      // Party host: what happened + the WORLD, one broadcast for everyone (each phone turns it to its seat).
      const pn = net.party
      const hostTeam = partyRef.current?.hostTeam ?? 0
      const out = netOutEventsRef.current.splice(0)
      if (out.length) pn.broadcast({ t: 'wevents', events: out })
      const live = pn.links.filter((l) => l && l.status !== 'closed')
      const relay = live.some((l) => l?.status === 'relay')
      const hz = snapshotHz(relay ? 'relay' : 'direct', Math.max(1, live.length))
      if (now - lastSnapSentRef.current >= 1000 / hz) {
        lastSnapSentRef.current = now
        pn.broadcast({ t: 'world', state: hostViewToWorld(rt.state, hostTeam) }, { fast: true, key: 'world' })
      }
      return
    }
    if (net.role === 'host') {
      const out = netOutEventsRef.current.splice(0)
      if (out.length) link.send({ t: 'events', events: out })
      const hz = link.status === 'relay' ? SNAPSHOT_HZ.relay : SNAPSHOT_HZ.direct
      if (now - lastSnapSentRef.current >= 1000 / hz) {
        lastSnapSentRef.current = now
        link.send({ t: 'snap', state: mirrorState(rt.state) }, { fast: true, key: 'snap' })
      }
    } else {
      const me = getFighter(rt.state, ME)
      const every = link.status === 'relay' ? 130 : 33
      if (me && now - lastHandSentRef.current >= every) {
        lastHandSentRef.current = now
        link.send({ t: 'hand', pos: me.hand, vel: me.handVel }, { fast: true, key: 'hand' })
      }
    }
  }

  // ── party: stream my drawing to the others (realtime ink) ──
  const emitInk = (msg: InkMessage) => {
    if (!net?.party) return
    if (net.role === 'guest') net.link.send(msg, { fast: true })
    else {
      const out = forwardInk(msg, 0)
      for (const k of inkRecipients(wantsInkRef.current, 0)) net.party.links[k]?.send(out, { fast: true })
    }
  }
  const streamInk = (now: number) => {
    const io = inkOutRef.current
    const pts = collectorRef.current.points
    const cam = rtRef.current.cam
    if (!pts.length) {
      if (io.stroke !== null) {
        // The drawing is finished: close its last stroke — the others see it fade out.
        const r = inkChunk(io.sender, io.pts, now, 0, true)
        io.sender = r.sender
        if (r.msg) emitInk(r.msg)
        io.stroke = null
        io.pts = []
      }
      return
    }
    const last = pts[pts.length - 1]
    if (io.stroke === null && io.had) {
      // A new drawing: wipe the old one off the others' cards first.
      const r = inkClear(io.sender)
      io.sender = r.sender
      emitInk(r.msg)
    }
    io.had = true
    if (io.stroke !== null && last.stroke !== io.stroke) {
      const r = inkChunk(io.sender, io.pts, now, 0, true)
      io.sender = r.sender
      if (r.msg) emitInk(r.msg)
      io.pts = []
    }
    const every = inkFlushMs(net?.link.status === 'relay' ? 'relay' : 'direct')
    if (io.stroke === last.stroke && now - io.sender.lastAt < every) return
    // Card space: the screen's longer side is 1 (same for every phone shape); the receiver fits the shape to its card.
    const S = Math.max(1, cam.width, cam.height)
    const ox = (S - cam.width) / 2
    const oy = (S - cam.height) / 2
    let i = pts.length - 1
    while (i > 0 && pts[i - 1].stroke === last.stroke) i--
    io.stroke = last.stroke
    io.pts = pts.slice(i).map((q): InkPoint => [(q.x + ox) / S, (q.y + oy) / S])
    const r = inkChunk(io.sender, io.pts, now, every)
    io.sender = r.sender
    if (r.msg) emitInk(r.msg)
  }

  // ── the per-frame tick (called from the 3D scene) ──────────
  /** Tutorial upkeep: keep the card the step needs in hand; the dummy throws during the shield step. */
  const tutorialTick = (now: number): GameEvent[] => {
    const state = rtRef.current.state
    const me = getFighter(state, ME)
    const dummy = getFighter(state, OPP)
    if (!me || !dummy) return []
    const need = TUTORIAL_STEP_BY_ID[tutRef.current].weaponId
    if (need && me.held?.weaponId !== need && !me.cards.some((c) => c.weaponId === need)) {
      me.cards[0] = { weaponId: need, readyAt: 0 }
    }
    if (tutRef.current !== 'shield') return []
    const plan = dummyPlanRef.current
    if (now < plan.at) return []
    if (plan.stage === 'wait') {
      // Show it coming: "Đang vẽ: Quả Cầu Lửa".
      setIntent(state, OPP, { weaponId: 'fireball', startedAt: state.time, castAt: state.time + 1600 })
      dummyPlanRef.current = { stage: 'intent', at: now + 1600 }
      return []
    }
    if (plan.stage === 'intent') {
      setIntent(state, OPP, null)
      dummy.cards[0] = { weaponId: 'fireball', readyAt: 0 }
      dummy.drawReadyAt = 0
      dummyPlanRef.current = { stage: 'held', at: now + 900 }
      return castSpell(state, OPP, 0, 0.7)
    }
    const spec = getWeapon('fireball').projectile
    dummyPlanRef.current = { stage: 'wait', at: now + DUMMY_THROW_DELAY_MS + 2000 }
    if (!spec || !dummy.held) return []
    // A slow, readable lob.
    return throwHeld(state, OPP, aimVelocity(dummy.hand, me.body, spec.speed * 0.6, spec.gravity * state.rules.gravity), 1)
  }

  tickRef.current = (dt: number, now: number) => {
    if (!sceneLiveRef.current) {
      sceneLiveRef.current = true
      setSceneLive(true)
    }
    // Tạm dừng: nothing moves (input is dropped so a stray touch doesn't fire on resume).
    // The "camera didn't open" card also holds the countdown until it's read.
    if (pausedRef.current || camFailRef.current) {
      touchQueueRef.current.length = 0
      return
    }
    const rt = rtRef.current
    // 0. Multiplayer: take in what the other phone sent.
    if (net?.party) {
      const inbox = netInboxRef.current.splice(0)
      const p = partyRef.current
      for (const { m, seat } of inbox) {
        if (net.role === 'host') {
          if (m.t === 'act') {
            const ev = applyGuestAction(rt.state, seat, m.action)
            if (ev.length) handleEvents(ev, now)
          } else if (m.t === 'hand') applyGuestHand(rt.state, seat, m.pos, m.vel)
          else if (m.t === 'leave' && !goneSeatsRef.current.has(seat)) {
            // That phone left (or dropped for good): they're out where they stand; the match goes on.
            goneSeatsRef.current.add(seat)
            delete lostAtRef.current[seat]
            const f = getFighter(rt.state, partyId(seat))
            const ev = forfeit(rt.state, partyId(seat))
            if (f && rt.state.phase !== 'over') pushToast(`🚪 ${f.name} đã rời trận`, 'info')
            if (ev.length) handleEvents(ev, now)
          }
        } else if (m.t === 'world' && p) {
          const view = toSeatView(m.state, p.you)
          keepLocalHand(view, rt.state, ME)
          keepLocalDodge(view, rt.state, ME)
          rt.state = view
        } else if (m.t === 'wevents' && p?.frame) {
          const fr = p.frame
          // Our own side-step already played (predicted) when we pressed the button.
          const evs = m.events.filter((e) => e.type !== 'creature-fire').map((e) => eventToSeat(fr, e)).filter((e) => !(e.type === 'dodge' && e.fighterId === ME))
          if (evs.length) handleEvents(evs, now)
        }
      }
      // Host: a guest whose link stayed lost too long is out.
      // The clock only runs once the fight is on: phones busy loading the camera / hand model during
      // the countdown can miss a few heartbeats without being thrown out.
      if (net.role === 'host') {
        const counting = rt.state.phase === 'fight'
        for (const [k, at] of Object.entries(lostAtRef.current)) {
          if (!counting) lostAtRef.current[Number(k)] = now
          else if (now - at > PARTY_DROP_GRACE_MS) {
            // Hang up on a phone that went quiet (the link chip then only reflects those still here).
            net.party.links[Number(k)]?.close()
            netInboxRef.current.push({ m: { t: 'leave' }, seat: Number(k) })
          }
        }
      }
    } else if (net) {
      const inbox = netInboxRef.current.splice(0)
      for (const { m } of inbox) {
        if (net.role === 'host') {
          if (m.t === 'act') {
            const ev = applyNetAction(rt.state, OPP, mirrorAction(m.action))
            if (ev.length) handleEvents(ev, now)
          } else if (m.t === 'hand') applyRemoteHand(rt.state, OPP, m.pos, m.vel)
        } else if (m.t === 'snap') {
          keepLocalHand(m.state, rt.state, ME)
          keepLocalDodge(m.state, rt.state, ME)
          rt.state = m.state
        } else if (m.t === 'events') {
          // Our own side-step already played (predicted) when we pressed the button.
          const evs = m.events.filter((e) => !(e.type === 'dodge' && e.fighterId === ME))
          if (evs.length) handleEvents(evs, now)
        }
      }
    }
    const state = rt.state
    const me = getFighter(state, ME)
    // Party views have no 'opp': whoever I'm attacking (or anyone else) stands in for it.
    const opp = getFighter(state, OPP) ?? enemyOf(state, me ?? state.fighters[0]) ?? state.fighters.find((f) => f.id !== ME)
    if (!me || !opp) return

    // Optional gyro look-around — stabilised, advanced once per frame. Input
    // below and the renderer both read this same rt.cam, so aim matches view.
    const look = settings.useGyro ? gyroRef.current.step(dt) : null
    if (look) {
      lookYawRef.current = (-look.yaw * Math.PI) / 180
      rt.cam = { ...rt.cam, pitch: DEFAULT_PITCH + (look.pitch * Math.PI) / 180 }
    }
    // Party: turning is how you aim. (?net=local tests can set the yaw directly.)
    const turnAim = !!party && (!!look || debugYawRef.current !== null)
    if (party && debugYawRef.current !== null) lookYawRef.current = (debugYawRef.current * Math.PI) / 180
    else if (party && !look) {
      // No gyro on this phone: the view turns towards whoever you picked (tap a name in the strip).
      const tgt = enemyOf(state, me)
      const want = tgt ? bearingOf(state, tgt.id) ?? 0 : lookYawRef.current
      lookYawRef.current += (want - lookYawRef.current) * Math.min(1, dt / (rt.reducedMotion ? 450 : 220))
    }
    // Nghiêng & né: your eyes go where your body steps (still facing the arena's middle line, so the
    // rival stays in view), tilted with the lean (reduced motion: barely tilted, just the slide).
    // Set before input runs, so aiming and the shield follow the moved view.
    const camX = me.body.x
    const camYaw = lookYawRef.current + dodgeYaw(camX)
    const camRoll = dodgeRoll(dodgeLean(me.dodge, state.time), rt.reducedMotion)
    if (rt.cam.pos.x !== camX || rt.cam.yaw !== camYaw || (rt.cam.roll ?? 0) !== camRoll) rt.cam = { ...rt.cam, pos: { ...rt.cam.pos, x: camX }, yaw: camYaw, roll: camRoll }
    const cam = rt.cam
    // Several opponents: turning the phone aims at whoever is nearest the middle of the view.
    if (party) {
      if (turnAim && state.phase !== 'over' && me.hp > 0 && now >= manualTargetUntilRef.current) {
        const cur = enemyOf(state, me)?.id ?? null
        const want = pickTargetByYaw(state, lookYawRef.current, cur)
        if (want && want !== cur) chooseTarget(want)
      }
    } else if (look && state.phase !== 'over') {
      const want = aimTargetFor(state, me, { pos: cam.pos, yaw: cam.yaw }, { now, manualUntil: manualTargetUntilRef.current })
      if (want) chooseTarget(want)
    }
    const aimAt = enemyOf(state, me) ?? opp
    const screen = { w: cam.width, h: cam.height }
    const lensScale = lensRef.current === 'ultra' ? 0.55 : 1
    const reachGain = SENSITIVITY_GAIN[quick.sensitivity] * (lensRef.current === 'ultra' ? 1.3 : 1)
    const currentWeapon = () => (hasStatus(state, me, 'stun') || me.hp <= 0 ? null : heldWeapon(me))

    // 1. Input → a list of samples for this frame. The camera gives one per
    //    video frame; touch gives one per pointer event (so a fast flick is
    //    measured properly even when the frame rate drops).
    interface Input {
      sample: HandSample
      pen: { down: boolean; x: number; y: number }
      /** Air-drawing gestures (camera only). */
      air?: AirPenFrame
    }
    const inputs: Input[] = []
    const c = collectorRef.current
    let handFromCamera = false
    const tracker = trackerRef.current
    const video = videoRef.current
    if (tracker && video) {
      const frame = tracker.detect(video, now)
      const ch = camHandRef.current
      const fresh = frame !== ch.frame
      ch.frame = frame
      const lost = !frame.landmarks
      if (frame.landmarks && fresh) {
        if (!handSeenRef.current) {
          handSeenRef.current = true
          setHandSeen(true)
        }
        ch.seenAt = now
        const vid = { w: video.videoWidth || screen.w, h: video.videoHeight || screen.h }
        // The whole camera picture spans the screen (palm × sensitivity), fingers keep their shape.
        const raw = mapHandToScreen(frame.landmarks, vid, screen, mirrored, reachGain)
        const palmN = palmOfLandmarks(frame.landmarks)
        if (palmN) handMonRef.current = { palm: palmN, at: now, video: vid, screen, mirrored, gain: reachGain }
        // One Euro filter: steady when still, no lag on a fast flick.
        ch.screen = lmFilterRef.current.filter(raw, now)
        ch.depth = Math.max(0, Math.min(1, depthFilterRef.current.filter(depthFromPalm(frame.palmSize, lensScale), now)))
        ch.palmNorm = frame.palmSize / lensScale
        ch.pose = frame.pose
      }
      // 👁️ "I'm watching you": ✌️ aimed back at yourself, close — then turned to the opponent while pulling
      // the hand away → the view looks straight at the opponent again (like 🧭). While the sign is on,
      // the hand's other gestures are ignored, so it never drops, throws or erases anything.
      if (fresh) {
        const vw = video.videoWidth || screen.w
        const vh = video.videoHeight || screen.h
        const wf = watchUpdate(watchRef.current, frame.landmarks ? portraitMetric(frame.landmarks, vw, vh) : null, frame.palmSize, now)
        watchBusyRef.current = wf.busy
        if (wf.armed && !watchArmedRef.current) pushHint('👁️ Giờ quay 2 ngón về phía đối thủ · đưa tay ra xa', 'watch-armed', 3)
        watchArmedRef.current = wf.armed
        if (wf.fired) {
          gyroRef.current.recentre()
          sfx.whoosh()
          vibrate([20, 40, 20])
          setWatchFx((k) => k + 1)
          pushToast('👁️ Nhìn thẳng lại đối thủ', 'good', 'watch')
        }
      }
      const watching = watchBusyRef.current
      // Siêu Anh Hùng: read the hand sign on every new camera frame (and the snap movement).
      const sg = signRef.current
      const heldSign = currentWeapon()?.sign ?? null
      let snapPulse = false
      if (fresh) {
        sg.raw = frame.landmarks ? classifySign(frame.landmarks) : null
        snapPulse = heldSign === 'snap' && sg.snap.update(now, frame.landmarks ?? null)
      }
      const signFrame = sg.tracker.update(now, sg.raw)
      if (heldSign && (signFrame.sign === heldSign || snapPulse || (heldSign === 'fist' && ch.pose === 'grab'))) sg.lastSignAt = now
      // Gentle nudge: holding a sign item for a while without ever making its sign.
      const heldKey = heldSign ? `${currentWeapon()?.id ?? ''}@${getFighter(rt.state, ME)?.held?.since ?? 0}` : ''
      if (heldKey !== sg.heldKey) {
        sg.heldKey = heldKey
        sg.heldSince = now
      }
      if (heldSign && ch.screen && signHintDue(heldSign, now, sg.heldSince, sg.lastSignAt) && now - sg.hintAt > 6000) {
        sg.hintAt = now
        const h = SIGN_HINT[heldSign]
        pushHint(`${h.emoji} Ra dấu tay để dùng: ${h.text}`, 'sign-hint')
      }
      if (ch.screen && (!lost || now - ch.seenAt < HAND_LOST_GRACE_MS)) {
        handFromCamera = true
        touchQueueRef.current = []
        const target = ch.screen
        // The tracker runs at ~30 fps; ease the drawn hand towards it every frame so it moves at 60.
        const k = easeFactor(dt, HAND_DISPLAY_HALF_LIFE_MS)
        const prev = ch.display
        ch.display = prev
          ? prev.map((d, i) => ({ x: d.x + (target[i].x - d.x) * k, y: d.y + (target[i].y - d.y) * k, z: (d.z ?? 0) + ((target[i].z ?? 0) - (d.z ?? 0)) * k }))
          : target.map((p) => ({ ...p }))
        // While the hand is briefly lost, keep its last pose so a stroke isn't cut.
        // While a 🤟 item is held, the sign itself (read as ☝️ by the basic poses) never starts a drawing.
        const pf = airPenRef.current.update(now, sg.gate.filter(now, watching ? 'other' : lost ? ch.pose : frame.pose, sg.raw, heldSign), { hasInk: c.hasInk, holding: !!currentWeapon() })
        const palm = palmCenter(target)
        const tip = target[INDEX_TIP]
        airRef.current = { pen: pf, tip: ch.display[INDEX_TIP] }
        // Sign items only work while their sign is made (🤟 / ✋ debounced, ✊ for the rage fist, the snap from its movement).
        const engaged = !watching && signEngaged(heldSign, signFrame.sign, pf.pose, (pf.pose === 'grab' || pf.pose === 'pinch') && !pf.penDown) && !pf.penDown
        inputs.push({
          sample: { t: now, x: palm.x, y: palm.y, depth: ch.depth, engaged, tracked: true, freeSwing: !watching && !pf.penDown && heldSign !== 'fist', snap: snapPulse && !watching },
          pen: { down: pf.penDown, x: tip.x, y: tip.y },
          air: pf,
        })
        const shown = ch.display
        // Shrink the drawn hand around the palm — but around the fingertip while the pen is down,
        // so the drawn index tip sits on the stroke instead of short of it (eased: no jump).
        camTipWeightRef.current = easePivotWeight(camTipWeightRef.current, pf.penDown, dt)
        const pc = displayPivot(palmCenter(shown), shown[INDEX_TIP], camTipWeightRef.current)
        const joints = landmarksToWorld(
          cam,
          shown,
          (l) => ({ x: pc.x + (l.x - pc.x) * HAND_DISPLAY_SCALE, y: pc.y + (l.y - pc.y) * HAND_DISPLAY_SCALE }),
          handDistance(ch.depth),
          ch.palmNorm / HAND_DISPLAY_SCALE
        )
        rt.hand = { visible: true, joints, pose: pf.pose, engaged, drawing: pf.penDown }
        shownSignRef.current = { sign: heldSign && !pf.penDown && (heldSign === 'fist' ? pf.pose === 'grab' : heldSign === 'snap' ? snapPulse || pf.pose === 'pinch' : signFrame.sign === heldSign) ? heldSign : null, until: now + 150 }
      } else if (ch.screen) {
        // Hand gone for good: start fresh next time it shows up.
        ch.screen = null
        ch.display = null
        lmFilterRef.current.reset()
        depthFilterRef.current.reset()
        airPenRef.current.reset()
        airRef.current = { pen: null, tip: null }
        signRef.current.tracker.reset()
        signRef.current.snap.reset()
        signRef.current.gate.reset()
      }
    }
    if (!handFromCamera && !inputAllowed(arOnly, 'touch')) {
      // AR-only room: a finger on the arena never draws, swings, throws, aims or blocks —
      // the hand just rests until the camera sees the real one (on-screen buttons still work).
      touchQueueRef.current.length = 0
      gestureRef.current = { down: false, weapon: false }
      const rest = touchRestPoint(screen.w, screen.h, quick.leftHanded, restHolding(currentWeapon()))
      inputs.push({ sample: { t: now, x: rest.x, y: rest.y, depth: 0.5, engaged: false, tracked: false }, pen: { down: false, x: rest.x, y: rest.y } })
    } else if (!handFromCamera) {
      const queue = touchQueueRef.current.splice(0)
      const t = touchRef.current
      // Holding something: rest high so it shows above the panels; empty: tuck the hand low.
      const rest = touchRestPoint(screen.w, screen.h, quick.leftHanded, restHolding(currentWeapon()))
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
        // With ink already on screen, a new press continues the drawing instead.
        const weaponNow = !!currentWeapon() && !c.hasInk && !drawArmRef.current
        // A new press always starts a new gesture (even if the previous release was lost).
        const pressed = q.down && (q.start || !gestureRef.current.down)
        if (pressed) gestureRef.current = { down: true, weapon: weaponNow }
        if (!q.down) gestureRef.current = { down: false, weapon: false }
        const weaponGesture = gestureRef.current.weapon
        // Găng Lục Ngọc on touch: two quick taps = the snap.
        const tapSnap = pressed && weaponGesture && currentWeapon()?.use === 'snap' && signRef.current.tap.press(q.t, q.x, q.y)
        inputs.push({
          // A press lands wherever the finger touches — that jump from the resting hand isn't a swing.
          sample: { t: q.t, x: q.x, y: q.y, depth: 0.5, engaged: q.down && weaponGesture, tracked: true, fresh: pressed, snap: tapSnap },
          pen: { down: q.down && !weaponGesture, x: q.x, y: q.y },
        })
      }
    }

    let lastFrame: ReturnType<HandController['update']> | null = null
    let last: Input | null = null
    // Drawing cooldown: right after a weapon appears you can't start a new drawing.
    const drawLocked = state.phase === 'fight' && drawCooldownLeft(state, me) > 0
    for (const input of inputs) {
      const { sample, air } = input
      let pen = input.pen
      if (pen.down && drawLocked && !c.hasInk) {
        pen = { ...pen, down: false }
        if (!currentWeapon()) pushToast(`⏳ Hồi chiêu vẽ ${(drawCooldownLeft(state, me) / 1000).toFixed(1)}s`, 'info', 'cooldown')
      }
      // 2. Drawing (wind blows the ink sideways).
      let px = pen.x
      let py = pen.y
      if (state.hazard?.id === 'wind' && c.hasInk) {
        px += ((now - strokeStartRef.current) / 1000) * WIND_DRIFT_PX_PER_S * (state.windDir || 1)
        py += Math.sin(now / 120) * 6
      }
      if (pen.down && state.phase === 'fight') {
        if (!c.isDown) {
          if (!c.hasInk) {
            strokeStartRef.current = now
            inkSourceRef.current = air ? 'air' : 'touch'
          }
          c.penDown(px, py, sample.t)
        } else c.penMove(px, py, sample.t)
      } else if (c.isDown) c.penUp(sample.t, air ? AIR_TAIL_TRIM_MS : 0)
      if (air?.clear && c.hasInk) {
        c.reset()
        sfx.whoosh()
        vibrate(25)
        pushToast('🧽 Đã xoá nét — vẽ lại nhé', 'info', 'clear')
      }
      if (air?.finish) {
        const pts = c.finish()
        if (pts) finishDrawing(pts, now)
      }
      if (air?.drop && currentWeapon()) {
        dropWeapon()
        pushToast('👋 Đã bỏ món đồ', 'info', 'drop')
      }

      // 3. Gesture controller → actions (not while a drawing is in progress).
      const ctlWeapon = pen.down || c.hasInk ? null : currentWeapon()
      const stNow = rtRef.current.state
      const meNow = stNow.circle ? getFighter(stNow, ME) : undefined
      lastFrame = controllerRef.current.update(sample, {
        cam,
        weapon: ctlWeapon,
        target: aimAt.body,
        gravity: stNow.rules.gravity,
        gift: stNow.gift?.pos ?? null,
        // Party circle: aim square to the line to the chosen opponent, slam lanes in the engine's frame.
        aimNormal: meNow ? flatUnit(sub(aimAt.body, meNow.body)) : null,
        laneAt: meNow ? (p) => slamLaneAt(rtRef.current.state, ME, p) : undefined,
      })
      for (const a of lastFrame.actions) applyAction(a, now)
      last = { ...input, pen }
    }
    const airInk = inkSourceRef.current === 'air'
    c.gapMs = airInk ? AIR_DRAWING_GAP_MS : DRAWING_GAP_MS
    c.maxMs = airInk ? AIR_MAX_DRAWING_MS : MAX_DRAWING_MS
    const done = c.tick(now)
    if (done) finishDrawing(done, now)

    if (lastFrame && last) {
      const { sample, pen } = last
      const w = pen.down || c.hasInk ? null : currentWeapon()
      rt.bowCharge = lastFrame.bowCharge
      rt.eatProgress = lastFrame.eatProgress
      HERO_LIVE.charge = w?.use === 'blast' ? lastFrame.blastCharge : 0
      // Găng Phản Lực on touch: the palm opens while it charges.
      if (!handFromCamera && w?.use === 'blast' && lastFrame.blastCharge > 0) shownSignRef.current = { sign: 'palm', until: now + 120 }
      // Tơ Nhện Bắn Tay on touch: aiming with a finger down already shows the 🤟 sign,
      // and the gauntlet's thumb presses on the middle finger, ready to snap (the second tap snaps).
      if (!handFromCamera && w?.sign === 'snap' && sample.engaged) shownSignRef.current = { sign: 'snap', until: Math.max(shownSignRef.current.until, now + 120) }
      if (!handFromCamera && w?.sign === 'spider' && sample.engaged) shownSignRef.current = { sign: 'spider', until: Math.max(shownSignRef.current.until, now + 120) }
      const shown = shownSignRef.current
      rt.handSign = w?.sign && now < shown.until && shown.sign === w.sign ? shown.sign : null
      rt.bowAnchor = w?.use === 'bow' && lastFrame.aim && sample.engaged ? screenToWorld(cam, lastFrame.aim.x, lastFrame.aim.y, handDistance(sample.depth)) : null
      // Touch: the reticle shows only while the finger is down (at rest it would sit on the knuckles).
      aimRef.current = w && (w.use === 'gun' || w.use === 'beam') && sample.tracked && (handFromCamera || sample.engaged) ? lastFrame.aim : null
      setHand(state, ME, sample.tracked ? lastFrame.handWorld : restingHand(me.body, me.forwardZ, true), lastFrame.handVel)
      if (!handFromCamera) {
        // Template hand under the finger, in a pose that matches what you're doing.
        const pose: HandPose = pen.down ? 'point' : sample.engaged ? (w && ['bow', 'gun', 'beam'].includes(w.use) ? 'pinch' : 'grab') : 'open'
        const dist = handDistance(0.5)
        const lefty = quick.leftHanded
        let joints = placeTemplateHand(cam, sample.x, sample.y, dist, pose, TEMPLATE_ROLL, lefty)
        if (pen.down) {
          // Put the index fingertip exactly under the finger.
          const d = sub(screenToWorld(cam, sample.x, sample.y, dist), joints[8])
          joints = joints.map((j) => add(j, d))
        }
        rt.hand = { visible: true, joints, pose, engaged: sample.engaged, drawing: pen.down, template: true }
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

    // 4b. Frosted glass: paint it once, then wipe where the hand goes.
    const fr = frostRef.current
    const fc = frostCanvasRef.current
    if (fr && fc && !fr.melted) {
      const ctx = fc.getContext('2d')
      if (ctx && !fr.painted) {
        fr.painted = true
        fc.width = screen.w
        fc.height = screen.h
        paintFrost(ctx, screen.w, screen.h * FROST.top, screen.h * (FROST.bottom - FROST.top))
      }
      if (ctx && last?.sample.tracked) {
        const bandTop = screen.h * FROST.top
        const bandH = screen.h * (FROST.bottom - FROST.top)
        // Wipe along the whole path since last frame, so fast swipes leave no gaps.
        const to = { x: last.sample.x, y: last.sample.y }
        const from = fr.last ?? to
        const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (FROST.radius * 0.5)))
        let cleared = 0
        ctx.globalCompositeOperation = 'destination-out'
        for (let k = 1; k <= steps; k++) {
          const x = from.x + ((to.x - from.x) * k) / steps
          const y = from.y + ((to.y - from.y) * k) / steps
          const g = ctx.createRadialGradient(x, y, FROST.radius * 0.4, x, y, FROST.radius)
          g.addColorStop(0, 'rgba(0,0,0,1)')
          g.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(x, y, FROST.radius, 0, Math.PI * 2)
          ctx.fill()
          cleared += wipeFrost(fr.grid, x, y - bandTop, FROST.radius, screen.w, bandH)
        }
        ctx.globalCompositeOperation = 'source-over'
        fr.last = to
        if (cleared && frostClearedFraction(fr.grid) >= FROST.clearAt) {
          fr.melted = true
          fc.style.opacity = '0'
          sfx.reflect()
          pushToast('❄️ Lau sạch kính rồi!', 'good', 'frost')
          matchLogRef.current.cleared++
        }
      } else {
        fr.last = null
      }
    }

    // 5. Simulate (briefly in slow motion after a big moment).
    const simDt = now < slowUntilRef.current ? dt * HIT_STOP_SCALE : dt
    const events = step(state, simDt)
    // Tập Đỡ Đòn: halfway through, the thrower speeds up.
    if (drill && !drillRef.current.ramped && state.endsAt !== null && state.phase === 'fight' && state.time >= state.endsAt - DRILL_MS * (1 - DRILL_RAMP_AT)) {
      drillRef.current.ramped = true
      botRef.current?.setDifficulty('hard')
      setBanner({ emoji: '⚡', text: drill.kind === 'aim' ? 'Tăng tốc! Bù nhìn đỡ nhanh hơn' : 'Tăng tốc! Bù nhìn ném nhanh hơn', key: now })
    }
    if (botRef.current) {
      events.push(...botRef.current.update(state, simDt))
      // Bot patience: say once per weapon that it's holding its attack until your shield fades.
      const wu = getWindUp(state, OPP)
      if (wu?.waiting && waitToastRef.current !== wu.heldSince) {
        waitToastRef.current = wu.heldSince
        pushToast(`⏳ ${getFighter(state, OPP)?.name ?? 'Đối thủ'} giữ đòn, chờ khiên bạn tắt — chuẩn bị né!`, 'bad', 'wait-shield')
      }
    }
    if (tutorial && state.phase === 'fight') events.push(...tutorialTick(now))
    // The guest only predicts motion between snapshots; what happened comes from the host.
    if (events.length && !isGuest) handleEvents(events, now)
    if (net) syncNet(now)
    if (state.phase === 'countdown') {
      const cd = Math.ceil((state.countdownEndsAt - state.time) / 1000)
      if (cd !== lastCountdownRef.current) {
        lastCountdownRef.current = cd
        if (cd > 0) sfx.countdown(false)
      }
    }

    // 6. Ink overlay (+ party: my drawing goes out live, the others' tags follow them).
    drawInk(now)
    if (party && state.phase === 'fight' && me.hp > 0) streamInk(now)
    // Đồ hoạ Mới: the others' drawings glow in front of them in the scene (the old renderer keeps the card over the head).
    rtRef.current.inkBoards = party && quickRef.current.inkLive ? inkBoardsRef.current : null
    tagsUpdaterRef.current?.(now)

    // 7. HUD at 10 Hz.
    if (now - lastHudRef.current > 100) {
      lastHudRef.current = now
      const match = liveMatch()
      rt.matchSlot = match?.slot ?? null
      setHud(snapshot(rt, match, camHandRef.current.display ? airPenRef.current.pose : null))
      const track = handTrackState({ active: !!trackerRef.current, seenAt: handSeenRef.current ? camHandRef.current.seenAt : null, now })
      if (track !== handTrackRef.current) {
        handTrackRef.current = track
        setHandTrack(track)
      }
      const ink = collectorRef.current.hasInk
      if (ink !== inkActiveRef.current) {
        inkActiveRef.current = ink
        setInkActive(ink)
      }
      if (party) {
        const list = partyStrip(state, placesRef.current)
        const k = stripKey(list)
        if (k !== stripKeyRef.current) {
          stripKeyRef.current = k
          setStrip(list)
        }
        for (const id of Object.keys(inkBoardsRef.current)) inkBoardsRef.current[id] = pruneInk(inkBoardsRef.current[id], now)
      }
      const chips = party ? [] : targetChips(state, me)
      const chipsKey = chips.map((x) => `${x.id}:${x.selected ? 1 : 0}:${Math.round(x.hpShare * 20)}`).join('|')
      if (chipsKey !== targetsKeyRef.current) {
        targetsKeyRef.current = chipsKey
        setTargets(chips)
      }
      const foe = getFighter(state, OPP) ?? enemyOf(state, me)
      if (state.phase === 'fight' && foe) sampleHp(reportRef.current, state.time - matchLogRef.current.startedAt, me.hp, foe.hp)
      if (musicRef.current?.playing && foe) musicRef.current.setIntensity(intensityFor(me.hp / me.maxHp, foe.hp / foe.maxHp))
      // Low HP: a soft heartbeat that quickens as you get closer to 0.
      const danger = state.phase === 'fight' ? lowHpDanger(me.hp, me.maxHp) : 0
      if (danger > 0 && now >= heartRef.current) {
        playSound(HEARTBEAT, { vol: 0.55 + danger * 0.45, jitter: false })
        heartRef.current = now + heartbeatIntervalMs(danger)
      }
      if (net) {
        // Show the other player what you're drawing (like the bot's telegraph).
        const wid = match && state.phase === 'fight' ? me.cards[match.slot]?.weaponId ?? null : null
        if (wid !== sentIntentRef.current) {
          sentIntentRef.current = wid
          if (isGuest) sendAct({ a: 'intent', weaponId: wid })
          else applyNetAction(state, ME, { a: 'intent', weaponId: wid })
        }
      }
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
      for (const [width, col, blur] of [[15, color, 26], [5, '#FAFAFA', 8]] as [number, string, number][]) {
        ctx.strokeStyle = col
        ctx.lineWidth = width
        ctx.shadowColor = color
        ctx.shadowBlur = blur
        ctx.beginPath()
        // Smooth curve through the midpoints of each stroke.
        let i = 0
        while (i < pts.length) {
          let j = i
          while (j + 1 < pts.length && pts[j + 1].stroke === pts[i].stroke) j++
          ctx.moveTo(pts[i].x, pts[i].y)
          if (j === i) ctx.lineTo(pts[i].x + 0.1, pts[i].y)
          for (let k = i + 1; k < j; k++) {
            const mx = (pts[k].x + pts[k + 1].x) / 2
            const my = (pts[k].y + pts[k + 1].y) / 2
            ctx.quadraticCurveTo(pts[k].x, pts[k].y, mx, my)
          }
          if (j > i) ctx.lineTo(pts[j].x, pts[j].y)
          i = j + 1
        }
        ctx.stroke()
      }
      ctx.restore()
    }
    strokeLine(collectorRef.current.points, glove.ink, 0.95)
    const flash = inkFlashRef.current
    if (flash) {
      const age = (now - flash.born) / 450
      if (age >= 1) inkFlashRef.current = null
      else strokeLine(flash.points, flash.ok ? '#FAFAFA' : '#F87171', 1 - age)
    }
    // Feedback for a held ✊ / ✌️ (and the auto-finish pause) around the fingertip.
    const air = airRef.current
    if (air.pen && air.tip) {
      const ring = (progress: number, color: string, r: number, label?: string) => {
        ctx.save()
        ctx.lineCap = 'round'
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.arc(air.tip!.x, air.tip!.y, r, 0, Math.PI * 2)
        ctx.stroke()
        ctx.strokeStyle = color
        ctx.shadowColor = color
        ctx.shadowBlur = 10
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.arc(air.tip!.x, air.tip!.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress)
        ctx.stroke()
        if (label) {
          ctx.shadowBlur = 0
          ctx.font = '18px system-ui, sans-serif'
          ctx.textAlign = 'center'
          ctx.fillText(label, air.tip!.x, air.tip!.y - r - 8)
        }
        ctx.restore()
      }
      const { pending, autoFinish } = air.pen
      if (pending) ring(pending.progress, pending.pose === 'peace' ? '#F87171' : glove.ink, 24, pending.pose === 'peace' ? '✌️' : '✊')
      else if (autoFinish > 0.2 && collectorRef.current.hasInk) ring(autoFinish, 'rgba(250,250,250,0.7)', 18)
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
    try {
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    } catch {
      /* the pointer is already gone — capture isn't essential */
    }
    const p = localPoint(e)
    const now = performance.now()
    // AR-only room: say why the finger does nothing (the touch is dropped in the tick).
    if (arOnly && rtRef.current.state.phase !== 'over') pushHint(AR_ONLY_TOUCH_TOAST, 'aronly')
    touchRef.current = { ...p, down: true, seen: true, lastAt: now }
    touchQueueRef.current.push({ t: now, ...p, down: true, start: true })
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

  /** Ask the engine to attack `id` (the guest also tells the host, whose game is the real one). */
  const chooseTarget = (id: string) => {
    if (isGuest) sendAct({ a: 'target', id })
    setTarget(rtRef.current.state, ME, id)
  }
  /** Target chip tapped: pick it, and keep the gyro aim from undoing it for a moment. */
  const pickTargetChip = (id: string) => {
    manualTargetUntilRef.current = performance.now() + DUEL_CONFIG.targeting.manualHoldMs
    chooseTarget(id)
  }

  const dropWeapon = () => {
    armDraw(false)
    if (isGuest) sendAct({ a: 'drop' })
    dropHeld(rtRef.current.state, ME)
    controllerRef.current.reset()
  }

  const leave = () => {
    net?.link.send({ t: 'leave' })
    onExit()
  }
  const openMenu = useCallback(() => {
    // Online the other phone keeps playing, so the match can't be frozen.
    pausedRef.current = !net
    touchRef.current = { ...touchRef.current, down: false }
    touchQueueRef.current.length = 0
    setMenuOpen(true)
  }, [net])
  const closeMenu = useCallback(() => {
    pausedRef.current = false
    touchQueueRef.current.length = 0
    setMenuOpen(false)
  }, [])
  const menuAllowed = !!hud && !result && !(net && netStatus === 'closed')
  // Esc toggles the menu; switching apps / tabs mid-fight pauses an offline match.
  useEffect(() => {
    if (!menuAllowed) return
    const onKey = (e: KeyboardEvent) => {
      // Desktop: A / D or ← / → side-step (not while typing in a field, not with the menu open).
      const dir = dodgeKeyDir(e.key)
      if (dir !== null) {
        const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
        if (menuOpen || typing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
        e.preventDefault()
        doDodge(dir)
        return
      }
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (menuOpen) closeMenu()
      else openMenu()
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden' && !net && !menuOpen && rtRef.current.state.phase === 'fight') openMenu()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [menuAllowed, menuOpen, net, openMenu, closeMenu, doDodge])
  // The result card opens with "Chơi lại" focused, so Enter / Space replays.
  useEffect(() => {
    if (!result) return
    pausedRef.current = false
    setMenuOpen(false)
    const id = window.setTimeout(() => replayRef.current?.focus({ preventScroll: true }), 350)
    return () => window.clearTimeout(id)
  }, [result])
  const askRematch = () => {
    if (isGuest) {
      net?.link.send({ t: 'rematch' })
      setAskedRematch(true)
    } else onRematch()
  }

  const askGyroPermission = async () => {
    const DOE = DeviceOrientationEvent as unknown as DeviceOrientationEventiOS
    if (typeof DOE.requestPermission === 'function') await DOE.requestPermission().catch(() => 'denied')
  }
  const recenter = () => gyroRef.current.recentre()

  // ?net=local (same-browser test rooms) or ?ddqa=1 (any mode, smoke tests): a small hook so a test
  // can turn the view, fire and end a match without a gyro or a hand in front of a camera.
  // Never present in real rooms or without the query.
  const debugRef = useRef({ chooseTarget, applyAction, sendAct, handleEvents })
  debugRef.current = { chooseTarget, applyAction, sendAct, handleEvents }
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('net') !== 'local' && q.get('ddqa') !== '1') return
    const w = window as Window & { __ddParty?: Record<string, unknown> }
    w.__ddParty = {
      setYaw: (deg: number | null) => {
        debugYawRef.current = deg
      },
      calibrate: () => setCalibrating(false),
      info: () => {
        const st = rtRef.current.state
        const me = getFighter(st, ME)
        return {
          phase: st.phase,
          you: party ? party.start.you : null,
          boss: st.boss ? st.boss.phase : null,
          target: me ? enemyOf(st, me)?.id ?? null : null,
          yawDeg: Math.round((lookYawRef.current * 180) / Math.PI),
          fighters: st.fighters.map((f) => ({ id: f.id, name: f.name, hp: Math.round(f.hp), team: f.team, alive: f.hp > 0, held: f.held?.weaponId ?? null })),
          projectiles: st.projectiles.map((pr) => ({ owner: pr.ownerId, target: pr.targetId, weapon: pr.weaponId })),
          winnerTeam: st.winnerTeam,
          inkBoards: Object.fromEntries(Object.entries(inkBoardsRef.current).map(([k, b]) => [k, b.strokes.length])),
        }
      },
      /**
       * Draw (cast) a thrown card, then throw it at the current target once it is in the hand.
       * The host (it runs the engine) deals itself a Dép Tổ Ong when no thrown card is ready.
       */
      fire: () => {
        const st = rtRef.current.state
        const me = getFighter(st, ME)
        if (!me || st.phase !== 'fight' || me.hp <= 0) return null
        const throwable = (id: string) => getWeapon(id).use === 'throw' && !!getWeapon(id).projectile
        let i = me.cards.findIndex((c) => c.readyAt <= st.time && throwable(c.weaponId))
        if (i < 0 && !isGuest) {
          me.cards[0] = { weaponId: 'flip-flop', readyAt: 0 }
          me.drawReadyAt = 0
          i = 0
        }
        if (i < 0) return null
        const w = getWeapon(me.cards[i].weaponId)
        const d = debugRef.current
        if (isGuest) d.sendAct({ a: 'cast', slot: i, quality: 0.9 })
        else castSpell(st, ME, i, 0.9)
        const t0 = performance.now()
        const tryThrow = () => {
          const s2 = rtRef.current.state
          const m2 = getFighter(s2, ME)
          const tg = m2 ? enemyOf(s2, m2) : undefined
          const spec = w.projectile
          if (!m2 || !tg || !spec) return
          if (m2.held?.weaponId !== w.id) {
            if (performance.now() - t0 < 4000) window.setTimeout(tryThrow, 120)
            return
          }
          d.applyAction({ type: 'throw', velocity: aimVelocity(m2.hand, tg.body, spec.speed, spec.gravity * s2.rules.gravity), power: 1 }, performance.now())
        }
        window.setTimeout(tryThrow, 120)
        return w.id
      },
      /** Host only: knock a fighter out now (ends the match when one side is left). */
      ko: (id: string) => {
        const st = rtRef.current.state
        if (isGuest) return false
        debugRef.current.handleEvents(forfeit(st, id), performance.now())
        return true
      },
      /** Host only: deal `weaponId` into a fighter's first card and draw it (e.g. make a bot raise a shield). */
      cast: (id: string, weaponId: string) => {
        const st = rtRef.current.state
        const f = getFighter(st, id)
        if (isGuest || !f || f.hp <= 0 || st.phase !== 'fight') return false
        f.cards[0] = { weaponId, readyAt: 0 }
        f.drawReadyAt = 0
        debugRef.current.handleEvents(castSpell(st, id, 0, 0.95), performance.now())
        return true
      },
      /** Host only: set a fighter's HP share (0–1), e.g. to push a boss into its next phase. */
      setHp: (id: string, share: number) => {
        const f = getFighter(rtRef.current.state, id)
        if (isGuest || !f || f.hp <= 0) return false
        f.hp = Math.max(1, Math.round(f.maxHp * share))
        return true
      },
      /** Push a fake stroke into the live-ink stream (as if drawing on screen). */
      scribble: () => {
        const c = collectorRef.current
        const t = performance.now()
        const cam = rtRef.current.cam
        c.penDown(cam.width * 0.3, cam.height * 0.4, t)
        for (let k = 1; k <= 24; k++) c.penMove(cam.width * (0.3 + 0.4 * (k / 24)), cam.height * (0.4 + 0.15 * Math.sin((k / 24) * Math.PI * 2)), t + k * 10)
        return c.points.length
      },
    }
    return () => {
      delete w.__ddParty
    }
  }, [party, isGuest])

  const meStats = getFighter(rtRef.current.state, ME)?.stats
  const partyRows = party && result ? partyResults(rtRef.current.state) : []
  const isPractice = settings.mode === 'practice'
  const usingCamera = settings.useHand && !!stream && handStatus !== 'error'
  /** ⏸ menu: reopen the camera with the other lens; the hand AI keeps running. */
  const switchLens = async (want: CameraLens) => {
    if (!onSwitchLens || lensBusy || want === lensNow) return
    setLensBusy(true)
    setLensNote(null)
    const res = await onSwitchLens(want).catch(() => null)
    setLensBusy(false)
    if (!res) {
      setLensNote('Không mở lại được camera — thử lại hoặc thoát trận.')
      pushToast('📷 Không mở lại được camera — thử lại hoặc thoát trận', 'bad', 'lens')
      return
    }
    setLensNow(res.lens)
    setLensNote(res.note)
    if (res.note) pushToast(res.note, 'info', 'lens')
    else pushToast(res.lens === 'ultra' ? '📷 Đã chuyển sang góc rộng 0.5x' : '📷 Đã chuyển về ống thường 1x', 'good', 'lens')
  }
  const arOnlyNotice = arOnlyBattleNotice({ arOnly, cameraUsable: usingCamera })
  const heldW = hud?.me.held ? getWeapon(hud.me.held.weaponId) : null
  const heldId = hud?.me.held?.weaponId
  const fusibleCard = heldId ? hud?.me.cards.find((c) => c.ready && fusionOf(heldId, c.weaponId)) : undefined
  const oppIntent = hud?.opp.intent ? getWeapon(hud.opp.intent.weaponId) : null
  const oppHeld = hud?.opp.held ? getWeapon(hud.opp.held.weaponId) : null
  const danger = hud && hud.phase === 'fight' ? lowHpDanger(hud.me.hp, hud.me.maxHp) : 0
  const drawCdLeft = hud?.me.drawCooldown && hud.phase === 'fight' ? hud.me.drawCooldown.left : null
  const matchMs = result ? Math.max(0, rtRef.current.state.time - matchLogRef.current.startedAt) : 0
  // "📤 Khoe kết quả": the result card's data, read when the button is tapped.
  const shareData = () => {
    if (!result || !hud) return null
    const st = rtRef.current.state
    const meF = getFighter(st, ME)
    const oppF = getFighter(st, OPP)
    const log = matchLogRef.current
    return buildShareCard({
      outcome: result,
      oppName: hud.opp.name,
      oppAvatar: hud.opp.avatar,
      arenaId,
      gloveId: settings.glove,
      durationMs: matchMs,
      hpLeft: meF?.hp ?? hud.me.hp,
      maxHp: meF?.maxHp ?? hud.me.maxHp,
      oppHpLeft: oppF?.hp ?? hud.opp.hp,
      oppMaxHp: oppF?.maxHp ?? hud.opp.maxHp,
      damageDealt: meF?.stats.damageDealt ?? 0,
      bestCombo: log.bestCombo,
      perfects: log.perfects,
      weapons: log.weapons,
      rank: rankResult,
      date: new Date(),
      origin: window.location.origin,
    })
  }
  // Onboarding overlays.
  const holdingId = hud?.me.held?.weaponId ?? null
  const tutNeed = tutorial ? TUTORIAL_STEP_BY_ID[tutStep].weaponId : null
  const firstReady = hud?.me.cards.find((c) => c.ready)
  const showHandHint = (handTrack === 'searching' || handTrack === 'lost') && !!hud && hud.phase !== 'over' && !result && !menuOpen
  // Track the top HUD's height (the party strip and chips can wrap): the hand hint and the smoke hint sit under it.
  const hudUp = !!hud
  useEffect(() => {
    const el = topHudRef.current
    if (!hudUp || !el) return
    const measure = () => setTopHudH(Math.round(el.offsetHeight))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [hudUp, showHandHint])
  const ghost =
    hud && (quick.hints || tutorial) && !showHandHint && !result && !menuOpen && !net && !drill && !camFailRef.current
      ? drawHintGlyph({
          tutorialStep: tutorial ? tutStep : null,
          tutorialGlyph: tutNeed && holdingId !== tutNeed ? getWeapon(tutNeed).glyph : null,
          phase: hud.phase,
          holding: !!holdingId && (!tutorial || holdingId === tutNeed),
          drawing: inkActive || !!hud.match,
          fightMs: hud.phase === 'fight' ? rtRef.current.state.time - matchLogRef.current.startedAt : 0,
          castBefore,
          castThisMatch,
          firstReadyGlyph: firstReady ? getWeapon(firstReady.weaponId).glyph : null,
        })
      : null
  const ghostWeapon = ghost ? (tutNeed ? getWeapon(tutNeed) : firstReady ? getWeapon(firstReady.weaponId) : null) : null
  const flickHint = tutorial && !showHandHint && !result && !menuOpen && tutStep === 'throw' && holdingId === 'fireball' && !usingCamera && !inkActive && hud?.phase === 'fight'
  // 💬 What the smoke hint says on its own: the ghost's caption, the hand-tracking state, the match-start how-to,
  // and the one-line how-to under the cards (each when it changes, a couple of times a match).
  const ghostLabel = ghost
    ? `${usingCamera ? '☝️' : '✍️'} Vẽ ${ghostWeapon ? `${ghostWeapon.emoji} ${ghostWeapon.name}` : ''} theo nét mờ · từ chấm trắng`
    : flickHint
      ? 'Chạm quả cầu · kéo vút lên · thả tay'
      : null
  const stickyHint = quick.hints && showHandHint && (handTrack === 'searching' || handTrack === 'lost') ? handTrackText(handTrack) : null
  const startHint =
    hud?.phase === 'countdown'
      ? usingCamera
        ? '☝️ Giơ 1 ngón để vẽ · ✊ nắm tay = xong · ✌️ hai ngón = xoá nét. Món đồ hiện trong tay — dùng như đồ thật!'
        : arOnly
          ? '📷 Phòng chỉ cam AR — không vẽ bằng màn hình được'
          : '✍️ Vẽ hình trên lá bài để triệu hồi · rồi chạm-kéo để dùng món đồ'
      : null
  const watchTip = hud?.phase === 'fight' && usingCamera && gyroActive && !tutorial
  const laneHint =
    hud?.phase === 'fight' && !tutorial
      ? hud.me.held
        ? fusibleCard
          ? `⚗️ Vẽ ${getWeapon(fusibleCard.weaponId).name} để hợp thể${usingCamera ? '' : ' (bấm “Hợp” trước)'}`
          : usingCamera
            ? '☝️ vẽ món mới · ✌️ bỏ món đang cầm'
            : 'Bấm “Bỏ” để vẽ món khác'
        : usingCamera
          ? '☝️ vẽ · ✋ nhấc bút · ✊ xong · ✌️ xoá nét'
          : arOnly
            ? '📷 Chỉ vẽ bằng tay trước camera'
            : '✍️ Vẽ lên màn hình'
      : null
  useEffect(() => {
    hintSticky(hintQRef.current, stickyHint)
    syncWisp()
  }, [stickyHint, syncWisp])
  useEffect(() => {
    if (ghostLabel) pushHint(ghostLabel, `ghost:${ghostLabel}`)
  }, [ghostLabel, pushHint])
  useEffect(() => {
    if (startHint) pushHint(startHint, 'start', 1)
  }, [startHint, pushHint])
  useEffect(() => {
    if (laneHint) pushHint(laneHint, `lane:${laneHint}`, 2)
  }, [laneHint, pushHint])
  useEffect(() => {
    if (watchTip) pushHint('👁️ Lệch hướng? Chỉ ✌️ vào mình, rồi quay về phía đối thủ và đưa tay ra xa — camera nhìn thẳng lại', 'watch-tip', 1)
  }, [watchTip, pushHint])
  const showLoader = !loaderGone
  const camFailInfo = camFail && camFail !== 'declined' && !net && sceneLive ? cameraFailureInfo(camFail) : null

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

      {usePc ? (
        <RendererBoundary onError={onPcError}>
          <PcDuelScene rt={rtRef} onTick={tickRef} quality={quality} glove={glove} arena={arenaId} />
        </RendererBoundary>
      ) : (
        <DuelScene rt={rtRef} onTick={tickRef} quality={quality} glove={glove} arena={arenaId} />
      )}
      <canvas ref={inkRef} className="pointer-events-none absolute inset-0" />

      {/* Lạnh cóng: frost creeping in from the edges */}
      {hud?.me.chill && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(165,243,252,0.35) 85%, rgba(224,242,254,0.6) 100%)' }}
        />
      )}

      {/* Low HP: red vignette (pulses with the heartbeat; static with reduced motion) */}
      {danger > 0 && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background: `radial-gradient(ellipse at center, transparent 50%, rgba(220,38,38,${(0.22 + danger * 0.3).toFixed(2)}) 100%)`,
            animation: rtRef.current.reducedMotion ? undefined : `dd-danger ${heartbeatIntervalMs(danger)}ms ease-in-out infinite`,
          }}
        />
      )}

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
            className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-display font-black tabular-nums leading-none ${
              rtRef.current.reducedMotion ? 'animate-[dd-fade_1.1s_ease-out_forwards]' : f.crit ? 'animate-[dd-crit_1.1s_ease-out_forwards]' : 'animate-[dd-float_1.1s_ease-out_forwards]'
            }`}
            style={{
              left: f.x,
              top: f.y,
              color: f.color,
              fontSize: f.size,
              // Dark outline on every label so yellow / white numbers read over any arena.
              textShadow: floaterShadow(f.color, f.crit),
              WebkitTextStroke: f.crit ? '1px rgba(0,0,0,0.6)' : undefined,
            }}
          >
            {f.text}
          </span>
        ))}
      </div>

      {party && <PartyTags rt={rtRef} ids={partyOthers} teams={party.start.mode === 'teams'} boards={inkBoardsRef} inkOn={quick.inkLive && !usePc} updater={tagsUpdaterRef} />}
      {hud && (
        <>
          {/* ── Top HUD ── */}
          <div
            ref={topHudRef}
            className="pointer-events-none absolute inset-x-0 top-0 z-20 pb-3"
            style={{ paddingTop: 'max(12px, env(safe-area-inset-top))', paddingLeft: 'max(12px, env(safe-area-inset-left))', paddingRight: 'max(12px, env(safe-area-inset-right))' }}
          >
            {/* Same width as the bottom HUD so both edges line up (wide landscape included). */}
            <div className="mx-auto max-w-md [@media(max-height:500px)]:max-w-2xl">
            <div className="flex items-center gap-2">
              <button
                onClick={openMenu}
                onPointerDown={(e) => e.stopPropagation()}
                disabled={!menuAllowed}
                className={`pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/60 backdrop-blur-md transition hover:border-accent-soft active:scale-95 disabled:opacity-40 ${FOCUS_RING}`}
                aria-label={net ? 'Menu trận đấu' : 'Tạm dừng'}
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
              >
                <svg viewBox="0 0 16 16" className="h-4 w-4 fill-current" aria-hidden>
                  {net ? (
                    <path d="M2 3.5h12v1.6H2zm0 3.7h12v1.6H2zm0 3.7h12v1.6H2z" />
                  ) : (
                    <path d="M3.5 2.5h3v11h-3zm6 0h3v11h-3z" />
                  )}
                </svg>
              </button>
              <FighterBar f={hud.opp} hitKey={oppHitKey} still={rtRef.current.reducedMotion} phases={boss ? { at: rtRef.current.state.boss?.phase ?? 0, marks: boss.spec.phases.slice(1).map((p) => p.below), title: boss.spec.phases[rtRef.current.state.boss?.phase ?? 0]?.title ?? '' } : undefined} />
            </div>
            {net && netStatus && (
              <div className="mt-1.5 flex items-center justify-center">
                <span
                  className={`${HUD_CHIP} bg-black/60 font-mono tabular-nums ${
                    netStatus === 'open' ? 'border-emerald-400/40 text-emerald-300' : netStatus === 'relay' ? 'border-amber-300/40 text-amber-200' : 'border-red-400/50 text-red-300'
                  }`}
                >
                  {netStatus === 'open' ? '🟢 P2P' : netStatus === 'relay' ? '🟡 Relay' : netStatus === 'lost' ? '🔴 Mất kết nối…' : '⚪ Đã ngắt'}
                  {net.link.rttMs !== null && (netStatus === 'open' || netStatus === 'relay') && ` · ${net.link.rttMs}ms`}
                </span>
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setEmoteOpen((v) => !v)}
                  className={`pointer-events-auto ml-1.5 flex h-8 min-w-11 items-center justify-center rounded-full border border-white/15 bg-black/60 px-2 text-sm backdrop-blur-md ${TAP_PAD} ${FOCUS_RING}`}
                  aria-label="Biểu cảm"
                  aria-expanded={emoteOpen}
                >
                  💬
                </button>
              </div>
            )}
            {net && emoteOpen && (
              <div className="pointer-events-auto mt-1.5 flex justify-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
                {EMOTES.map((em) => (
                  <button
                    key={em.id}
                    onClick={() => sendEmote(em.id)}
                    className={`h-11 w-11 rounded-xl border border-white/15 bg-black/60 text-lg backdrop-blur-md active:scale-90 ${FOCUS_RING}`}
                    aria-label={em.text}
                  >
                    {em.emoji}
                  </button>
                ))}
              </div>
            )}
            {/* Status chips: what the rival is up to, timers, hazards, sensors. The combo always sits top-right. */}
            <div className="mt-2 flex items-start gap-2">
            <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {hud.me.combo >= 2 && <ComboBadge combo={hud.me.combo} left={hud.me.comboLeft} still={rtRef.current.reducedMotion} />}
              {oppIntent && (
                <span className={`${HUD_CHIP} ${HUD_CHIP_ACCENT}`}>
                  <span className="truncate">✍️ Đang vẽ: {oppIntent.emoji} {oppIntent.name}</span>
                  <span className="h-1 w-10 shrink-0 overflow-hidden rounded-full bg-white/20">
                    <span className="block h-full bg-accent-soft" style={{ width: `${Math.min(100, hud.opp.intent ? hud.opp.intent.progress * 100 : 0)}%` }} />
                  </span>
                </span>
              )}
              {!oppIntent && oppHeld && (
                <span className={`${HUD_CHIP} ${HUD_CHIP_NEUTRAL}`}>
                  <span className="truncate">{oppHeld.category === 'defense' ? '🛡️ Đang cầm' : '⚠️ Sắp dùng'}: {oppHeld.emoji} {oppHeld.name}</span>
                </span>
              )}
              {hud.timeLeft !== null && (
                <span className={`${HUD_CHIP} ${HUD_CHIP_ACCENT}`}>
                  ⏱️ <span className="inline-block min-w-[3ch] text-right font-mono tabular-nums">{Math.ceil(hud.timeLeft / 1000)}s</span>
                  {drill && (
                    <span className="font-mono tabular-nums text-white/75">
                      {aimDrill
                        ? `🎯${Math.round(drillRef.current.damage)} · 🛡️${drillRef.current.stopped}`
                        : `🛡️${drillRef.current.blocks + drillRef.current.reflects} · 💥${drillRef.current.hits}`}
                    </span>
                  )}
                </span>
              )}
              {hud.hazard && (
                <span className={`${HUD_CHIP} ${HUD_CHIP_NEUTRAL}`}>
                  <span className="truncate">{HAZARDS[hud.hazard].emoji} {HAZARDS[hud.hazard].name}</span>
                  <span className="font-mono tabular-nums text-white/70">{Math.ceil(hud.hazardLeft / 1000)}s</span>
                </span>
              )}
              {settings.useHand && stream && (
                <span className={`${HUD_CHIP} ${HUD_CHIP_NEUTRAL} min-w-0 truncate`}>
                  {handStatus === 'loading' && '✋ Đang tải AI nhận diện tay…'}
                  {handStatus === 'ready' &&
                    (hud.handPose ? `✋ ${POSE_LABEL[hud.handPose]}` : handSeen ? '✋ Mất dấu tay — đưa lại vào camera' : '✋ Đưa tay ra trước camera sau')}
                  {lensNow === 'ultra' && <span className="font-mono text-white/70">· 0.5x</span>}
                  {handStatus === 'error' && (arOnly ? '✋ Không tải được AI tay' : '✋ Không tải được AI tay — chơi bằng cảm ứng')}
                </span>
              )}
              {arOnly && (
                <span className={`${HUD_CHIP} ${HUD_CHIP_ACCENT}`} data-ar-only-badge>
                  {AR_ONLY_BADGE}
                </span>
              )}
              {settings.useGyro && gyroActive && (
                <button onClick={recenter} onPointerDown={(e) => e.stopPropagation()} className={`pointer-events-auto ${HUD_CHIP} ${HUD_CHIP_NEUTRAL} ${TAP_PAD} ${FOCUS_RING}`}>
                  {party ? '🧭 Hiệu chỉnh' : '🧭 Nhìn thẳng lại'}
                </button>
              )}
              {settings.useGyro && !gyroActive && (
                <button onClick={askGyroPermission} onPointerDown={(e) => e.stopPropagation()} className={`pointer-events-auto ${HUD_CHIP} ${HUD_CHIP_NEUTRAL} ${TAP_PAD} ${FOCUS_RING}`}>
                  🧭 Bật con quay
                </button>
              )}
            </div>
              {quick.showFps && <FpsPanel renderer={usePc ? 'Mới' : 'Cũ'} hand={settings.useHand && stream ? trackerRef : null} />}
              {settings.useHand && stream && <HandMonitor sample={handMonRef} />}
            </div>

            {/* Several opponents: who you're attacking (tap to switch; with the gyro on, turning the phone switches too). */}
            {party && !result && <PartyStrip entries={strip} teams={party.start.mode === 'teams'} onPick={pickTargetChip} />}
            {!party && targets.length > 1 && !result && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-target-chips>
                <span className="text-[11px] font-semibold text-white/80 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">{targetHint(settings.useGyro && gyroActive)}</span>
                {targets.map((tg) => (
                  <button
                    key={tg.id}
                    type="button"
                    aria-pressed={tg.selected}
                    aria-label={`Chọn mục tiêu ${tg.name}`}
                    onClick={() => pickTargetChip(tg.id)}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`pointer-events-auto ${HUD_CHIP} ${tg.selected ? HUD_CHIP_ACCENT : HUD_CHIP_NEUTRAL} ${TAP_PAD} ${FOCUS_RING}`}
                  >
                    {tg.selected && <span aria-hidden>🎯</span>}
                    <span aria-hidden>{tg.avatar}</span>
                    <span className="max-w-[6.5rem] truncate">{tg.name}</span>
                    <span aria-hidden className="h-1 w-8 shrink-0 overflow-hidden rounded-full bg-white/20">
                      <span className="block h-full bg-accent-soft" style={{ width: `${Math.round(tg.hpShare * 100)}%` }} />
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* ── Below the bars: one column, so the tutorial card, banners and quips stack instead of overlapping
                 whatever the chip row above happens to hold (it can wrap to two lines on narrow phones). ── */}
            <div className="relative mt-2 flex flex-col items-center gap-2">
              {party && calibrating && !result && myPlace === null && (
                <CalibrateCard
                  gyro={settings.useGyro && gyroActive}
                  n={party.start.players.length}
                  onDone={() => {
                    recenter()
                    lookYawRef.current = 0
                    setCalibrating(false)
                  }}
                />
              )}
              {party && myPlace !== null && !result && <SpectateBar place={myPlace} onLeave={leave} />}
              {tutorial && !result && (() => {
                const st = TUTORIAL_STEP_BY_ID[tutStep]
                const n = stepIndex(tutStep)
                const done = tutStep === 'done'
                const nudge = tutorialNudge(tutStep, holdingId, usingCamera)
                return (
                  <div
                    key={tutStep}
                    // Short landscape: a compact card on the right, clear of the ghost trace, the opponent and the toast lane (left).
                    className={`pointer-events-auto w-full max-w-sm animate-pop-in p-3 ${HUD_CARD} [@media(max-height:500px)]:absolute [@media(max-height:500px)]:right-0 [@media(max-height:500px)]:top-0 [@media(max-height:500px)]:z-10 [@media(max-height:500px)]:max-w-[17rem] [@media(max-height:500px)]:p-2.5`}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-2xl [@media(max-height:500px)]:text-xl" aria-hidden>{st.emoji}</span>
                      <span className="min-w-0 flex-1 truncate font-display text-sm font-bold">{st.title}</span>
                      {!done && (
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-accent-soft">
                          Bước {n + 1}/{TUTORIAL_COUNT}
                        </span>
                      )}
                      {!done && (
                        // Landscape: skip moves up here (the chip row is dropped to keep the card short).
                        <button onClick={onExit} className={`-my-2 -mr-1 hidden min-h-11 shrink-0 rounded-lg px-1.5 text-[11px] text-white/75 underline underline-offset-2 [@media(max-height:500px)]:block ${FOCUS_RING}`} aria-label="Bỏ qua hướng dẫn">
                          Bỏ qua
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-white/80 [@media(max-height:500px)]:text-[11px] [@media(max-height:500px)]:leading-snug">{usingCamera ? st.hand : st.touch}</p>
                    {nudge && (
                      <p className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-accent/20 px-2 py-1 text-[11px] font-semibold text-accent-soft">
                        <span aria-hidden>👉</span>
                        {nudge}
                      </p>
                    )}
                    {!done && (
                      <div className="mt-2 flex items-center gap-2 [@media(max-height:500px)]:hidden">
                        <div className="flex min-w-0 flex-1">
                          <TutorialChips chips={tutorialChips(tutStep)} />
                        </div>
                        <button onClick={onExit} className={`-my-2 ml-auto min-h-11 shrink-0 rounded-lg px-1.5 text-[11px] text-white/75 underline underline-offset-2 ${FOCUS_RING}`} aria-label="Bỏ qua hướng dẫn">
                          Bỏ qua
                        </button>
                      </div>
                    )}
                    {done && (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button onClick={onExit} className={`min-h-11 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold ${FOCUS_RING}`}>
                          Về sảnh
                        </button>
                        <button onClick={onRematch} className={`min-h-11 rounded-xl bg-accent text-xs font-bold shadow-[0_0_20px_rgba(124,58,237,0.6)] ${FOCUS_RING}`}>
                          Tập lại từ đầu 🔁
                        </button>
                      </div>
                    )}
                  </div>
                )
              })()}
              {arOnlyNotice && !result && (
                <div role="alert" className={`pointer-events-auto w-full max-w-sm px-3 py-2 text-xs leading-snug ${HUD_CARD}`} onPointerDown={(e) => e.stopPropagation()}>
                  {arOnlyNotice}
                </div>
              )}
              {banner && (
                <div
                  key={banner.key}
                  className={`flex max-w-full animate-gesture-burst items-center gap-2 px-4 py-2 ${HUD_CARD} bg-black/70 shadow-[0_0_40px_rgba(124,58,237,0.45)]`}
                  onAnimationEnd={() => window.setTimeout(() => setBanner((b) => (b?.key === banner.key ? null : b)), 1600)}
                >
                  <span className="text-2xl" aria-hidden>{banner.emoji}</span>
                  <span className="font-display text-sm font-bold">{banner.text}</span>
                </div>
              )}
              {quip && !result && (
                <div key={quip.key} className="relative max-w-[85%] animate-pop-in rounded-2xl bg-[#FAFAFA] px-3 py-1.5 text-center text-xs font-semibold text-[#08080E] shadow-lg">
                  {/* Last in the column, so the speech tail points down at the rival in the arena with nothing in between. */}
                  <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-[#FAFAFA]" />
                  <span className="relative">
                    {hud?.opp.avatar} {quip.text}
                  </span>
                </div>
              )}
            </div>
            </div>
          </div>

          {/* ── Nghiêng & né: side-step buttons under the hand that doesn't draw (not in the drawing tutorial) ── */}
          {!tutorial && !result && hud.phase !== 'over' && (
            <DodgeButtons
              side={dodgeButtonSide(quick.leftHanded)}
              cooldownLeft={hud.me.dodge.left}
              canLeft={hud.me.dodge.canLeft}
              canRight={hud.me.dodge.canRight}
              disabled={hud.phase !== 'fight' || hud.me.stun || hud.me.hp <= 0 || menuOpen}
              onDodge={doDodge}
            />
          )}

          {/* ── How to draw: ghost trace over the drawing area ── */}
          {(ghost || flickHint) && (
            <div className="pointer-events-none absolute inset-x-0 top-[44%] z-[15] flex -translate-y-1/2 justify-center [@media(max-height:500px)]:top-[40%]">
              {ghost ? (
                <GhostGlyph
                  key={ghost}
                  shape={ghost}
                  label={`${usingCamera ? '☝️' : '✍️'} Vẽ ${ghostWeapon ? `${ghostWeapon.emoji} ${ghostWeapon.name}` : ''} theo nét mờ · từ chấm trắng`}
                  // Short landscape tutorial: the step card already says this, and the caption would run under it.
                  className={`opacity-90 ${tutorial ? '[@media(max-height:500px)]:[&>span]:hidden' : ''}`}
                  hideLabel={quick.hints}
                />
              ) : (
                <GhostGlyph shape="flick" label="Chạm quả cầu · kéo vút lên · thả tay" className="opacity-90 [@media(max-height:500px)]:[&>span]:hidden" hideLabel={quick.hints} />
              )}
            </div>
          )}

          {showHandHint && (handTrack === 'searching' || handTrack === 'lost') && (
            <HandTrackHint
              state={handTrack}
              // Never over the top HUD: in a party its player strip and target chips run lower, so the
              // hint drops under them and loses the big frame (it would otherwise sit on the countdown).
              top={tutorial ? 'calc(max(12px, env(safe-area-inset-top)) + 290px)' : `max(calc(max(12px, env(safe-area-inset-top)) + 118px), ${topHudH}px)`}
              compact={!!party && !tutorial}
              showText={!quick.hints}
            />
          )}

          {/* 💬 The smoke hint, a little below the top-right corner, under the top HUD. */}
          {/* Đồ hoạ Mới draws it in the scene, behind your hand (rt.hintWisp); the old renderer keeps this one. */}
          {!usePc && <HintWisp hint={quick.hints ? wisp : null} top={`max(calc(max(12px, env(safe-area-inset-top)) + 96px), ${topHudH + 4}px)`} />}
          {watchFx > 0 && <WatchFlash key={watchFx} />}

          {tutFlash && !result && <TutorialFlash key={tutFlash.key} feedback={tutFlash} />}

          {/* ── Countdown ── */}
          {hud.phase === 'countdown' && (
            <div
              className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/35 px-6 [@media(max-height:500px)]:justify-start [@media(max-height:500px)]:pt-[max(88px,calc(env(safe-area-inset-top)+76px))]"
              role="status"
              aria-live="assertive"
            >
              <div className="rounded-full bg-black/60 px-3 py-1 font-display text-xs font-bold uppercase tracking-[0.3em] text-white/90 backdrop-blur-md">Chuẩn bị</div>
              <div key={hud.countdown} className="motion-safe:animate-pop-in mt-1 font-mono text-8xl font-bold leading-none tabular-nums text-accent-soft drop-shadow-[0_0_30px_rgba(124,58,237,0.9)] [@media(max-height:500px)]:text-6xl">
                {hud.countdown}
              </div>
            </div>
          )}

          {/* ── Mouth zone for food ── */}
          {heldW?.use === 'eat' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex h-[20%] items-start justify-center border-t-2 border-dashed border-green-400/60 bg-gradient-to-t from-green-500/25 to-transparent pt-2">
              <span className="rounded-full border border-green-400/50 bg-black/60 px-3 py-1 text-xs font-semibold backdrop-blur-md">
                👄 Nắm / giữ ngón đưa xuống đây {hud.eatProgress > 0 && <span className="inline-block min-w-[4ch] text-right font-mono tabular-nums">{Math.round(hud.eatProgress * 100)}%</span>}
              </span>
            </div>
          )}

          {/* ── Bottom HUD: held weapon, HP, cards ── */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 pt-3 [@media(max-height:500px)]:pt-1"
            style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))', paddingLeft: 'max(12px, env(safe-area-inset-left))', paddingRight: 'max(12px, env(safe-area-inset-right))' }}
          >
            {/* Short landscape phones ([@media(max-height:500px)]): the HUD squeezes so the arena stays visible. */}
            <div className="relative mx-auto max-w-md [@media(max-height:500px)]:max-w-2xl">
              {/* ── Toasts: a lane just above the hand, clear of the opponent and the aim ── */}
              {/* Short landscape: the lane moves over the left column (held weapon) and keeps the newest two,
                  so a burst of messages never covers the opponent in the middle of the screen. */}
              <div
                // Short landscape, right-handed: keep the lane clear of the side-step buttons on the left edge.
                className={`absolute inset-x-0 bottom-full mb-2 flex flex-col items-center gap-1.5 px-2 [@media(max-height:500px)]:right-[52%] [@media(max-height:500px)]:items-start [@media(max-height:500px)]:px-0 [@media(max-height:500px)]:[&>*:nth-last-child(n+3)]:hidden ${
                  !quick.leftHanded && !tutorial ? '[@media(max-height:500px)]:pl-14' : ''
                }`}
                role="status"
                aria-live="polite"
              >
                {toasts.map((t) => (
                  <div
                    key={t.id}
                    className={`animate-msg-in ${HUD_TOAST} [@media(max-height:500px)]:text-left ${
                      t.tone === 'good' ? 'border-accent-soft/60 bg-accent/60' : t.tone === 'bad' ? 'border-white/25 bg-black/80 text-white' : 'border-white/15 bg-black/70'
                    }`}
                  >
                    {t.text}
                  </div>
                ))}
                {myEmote && !result && (
                  <div key={`emote-${myEmote.key}`} className={`animate-pop-in ${HUD_TOAST} border-accent-soft/50 bg-accent/80 text-white`}>
                    Bạn: {myEmote.text}
                  </div>
                )}
              </div>
              <div className="[@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:items-end [@media(max-height:500px)]:gap-2">
              {heldW && hud.me.held && (
                <div className={`mb-2 flex items-center gap-2 border-accent-soft/50 px-3 py-2 ${HUD_PANEL} [@media(max-height:500px)]:mb-0 [@media(max-height:500px)]:py-1`}>
                  <span className="text-2xl" aria-hidden>{heldW.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-display text-xs font-bold">{heldW.name}</span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/85">
                        {heldW.use === 'gun' && `${hud.me.held.ammo} phát`}
                        {heldW.use === 'beam' && `${(hud.me.held.ammo / 1000).toFixed(1)}s`}
                        {heldW.use === 'shield' && `${hud.me.held.charges} lần đỡ${hud.me.held.left !== null ? ` · ${(hud.me.held.left / 1000).toFixed(1)}s` : ''}`}
                        {heldW.use === 'bow' && hud.bowCharge > 0 && `kéo ${Math.round(hud.bowCharge * 100)}%`}
                        {heldW.use === 'blast' && `${hud.me.held.ammo} phát${hud.blastCharge > 0 ? ` · nạp ${Math.round(hud.blastCharge * 100)}%` : ''}`}
                        {heldW.use === 'snap' && '1 lần'}
                      </span>
                    </div>
                    {heldW.sign && (
                      <div className="text-[11px] font-semibold leading-tight text-accent-soft">
                        <span aria-hidden>{SIGN_HINT[heldW.sign].emoji}</span> {usingCamera ? SIGN_HINT[heldW.sign].text : SIGN_HINT[heldW.sign].touch}
                      </div>
                    )}
                    <div className="text-[11px] leading-tight text-white/75 [@media(max-height:500px)]:hidden">{heldW.howTo}</div>
                    {(() => {
                      // Shields: time left before they fade. Gun / laser: shots or beam time left. Others stay until used: no bar.
                      const frac = heldMeterFraction(heldW, hud.me.held)
                      return frac === null ? null : (
                        <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                          <div className="h-full rounded-full bg-accent-soft" style={{ width: `${frac * 100}%` }} />
                        </div>
                      )
                    })()}
                  </div>
                  {!usingCamera && fusibleCard && !hud.me.drawCooldown && (
                    <button
                      onClick={() => armDraw(!drawArmed)}
                      onPointerDown={(e) => e.stopPropagation()}
                      className={`pointer-events-auto flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border px-2.5 text-xs font-semibold ${FOCUS_RING} ${
                        drawArmed ? 'border-accent-soft bg-accent text-white' : 'motion-safe:animate-pulse border-accent-soft/60 bg-accent/30'
                      }`}
                      aria-pressed={drawArmed}
                      aria-label={drawArmed ? 'Đang chờ vẽ để hợp thể — bấm để huỷ' : `Hợp thể với ${getWeapon(fusibleCard.weaponId).name}`}
                    >
                      {drawArmed ? '✍️ Vẽ đi!' : '⚗️ Hợp'}
                    </button>
                  )}
                  <button
                    onClick={dropWeapon}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`pointer-events-auto flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 px-2.5 text-xs font-semibold active:scale-95 ${FOCUS_RING}`}
                    aria-label={`Bỏ ${heldW.name} để vẽ món khác`}
                  >
                    Bỏ ✋
                  </button>
                </div>
              )}
              </div>
              {hud.match && (
                <div className="mt-1.5 flex justify-center">
                  <MatchChip
                    weaponId={hud.me.cards[hud.match.slot].weaponId}
                    quality={hud.match.quality}
                    hint={usingCamera ? '✊ để chốt' : null}
                  />
                </div>
              )}
              <div
                key={cardsShake}
                ref={cardRowRef}
                role="list"
                aria-label="Bài trên tay"
                className={`relative mt-2 grid grid-cols-4 gap-1.5 [@media(max-height:500px)]:mt-1 ${cardsShake && !rtRef.current.reducedMotion ? 'animate-[dd-shake_0.4s_ease-in-out]' : ''}`}
              >
                {hud.me.cards.map((card, i) => (
                  <Card
                    key={i}
                    weaponId={card.weaponId}
                    ready={card.ready}
                    block={cardBlock({ phase: hud.phase, ready: card.ready, stunned: hud.me.stun, cooldownLeft: drawCdLeft })}
                    cooldownLeft={drawCdLeft}
                    matched={hud.match?.slot === i ? hud.match.quality : null}
                    fuses={hud.me.held && card.ready ? fusionOf(hud.me.held.weaponId, card.weaponId) : null}
                    tablet={usePc}
                  />
                ))}
                {hud.phase === 'fight' && (hud.me.stun || (hud.me.drawCooldown && drawCdLeft !== null)) && (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden>
                    {!hud.me.stun && hud.me.drawCooldown && (
                      <div className="absolute inset-x-0 top-0 h-1 bg-white/10">
                        <div
                          className="h-full bg-accent-soft transition-[width] duration-100 ease-linear"
                          style={{ width: `${(1 - hud.me.drawCooldown.left / hud.me.drawCooldown.total) * 100}%` }}
                        />
                      </div>
                    )}
                    <div className="flex h-full items-center justify-center">
                      <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/80 px-3 py-1 text-xs font-bold shadow-lg backdrop-blur-md">
                        {hud.me.stun ? (
                          '💫 Choáng — chưa vẽ được'
                        ) : (
                          <>
                            ⏳ Hồi chiêu vẽ <span className="inline-block min-w-[4ch] text-right font-mono tabular-nums text-accent-soft">{formatCooldown(drawCdLeft ?? 0)}</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>
              {/* Your HP, lying on the floor at your feet in front of the four stones. */}
              {/* Đồ hoạ Mới: an invisible (still readable) placeholder — the scene draws the bar behind your hand. */}
              <FloorHpBar f={hud.me} ghost={usePc} />
            </div>
          </div>
        </>
      )}

      {/* ── Popup ad distraction ── */}
      {ad && (
        <div className="absolute inset-x-6 top-[30%] z-30 rounded-2xl border-4 border-yellow-300 bg-gradient-to-br from-red-600 to-orange-500 p-4 text-center shadow-2xl" onPointerDown={(e) => e.stopPropagation()}>
          <button
            onClick={() => { setAd(null); sfx.splat() }}
            className={`absolute flex h-6 w-6 items-center justify-center rounded-full bg-black/40 text-[11px] after:absolute after:-inset-2.5 after:content-[''] ${['left-1 top-1', 'right-1 top-1', 'bottom-1 left-1', 'bottom-1 right-1'][ad.corner]}`}
            aria-label="Đóng quảng cáo"
          >
            ✕
          </button>
          <div className="font-display text-xl font-black">{ad.title}</div>
          <div className="mt-1 text-sm">{ad.body}</div>
          <div className="mx-auto mt-3 w-fit animate-pulse rounded-full bg-yellow-300 px-4 py-1.5 text-sm font-black text-red-700">NHẬN NGAY 👉</div>
        </div>
      )}

      {/* ── Thả Đèn Trời distraction ── */}
      {skyLanterns && (
        <div className="pointer-events-none absolute inset-x-0 top-[12%] bottom-[24%] z-30 overflow-hidden">
          <style>{`
            @keyframes dd-sky-rise { 0% { transform: translateY(105%) } 100% { transform: translateY(-115%) } }
            @keyframes dd-sky-sway { 0%, 100% { margin-left: -10px } 50% { margin-left: 10px } }
            @keyframes dd-sky-go { to { transform: translateY(-220%) scale(0.4); opacity: 0 } }
          `}</style>
          {skyLanterns.map((l) => (
            <div
              key={l.id}
              className="absolute bottom-0 h-full"
              style={{
                left: `${l.x}%`,
                animation: rtRef.current.reducedMotion ? undefined : `dd-sky-rise 5.5s linear ${l.delay}s infinite`,
                transform: rtRef.current.reducedMotion ? `translateY(-${20 + l.id * 9}%)` : 'translateY(105%)',
              }}
            >
              <button
                type="button"
                aria-label="Thả đèn trời"
                onPointerDown={(ev) => ev.stopPropagation()}
                onClick={() => {
                  if (l.gone) return
                  sfx.reflect()
                  vibrate(15)
                  setSkyLanterns((cur) => {
                    if (!cur) return cur
                    const next = cur.map((x) => (x.id === l.id ? { ...x, gone: true } : x))
                    if (next.every((x) => x.gone) && !cur.every((x) => x.gone)) {
                      pushToast('🏮 Thả hết đèn — ước gì được nấy!', 'good', 'sky')
                      matchLogRef.current.cleared++
                    }
                    return next
                  })
                }}
                className="pointer-events-auto block"
                style={{ animation: l.gone ? 'dd-sky-go 0.5s ease-in forwards' : rtRef.current.reducedMotion ? undefined : 'dd-sky-sway 1.6s ease-in-out infinite' }}
              >
                <span
                  className="block h-24 w-16 rounded-t-[45%] rounded-b-xl border-2 border-amber-200/70 shadow-[0_0_36px_rgba(251,146,60,0.75)]"
                  style={{ background: 'radial-gradient(circle at 50% 75%, #fef3c7 0%, #fb923c 45%, #c2410c 100%)' }}
                />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ── Kính Đóng Băng distraction ── */}
      {frost && (
        <canvas
          ref={frostCanvasRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 z-30 h-full w-full transition-opacity duration-700"
        />
      )}

      {/* ── Múa Lân distraction ── */}
      {lion && (
        <div className="pointer-events-none absolute inset-x-0 top-[22%] z-30 h-44 overflow-hidden">
          <style>{`
            @keyframes dd-lion-sweep { 0% { transform: translateX(-62%) } 100% { transform: translateX(62%) } }
            @keyframes dd-lion-bob { 0%, 100% { transform: translateY(0) rotate(-6deg) } 50% { transform: translateY(-14px) rotate(6deg) } }
            @keyframes dd-lion-leave { to { transform: translateY(-160%) scale(0.6); opacity: 0 } }
          `}</style>
          <div
            className="mx-auto flex h-full w-[78%] items-center justify-center"
            style={{
              animation: lion === 'leaving' ? 'dd-lion-leave 0.6s ease-in forwards' : rtRef.current.reducedMotion ? undefined : 'dd-lion-sweep 2.6s ease-in-out infinite alternate',
            }}
          >
            <button
              type="button"
              aria-label="Lì xì cho lân"
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={() => {
                if (lion !== 'dancing') return
                sfx.reflect()
                vibrate([20, 30, 20])
                pushToast('🧧 Lì xì cho lân — lân cúi chào rồi đi!', 'good', 'lion')
                matchLogRef.current.cleared++
                setLion('leaving')
                window.setTimeout(() => setLion(null), 650)
              }}
              className="pointer-events-auto relative flex items-center"
              style={{ animation: rtRef.current.reducedMotion || lion === 'leaving' ? undefined : 'dd-lion-bob 0.5s ease-in-out infinite' }}
            >
              {/* cloth body trailing behind the head */}
              <span
                className="absolute left-[58%] top-1/2 h-16 w-48 -translate-y-1/2 rounded-r-full border-y-4 border-yellow-300"
                style={{ background: 'repeating-linear-gradient(90deg, #dc2626 0 18px, #facc15 18px 26px, #16a34a 26px 34px, #dc2626 34px 52px)' }}
              />
              <span
                className="relative flex h-32 w-32 items-center justify-center rounded-full border-[6px] border-yellow-300 text-[84px] leading-none shadow-[0_0_30px_rgba(250,204,21,0.6)]"
                style={{ background: 'radial-gradient(circle at 50% 40%, #fde047 0%, #f97316 45%, #b91c1c 100%)' }}
              >
                🦁
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ── Mom is calling ── */}
      {momCall && (
        <div
          className="absolute inset-x-3 z-30 mx-auto max-w-md animate-panel-in rounded-3xl border border-white/15 bg-[#1c1c28]/95 p-4 shadow-2xl backdrop-blur-xl"
          style={{ top: 'max(12px, env(safe-area-inset-top))' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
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
                <button onClick={() => setMomCall(null)} className={`min-h-11 rounded-full bg-red-500 text-sm font-bold ${FOCUS_RING}`}>Từ chối</button>
                <button onClick={() => setMomCall('answered')} className={`min-h-11 rounded-full bg-green-500 text-sm font-bold ${FOCUS_RING}`}>Nghe</button>
              </div>
            </>
          ) : (
            <button onClick={() => setMomCall(null)} className={`min-h-11 w-full text-left text-sm ${FOCUS_RING}`}>
              👩 &quot;Con đang làm gì đó?&quot; — 🫵 &quot;Con đang đấu phép mẹ ơi!&quot; <span className="text-white/50">(chạm để cúp)</span>
            </button>
          )}
        </div>
      )}

      {/* ── Friend left mid-match ── */}
      {net && netStatus === 'closed' && !result && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm" onPointerDown={(e) => e.stopPropagation()}>
          <div className="w-full max-w-sm animate-pop-in rounded-3xl border border-border bg-[#0F0F1A]/95 p-6 text-center">
            <div className="text-5xl">🔌</div>
            <h2 className="mt-2 font-display text-xl font-bold">{party ? (isGuest ? 'Chủ phòng đã rời — trận kết thúc' : 'Mọi người đã rời phòng') : 'Đối thủ đã rời phòng'}</h2>
            <p className="mt-1 text-sm text-white/60">{party && isGuest ? 'Chủ phòng thoát hoặc mất mạng nên trận dừng cho cả phòng.' : 'Kết nối giữa hai máy đã ngắt.'}</p>
            <button onClick={onExit} className={`mt-4 min-h-12 w-full rounded-xl bg-accent text-sm font-bold ${FOCUS_RING}`}>Về sảnh</button>
          </div>
        </div>
      )}

      {/* ── Tạm dừng / match menu ── */}
      {menuOpen && menuAllowed && hud && (
        <div
          className="absolute inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
          style={{ padding: 'max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))' }}
          onPointerDown={(e) => {
            e.stopPropagation()
            if (e.target === e.currentTarget) closeMenu()
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dd-menu-title"
            // Short landscape: two columns (resume / leave on the left, quick settings on the right) so nothing needs scrolling.
            className="max-h-full w-full max-w-sm animate-panel-in overflow-y-auto overscroll-contain rounded-3xl border border-border bg-[#0F0F1A]/95 p-5 shadow-[0_0_50px_rgba(124,58,237,0.3)] [@media(max-height:500px)]:grid [@media(max-height:500px)]:max-w-2xl [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:grid-rows-[auto_auto_auto_auto_1fr] [@media(max-height:500px)]:content-start [@media(max-height:500px)]:gap-x-4 [@media(max-height:500px)]:p-4"
            style={{ touchAction: 'pan-y' }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="dd-menu-title" className="font-display text-xl font-bold">
                {net ? 'Menu trận' : 'Tạm dừng'}
              </h2>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-white/75">
                {net ? '🔴 Trận vẫn đang diễn ra' : 'Trận đã dừng lại'}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {[hud.me, hud.opp].map((f, i) => (
                <div key={i} className="min-w-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <div className="truncate text-[11px] text-white/70">
                    {f.avatar} {i === 0 ? 'Bạn' : f.name}
                  </div>
                  <div className="font-mono text-lg font-bold tabular-nums">
                    {Math.ceil(f.hp)}
                    <span className="text-xs font-normal text-white/60">/{f.maxHp}</span>
                  </div>
                </div>
              ))}
            </div>
            <button
              autoFocus
              onClick={closeMenu}
              className={`mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent text-base font-bold shadow-[0_0_24px_rgba(124,58,237,0.6)] active:scale-[0.98] ${FOCUS_RING}`}
            >
              ▶ {net ? 'Quay lại trận' : 'Tiếp tục'}
            </button>
            <div className="[@media(max-height:500px)]:col-start-2 [@media(max-height:500px)]:row-span-5 [@media(max-height:500px)]:row-start-1">
            <PauseSettings
              value={quick}
              onChange={changeQuick}
              cameraMode={usingCamera}
              canVibrate={canVibrate}
              onPreview={() => {
                sfx.unlock()
                playWeapon(WEAPONS[0].id, 'impact', { jitter: false })
              }}
              fullscreen={{ supported: fsSupported, active: fsActive, toggle: toggleFullscreen }}
              lens={usingCamera && onSwitchLens ? { value: lensNow, busy: lensBusy, note: lensNote, change: switchLens } : null}
              online={!!party}
              graphicsNote={pcFailed && quick.graphics === 'new' ? 'Đồ hoạ mới không chạy được trên máy này — đang dùng Cũ.' : null}
            />
            </div>
            <button
              onClick={leave}
              className={`mt-2 flex h-11 w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white/90 hover:border-red-400/60 hover:text-red-200 [@media(max-height:500px)]:mt-3 ${FOCUS_RING}`}
            >
              {tutorial ? 'Thoát hướng dẫn' : net ? 'Rời phòng' : 'Thoát trận'}
            </button>
            <p className="mt-2 text-center text-[11px] text-white/60">
              {tutorial ? 'Hướng dẫn đang dừng lại.' : net ? 'Rời phòng sẽ kết thúc trận cho cả hai người.' : 'Thoát giữa chừng thì trận này không được tính.'}
              <span className="hidden sm:inline"> · Esc để đóng</span>
            </p>
          </div>
        </div>
      )}

      {/* ── Result ── */}
      {result && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm"
          style={{ padding: 'max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dd-result-title"
            className={`flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-3xl border bg-[#0F0F1A]/95 text-center motion-safe:animate-pop-in [@media(max-height:500px)]:max-w-xl ${
              result === 'win' || drill ? 'border-accent-soft/50 shadow-[0_0_60px_rgba(124,58,237,0.45)]' : 'border-white/15 shadow-[0_0_40px_rgba(0,0,0,0.6)]'
            }`}
          >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 pt-5">
            {aimDrill && drill && drillResult ? (
              <>
                <div className="text-6xl">🎯</div>
                <h2 id="dd-result-title" className="mt-2 font-display text-2xl font-bold">HẾT GIỜ!</h2>
                <div className="mt-1 text-3xl tracking-widest">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className={i < aimStars(drillResult.aim) ? '' : 'opacity-25 grayscale'}>⭐</span>
                  ))}
                </div>
                <p className="mt-1 font-mono text-4xl font-bold text-accent-soft">{aimPoints(drillResult.aim)} sát thương</p>
                <p className="text-sm text-white/75">
                  {drillResult.newBest ? '🎉 Kỷ lục mới!' : `Kỷ lục: ${Math.max(drill.best, aimPoints(drillResult.aim))}`}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-left">
                  <Stat label="Sát thương" value={aimPoints(drillResult.aim)} />
                  <Stat label="Trúng" value={drillResult.aim.landed} />
                  <Stat label="Bị đỡ" value={drillResult.aim.stopped} />
                </div>
                <p className="mt-2 text-[11px] text-white/65">
                  Trúng {Math.round(aimAccuracy(drillResult.aim) * 100)}% số đòn · {AIM_STAR_DAMAGE.map((t, i) => `${'⭐'.repeat(i + 1)} ${t}`).join(' · ')} sát thương
                </p>
              </>
            ) : drill && drillResult ? (
              <>
                <div className="text-6xl">🛡️</div>
                <h2 id="dd-result-title" className="mt-2 font-display text-2xl font-bold">HẾT GIỜ!</h2>
                <div className="mt-1 text-3xl tracking-widest">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className={i < drillStars(drillResult.score) ? '' : 'opacity-25 grayscale'}>⭐</span>
                  ))}
                </div>
                <p className="mt-1 font-mono text-4xl font-bold text-accent-soft">{drillPoints(drillResult.score)} điểm</p>
                <p className="text-sm text-white/75">
                  {drillResult.newBest ? '🎉 Kỷ lục mới!' : `Kỷ lục: ${Math.max(drill.best, drillPoints(drillResult.score))} điểm`}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-left">
                  <Stat label="Đỡ được" value={drillResult.score.blocks} />
                  <Stat label="Phản / hút" value={drillResult.score.reflects} />
                  <Stat label="Bị trúng" value={drillResult.score.hits} />
                </div>
                <p className="mt-2 text-[11px] text-white/65">
                  Chặn {Math.round(drillAccuracy(drillResult.score) * 100)}% số đòn · đỡ +1 điểm, phản đòn / hút dính +2 điểm
                </p>
              </>
            ) : (
              <>
            {(() => {
              const base = resultHeadline(result, { oppName: hud?.opp.name ?? 'Đối thủ', online: !!net, practice: isPractice })
              const ph = party ? partyHeadline(party.start.mode, rtRef.current.state.winnerTeam, getFighter(rtRef.current.state, ME)?.team ?? 0, partyRows.find((r) => r.you)?.place ?? null) : null
              const head = ph ? { ...base, title: ph.title, line: ph.sub } : base
              return (
                <>
                  <div
                    className={`relative mx-auto flex h-20 w-20 items-center justify-center rounded-full text-5xl [@media(max-height:500px)]:h-12 [@media(max-height:500px)]:w-12 [@media(max-height:500px)]:text-3xl ${
                      result === 'win' ? 'bg-accent/25 shadow-[0_0_40px_rgba(124,58,237,0.6)]' : result === 'draw' ? 'bg-accent/10' : 'bg-white/5'
                    }`}
                    aria-hidden
                  >
                    {head.icon}
                  </div>
                  <h2
                    id="dd-result-title"
                    className={`mt-2 font-display text-3xl font-bold tracking-wide ${
                      result === 'win' ? 'text-accent-soft drop-shadow-[0_0_18px_rgba(167,139,250,0.6)]' : result === 'draw' ? 'text-accent-soft' : 'text-white/90'
                    }`}
                  >
                    {head.title}
                  </h2>
                  <p className="mt-1 text-sm text-white/75">{head.line}</p>
                </>
              )
            })()}
            {party && <PartyResultsTable rows={partyRows} teams={party.start.mode === 'teams'} />}
            <div className="mt-2 flex flex-wrap justify-center gap-1.5 text-[11px]">
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-white/80">
                ⏱️ <span className="font-mono">{formatMatchClock(matchMs)}</span>
              </span>
              {hud && !party && (
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-white/80">
                  ❤️ còn <span className="font-mono">{Math.ceil(result === 'lose' ? hud.opp.hp : hud.me.hp)}</span>
                  {result === 'lose' ? ` (${hud.opp.name})` : result === 'draw' ? (
                    <>
                      {' · '}
                      {hud.opp.name} <span className="font-mono">{Math.ceil(hud.opp.hp)}</span>
                    </>
                  ) : ''}
                </span>
              )}
            </div>
            {meStats && (
              <div className="mt-3 grid grid-cols-3 gap-1.5 text-left">
                <Stat label="Sát thương" value={meStats.damageDealt} />
                <Stat label="Món đã vẽ" value={meStats.casts} />
                <Stat label="Nét đẹp TB" value={`${meStats.casts ? Math.round((meStats.qualitySum / meStats.casts) * 100) : 0}%`} />
                <Stat label="Đỡ được" value={meStats.blocks} />
                <Stat label="Phản đòn" value={meStats.reflects} />
                <Stat label="Vẽ hỏng" value={meStats.fizzles} />
              </div>
            )}
              </>
            )}
            {rankResult && <RankResultLine r={rankResult} />}
            {questsDone.list.length > 0 && (
              <div className="mt-3 rounded-2xl border border-accent-soft/40 bg-accent/10 p-3 text-left">
                <p className="text-[11px] font-bold uppercase tracking-wider text-accent-soft">
                  📜 Xong nhiệm vụ!{questsDone.all ? ` · Đủ 3/3 hôm nay 🔥 chuỗi ${questsDone.streak} ngày` : ''}
                </p>
                <ul className="mt-1 grid gap-0.5">
                  {questsDone.list.map((q) => (
                    <li key={q.id} className="text-sm">
                      {q.emoji} {questText(q)} <span className="text-[11px] text-accent-soft">✓</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {unlocks.length > 0 && (
              <div className="mt-3 rounded-2xl border border-accent-soft/40 bg-accent/15 p-3 text-left">
                <p className="text-[11px] font-bold uppercase tracking-wider text-accent-soft">🏆 Thành tựu mới!</p>
                <ul className="mt-1.5 grid gap-1">
                  {unlocks.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 text-sm">
                      <span className="text-xl">{a.emoji}</span>
                      <span className="min-w-0">
                        <span className="block font-semibold">{a.name}</span>
                        <span className="block text-[11px] text-white/70">{a.desc}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {report && !tutorial && <MatchReportPanel report={report} oppName={hud?.opp.name ?? 'Đối thủ'} />}
          </div>
          {/* Actions stay pinned under the scrolling details: "Chơi lại" is always one tap away. */}
          <div
            className={`shrink-0 border-t border-border bg-[#0F0F1A] px-5 pb-4 pt-3 [@media(max-height:500px)]:pb-3 [@media(max-height:500px)]:pt-2 ${
              !tutorial && !drill ? '[@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-[2fr_1fr] [@media(max-height:500px)]:items-stretch [@media(max-height:500px)]:gap-2' : ''
            }`}
          >
            {boss?.rush ? (
              <div className="grid gap-2">
                {result === 'win' ? (
                  <button
                    onClick={() => boss.rush?.onNext(getFighter(rtRef.current.state, ME)?.hp ?? 1, Math.max(0, rtRef.current.state.time - matchLogRef.current.startedAt))}
                    ref={replayRef}
                    className={`min-h-12 rounded-xl bg-accent px-3 text-sm font-bold shadow-[0_0_24px_rgba(124,58,237,0.6)] active:scale-[0.98] ${FOCUS_RING}`}
                  >
                    {boss.rush.stage + 1 >= boss.rush.stages ? '👑 Nhận ngôi Bá Chủ' : `⚔️ Trùm tiếp theo (${boss.rush.stage + 2}/${boss.rush.stages}) · hồi máu`}
                  </button>
                ) : (
                  <button ref={replayRef} onClick={boss.rush.onEnd} className={`min-h-12 rounded-xl bg-accent px-3 text-sm font-bold active:scale-[0.98] ${FOCUS_RING}`}>
                    👑 Kết thúc — hạ được {boss.rush.stage}/{boss.rush.stages} trùm
                  </button>
                )}
              </div>
            ) : tower ? (
              <div className="grid gap-2">
                {result === 'win' ? (
                  <button
                    onClick={() => tower.onWin(getFighter(rtRef.current.state, ME)?.hp ?? 1)}
                    ref={replayRef}
                    className={`min-h-12 rounded-xl bg-accent px-3 text-sm font-bold shadow-[0_0_24px_rgba(124,58,237,0.6)] active:scale-[0.98] ${FOCUS_RING}`}
                  >
                    {tower.floor + 1 >= tower.floors ? '🏆 Nhận cúp Leo Tháp' : `⬆️ Chọn bùa & lên tầng ${tower.floor + 2}`}
                  </button>
                ) : (
                  <button ref={replayRef} onClick={tower.onLose} className={`min-h-12 rounded-xl bg-accent px-3 text-sm font-bold active:scale-[0.98] ${FOCUS_RING}`}>
                    🗼 Kết thúc — dừng ở tầng {tower.floor + 1}
                  </button>
                )}
              </div>
            ) : (
            <div className="grid grid-cols-[1fr_2fr] gap-2">
              <button
                onClick={leave}
                className={`min-h-12 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white/90 active:scale-[0.98] ${FOCUS_RING}`}
              >
                Về sảnh
              </button>
              <button
                ref={replayRef}
                onClick={askRematch}
                disabled={askedRematch}
                className={`min-h-12 rounded-xl bg-accent text-base font-bold shadow-[0_0_24px_rgba(124,58,237,0.6)] active:scale-[0.98] disabled:opacity-60 disabled:shadow-none ${FOCUS_RING}`}
              >
                {askedRematch ? 'Chờ chủ phòng…' : isHost && rivalWantsRematch ? 'Đấu lại ngay ⚔️' : 'Chơi lại ⚔️'}
              </button>
            </div>
            )}
            {!tutorial && !drill && <ShareResultButton getData={shareData} className="mt-2 [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:h-full" />}
            {isHost && party && rematchNames.length > 0 && <p className="mt-2 text-xs text-accent-soft [@media(max-height:500px)]:col-span-full [@media(max-height:500px)]:mt-0" role="status">🔁 {rematchNames.join(', ')} muốn đấu lại!</p>}
            {isHost && rivalWantsRematch && <p className="mt-2 text-xs text-accent-soft [@media(max-height:500px)]:col-span-full [@media(max-height:500px)]:mt-0" role="status">🔁 {hud?.opp.name} muốn đấu lại!</p>}
            {net && netStatus === 'closed' && <p className="mt-2 text-xs text-white/70 [@media(max-height:500px)]:col-span-full [@media(max-height:500px)]:mt-0">Đối thủ đã rời phòng.</p>}
          </div>
          </div>
        </div>
      )}

      {camFailInfo && <CameraFailureCard info={camFailInfo} onTouch={dismissCamFail} onExit={onExit} />}

      {showLoader && (
        <LoadingScreen
          progress={loadingProgress({ codeReady, sceneReady: sceneLive, elapsedMs: loadNow - loadStartRef.current })}
          items={loadingChecklist({ codeReady, sceneReady: sceneLive, hand: settings.useHand && stream ? (handStatus === 'off' ? 'loading' : handStatus) : null })}
          elapsedMs={loadNow - loadStartRef.current}
          tip={tipOfTheDay(tipDay, tipOffset)}
          onNextTip={() => setTipOffset((o) => o + 1)}
          me={hud ? { name: hud.me.name, avatar: hud.me.avatar } : null}
          opp={hud ? { name: hud.opp.name, avatar: hud.opp.avatar } : null}
          kicker={tutorial ? `Hướng dẫn · ${TUTORIAL_COUNT} bước` : net ? 'Đấu online' : drill ? 'Luyện tập' : 'Đang vào trận'}
          leaving={sceneLive}
          onExit={onExit}
        />
      )}

      <style>{`
        @keyframes dd-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px) rotate(-1deg)}40%{transform:translateX(7px) rotate(1deg)}60%{transform:translateX(-5px)}80%{transform:translateX(4px)}}
        @keyframes dd-float{0%{opacity:0;transform:translate(-50%,-30%) scale(0.6)}15%{opacity:1;transform:translate(-50%,-60%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-180%) scale(1)}}
        @keyframes dd-hurt{0%{opacity:1}100%{opacity:0}}
        @keyframes dd-fade{0%{opacity:0}10%{opacity:1}70%{opacity:1}100%{opacity:0}}
        @keyframes dd-pop{0%{transform:scale(0.6)}45%{transform:scale(1.25)}100%{transform:scale(1)}}
        @keyframes dd-barhit{0%{opacity:0.85}100%{opacity:0}}
        @keyframes dd-crit{0%{opacity:0;transform:translate(-50%,-40%) scale(0.4) rotate(-8deg)}12%{opacity:1;transform:translate(-50%,-60%) scale(1.35) rotate(4deg)}25%{transform:translate(-50%,-70%) scale(1) rotate(0)}100%{opacity:0;transform:translate(-50%,-190%) scale(1)}}
        @keyframes dd-danger{0%,100%{opacity:0.55}15%{opacity:1}30%{opacity:0.7}45%{opacity:0.95}}
      `}</style>
    </div>
  )
}

function FighterBar({
  f,
  mine = false,
  phases,
  hitKey = 0,
  still = false,
}: {
  f: HudFighter
  mine?: boolean
  phases?: { at: number; marks: number[]; title: string }
  /** Changes on every hit taken → white flash (+ a small shake unless `still`). */
  hitKey?: number
  still?: boolean
}) {
  const pct = Math.max(0, Math.min(100, (f.hp / f.maxHp) * 100))
  const tone = hpTone(f.hp, f.maxHp)
  const statuses = statusIcons(f)
  const barRef = useRef<HTMLDivElement>(null)
  // Shake via WAAPI (not a remount) so the damage trail keeps animating underneath.
  useEffect(() => {
    if (!hitKey || still) return
    barRef.current?.animate?.(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
      { duration: 280, easing: 'ease-in-out' },
    )
  }, [hitKey, still])
  const fill =
    tone === 'low'
      ? 'linear-gradient(90deg,#DC2626,#F87171)'
      : mine
        ? 'linear-gradient(90deg,#7C3AED,#A78BFA)'
        : 'linear-gradient(90deg,#A78BFA,#FAFAFA)'
  return (
    <div
      ref={barRef}
      className={`relative flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 ${HUD_PANEL} ${tone === 'low' ? 'border-red-400/50' : 'border-white/15'}`}
      role="group"
      aria-label={`${mine ? 'Máu của bạn' : `Máu của ${f.name}`}: ${Math.ceil(f.hp)} trên ${f.maxHp}`}
    >
      {hitKey > 0 && (
        <span
          key={hitKey}
          className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-white/80 bg-white/25 animate-[dd-barhit_0.35s_ease-out_forwards]"
          aria-hidden
        />
      )}
      <span className="text-xl" aria-hidden>{f.avatar}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {/* Long names truncate; status icons and the rival's combo never get cut off. */}
          <span className="min-w-0 truncate font-display text-xs font-semibold">{f.name}</span>
          {statuses.length > 0 && (
            <span className="flex shrink-0 items-center gap-0.5 text-xs leading-none">
              {statuses.map((st) => (
                <span key={st.icon} role="img" aria-label={st.label} title={st.label}>
                  {st.icon}
                </span>
              ))}
            </span>
          )}
          {!mine && f.combo >= 2 && (
            <span className="shrink-0 rounded-full bg-accent/60 px-1.5 font-mono text-[11px] leading-4 tabular-nums text-white">🔥x{f.combo}</span>
          )}
          <span
            className={`ml-auto shrink-0 text-right font-mono text-xs font-semibold tabular-nums ${tone === 'low' ? 'text-red-300' : 'text-white/90'}`}
            // Reserve room for the widest value ("300/300") so the name never jitters as HP ticks down.
            style={{ minWidth: `${String(f.maxHp).length * 2 + 1}ch` }}
          >
            {Math.ceil(f.hp)}
            <span className="font-normal text-white/60">/{f.maxHp}</span>
          </span>
        </div>
        <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-white/10">
          {/* Damage trail: the lost chunk lingers, then drains — so you can read how big a hit was. */}
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/45 transition-[width] delay-300 duration-700 ease-out"
            style={{ width: `${pct}%` }}
          />
          <div
            className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-150 ${tone === 'low' ? 'motion-safe:animate-pulse' : ''}`}
            style={{
              width: `${pct}%`,
              background: fill,
              boxShadow: tone === 'low' ? '0 0 12px rgba(248,113,113,0.7)' : '0 0 12px rgba(167,139,250,0.7)',
            }}
          />
          {[25, 50, 75].map((m) => (
            <span key={m} className="absolute inset-y-0 w-px bg-black/40" style={{ left: `${m}%` }} aria-hidden />
          ))}
        </div>
        {phases && (
          <>
            <div className="relative -mt-2.5 h-2.5">
              {phases.marks.map((m) => (
                <span key={m} className="absolute top-0 h-2.5 w-0.5 bg-black/80" style={{ left: `${m * 100}%` }} />
              ))}
            </div>
            <div className="mt-0.5 truncate text-[13px] leading-4 text-white/80">
              Giai đoạn {phases.at + 1}/{phases.marks.length + 1} · {phases.title}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** The streak you're on, with a ring that empties as the combo window runs out. */
function ComboBadge({ combo, left, still }: { combo: number; left: number; still: boolean }) {
  const r = 9
  const len = 2 * Math.PI * r
  const bonus = comboBonusLabel(combo)
  return (
    <span
      role="status"
      aria-label={`Combo ${combo}${bonus ? `, sát thương ${bonus}` : ''}`}
      // Always the top-right corner, fixed height: the number grows with the streak but the row never jumps.
      className="order-last ml-auto flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-orange-300/50 bg-black/60 pl-1 pr-2.5 backdrop-blur-md"
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6 -rotate-90" aria-hidden>
        <circle cx="12" cy="12" r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
        <circle
          cx="12"
          cy="12"
          r={r}
          fill="none"
          stroke={left < 0.25 ? '#F87171' : '#FB923C'}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={len * (1 - left)}
          style={{ transition: still ? undefined : 'stroke-dashoffset 0.12s linear' }}
        />
      </svg>
      <span
        key={combo}
        className={`font-display font-black leading-[0.8] text-orange-300 ${still ? '' : 'animate-[dd-pop_0.3s_ease-out]'}`}
        style={{ fontSize: comboSize(combo), textShadow: floaterShadow('#FB923C', false) }}
      >
        <span className="font-mono tabular-nums">x{combo}</span>
      </span>
      {bonus && <span className="font-mono text-[11px] font-semibold tabular-nums text-orange-200">{bonus}</span>}
    </span>
  )
}

/** Live guess of the drawing: what it looks like + a quality tier spelled out (not colour alone). */
function MatchChip({ weaponId, quality, hint }: { weaponId: string; quality: number; hint: string | null }) {
  const w = getWeapon(weaponId)
  const g = drawGrade(quality)
  return (
    <span
      className={`${HUD_CHIP} bg-black/70 py-0.5 pl-2.5 pr-1`}
      style={{ borderColor: `${g.color}80` }}
      aria-live="polite"
    >
      <span className="min-w-0 truncate">
        ✍️ Giống: {w.emoji} {w.name}
      </span>
      <span className="inline-block min-w-[4ch] shrink-0 text-right font-mono tabular-nums" style={{ color: g.color }}>
        {Math.round(quality * 100)}%
      </span>
      <span className="shrink-0 rounded-full px-1.5 py-px text-[11px] font-bold text-black" style={{ background: g.color }}>
        {g.icon} {g.label}
      </span>
      {hint && <span className="shrink-0 pr-1.5 text-white/75">· {hint}</span>}
    </span>
  )
}

function Card({
  weaponId,
  ready,
  block,
  cooldownLeft,
  matched,
  fuses,
  tablet = false,
}: {
  weaponId: string
  ready: boolean
  block: CardBlock | null
  cooldownLeft: number | null
  matched: number | null
  fuses: string | null
  /** Đồ hoạ Mới: the glyph and item are carved on a 3D stone tablet behind this card — no text here, only the match / fusion badges. */
  tablet?: boolean
}) {
  const w = getWeapon(weaponId)
  const fw = fuses ? getWeapon(fuses) : null
  // Stunned / on cooldown: still show the glyph (so you can plan the next draw), just dimmed.
  const dimmed = block === 'stun' || block === 'cooldown'
  const usable = ready && block === null
  const label = `${w.name} (${CATEGORY_LABEL[w.category]}): ${cardBlockLabel(block, cooldownLeft)}${fw ? ` · hợp thể thành ${fw.name}` : ''}`
  if (tablet) {
    // The stone tablet (glyph above, item pictogram below) is drawn by the 3D scene in this box.
    return (
      <div role="listitem" aria-label={label} className="relative flex h-[clamp(118px,19vh,168px)] flex-col justify-end [@media(max-height:500px)]:h-[88px]">
        {matched !== null && (
          <span className="absolute -top-2 right-0.5 z-10 rounded-full bg-accent px-1.5 font-mono text-[13px] font-bold leading-5 tabular-nums">{Math.round(matched * 100)}%</span>
        )}
        {fw && matched === null && (
          <span className="absolute -top-2 right-0.5 z-10 whitespace-nowrap rounded-full border border-accent-soft bg-accent px-1.5 text-[13px] font-bold leading-5" title={`Vẽ để hợp thể thành ${fw.name}`}>
            ⚗️{fw.emoji}
          </span>
        )}
        {/* No name text: the tablet shows the glyph and the item's picture (the name stays in aria-label). */}
      </div>
    )
  }
  return (
    <div
      role="listitem"
      aria-label={label}
      className={`relative flex flex-col items-center rounded-2xl border px-1 pb-1 pt-1 backdrop-blur-md transition-all duration-200 ${
        matched !== null
          ? '-translate-y-1.5 border-accent-soft bg-accent/35 shadow-[0_0_26px_rgba(167,139,250,0.75)]'
          : fw && usable
            ? 'border-accent-soft bg-accent/25 shadow-[0_0_22px_rgba(167,139,250,0.6)]'
            : usable
            ? 'motion-safe:animate-pop-in border-accent-soft/50 bg-black/60 shadow-[0_0_18px_rgba(124,58,237,0.25)]'
            : 'border-white/10 bg-black/50'
      }`}
    >
      {matched !== null && (
        <span className="absolute -top-2 right-0.5 z-10 rounded-full bg-accent px-1.5 font-mono text-[11px] font-bold leading-4 tabular-nums">{Math.round(matched * 100)}%</span>
      )}
      {fw && matched === null && (
        <span className="absolute -top-2 right-0.5 z-10 whitespace-nowrap rounded-full border border-accent-soft bg-accent px-1.5 text-[11px] font-bold leading-4 shadow-[0_0_12px_rgba(167,139,250,0.9)]" title={`Vẽ để hợp thể thành ${fw.name}`}>
          ⚗️{fw.emoji}
        </span>
      )}
      <span className="absolute left-1 top-1 text-[11px] leading-none" title={CATEGORY_LABEL[w.category]} aria-hidden>
        {CATEGORY_ICON[w.category]}
      </span>
      <div className={`flex flex-col items-center transition-opacity ${dimmed ? 'opacity-45 grayscale-[50%]' : ''}`}>
        {ready ? (
          <GlyphPreview key={w.glyph} glyph={w.glyph} className="h-11 w-11 [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8" />
        ) : (
          <div className="flex h-11 w-11 items-center justify-center [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8" aria-hidden>
            <span className="text-xl motion-safe:animate-spin">🎰</span>
          </div>
        )}
        <span className={`text-lg leading-none ${ready ? '' : 'opacity-40'} [@media(max-height:500px)]:hidden`} aria-hidden>{w.emoji}</span>
      </div>
      <span className="mt-0.5 line-clamp-1 w-full text-center text-[11px] font-semibold leading-tight">
        {block === 'dealing' ? <span className="text-white/70">Đang chia…</span> : w.name}
      </span>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5">
      <div className="truncate text-[11px] text-white/65">{label}</div>
      <div className="font-mono text-base font-bold tabular-nums">{value}</div>
    </div>
  )
}

/** Frost on the glass: a milky blue sheet, thicker at the edges, with a few ice crystals. */
function paintFrost(ctx: CanvasRenderingContext2D, w: number, top: number, h: number) {
  ctx.translate(0, top)
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.15, w / 2, h / 2, Math.max(w, h) * 0.7)
  g.addColorStop(0, 'rgba(219,234,254,0.78)')
  g.addColorStop(1, 'rgba(241,245,249,0.96)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineCap = 'round'
  for (let i = 0; i < 26; i++) {
    const cx = Math.random() * w
    const cy = Math.random() * h
    const r = 10 + Math.random() * 26
    ctx.lineWidth = 1 + Math.random() * 1.5
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + i
      const ex = cx + Math.cos(a) * r
      const ey = cy + Math.sin(a) * r
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(ex, ey)
      // little side branches
      for (const side of [-1, 1]) {
        const mx = cx + Math.cos(a) * r * 0.6
        const my = cy + Math.sin(a) * r * 0.6
        ctx.moveTo(mx, my)
        ctx.lineTo(mx + Math.cos(a + side * 0.7) * r * 0.3, my + Math.sin(a + side * 0.7) * r * 0.3)
      }
      ctx.stroke()
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}
