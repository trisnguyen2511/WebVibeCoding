'use client'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { QRCodeSVG } from 'qrcode.react'
import JSZip from 'jszip'
import { ToolShell } from '@/components/tool-shell'
import { useGameController } from '@/hooks/use-game-controller'
import { SYSTEMS, type System } from '@/lib/emulator-systems'

// ── EmulatorJS CDN ───────────────────────────────────────────────
const EJS_LOADER = 'https://cdn.emulatorjs.org/stable/data/loader.js'
const EJS_DATA   = 'https://cdn.emulatorjs.org/stable/data/'

// ── EJS global types ─────────────────────────────────────────────
// Real API: window.EJS_emulator.gameManager.simulateInput(player, index, value)
// (there is no EJS_GameManager global and no pressButton/releaseButton method —
// calling those silently no-ops every input, which is why controls never worked)
// Confirmed API from EmulatorJS stable (cdn.emulatorjs.org/stable/data/):
// — getState() serialises current RetroArch core state → raw bytes (Uint8Array)
// — loadState(bytes) deserialises and restores those bytes into the core
// — quickSave/quickLoad write to the in-memory FS but NOT to IDBFS, so they
//   don't persist across reloads either; we manage persistence ourselves via
//   localStorage.
// — downloadState / uploadState / saveState(slot) do NOT exist on gameManager.
interface EJSManager {
  simulateInput:           (player: number, index: number, value: number) => void
  setControllerPortDevice: (port: number, device: number) => void
  getState:                () => Uint8Array
  loadState:               (state: Uint8Array) => void
  supportsStates:          () => boolean
}

// libretro RETRO_DEVICE_JOYPAD — the "port has a standard gamepad plugged
// in" device id. Cores auto-connect port 0 but leave port 1+ unconnected
// until told otherwise, so player 2's input is silently ignored by the
// core (not by EmulatorJS) unless we connect it explicitly after start.
const RETRO_DEVICE_JOYPAD = 1

interface EJSEmulator {
  gameManager: EJSManager
}

declare global {
  interface Window {
    EJS_player?:        string
    EJS_gameUrl?:       string
    EJS_gameName?:      string
    EJS_core?:          string
    EJS_pathtodata?:    string
    EJS_startOnLoaded?: boolean
    EJS_biosUrl?:       string
    EJS_emulator?:      EJSEmulator
    EJS_onGameStart?:   () => void
  }
}

// ── Key name (from game-controller presets) → RetroPad index ─────
// P1 (nes.inf / snes.inf / fbneo-p1.inf) + P2 (nes-p2.inf / snes-p2.inf /
// fbneo-p2.inf) use disjoint single-letter key sets so both can be mapped
// in this one global table — player separation itself comes from peerId,
// not from the key string. P1 keys mirror EmulatorJS's own defaults:
// arrows = dpad, z = A, x = B, v = select, Enter = start. P2 uses WASD
// for the dpad. P3/P4 (fbneo-p3.inf / fbneo-p4.inf, arcade-only so far)
// use namespaced tokens instead of single letters — there's no "real
// keyboard" convention to mirror for a 3rd/4th player, so plain unique
// strings avoid any risk of colliding with P1/P2's letters.
const KEY_TO_RETROPAD: Record<string, number> = {
  // P1 — arrows + z/x/c/f/v/Enter/q/e
  ArrowUp: 4, ArrowDown: 5, ArrowLeft: 6, ArrowRight: 7,
  z: 8,      // A
  x: 0,      // B
  c: 9,      // X (SNES)
  f: 1,      // Y (SNES)
  v: 2,      // SELECT
  Enter: 3,  // START
  q: 10,     // L (SNES)
  e: 11,     // R (SNES)
  // P2 — WASD + n/m/h/g/u/o/y/p
  w: 4, a: 6, s: 5, d: 7,
  n: 8,      // A
  m: 0,      // B
  h: 9,      // X (SNES)
  g: 1,      // Y (SNES)
  u: 2,      // SELECT
  o: 3,      // START
  y: 10,     // L (SNES)
  p: 11,     // R (SNES)
  // P3 — namespaced tokens (fbneo-p3.inf)
  p3_up: 4, p3_down: 5, p3_left: 6, p3_right: 7,
  p3_mk: 8, p3_lk: 0, p3_mp: 9, p3_lp: 1,
  p3_hp: 10, p3_hk: 11, p3_coin: 2, p3_start: 3,
  // P4 — namespaced tokens (fbneo-p4.inf)
  p4_up: 4, p4_down: 5, p4_left: 6, p4_right: 7,
  p4_mk: 8, p4_lk: 0, p4_mp: 9, p4_lp: 1,
  p4_hp: 10, p4_hk: 11, p4_coin: 2, p4_start: 3,
}

const KEY_LABEL: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  z: 'A', x: 'B', c: 'X', f: 'Y',
  v: 'SEL', Enter: 'STA',
  q: 'L', e: 'R',
  w: '↑', a: '←', s: '↓', d: '→',
  n: 'A', m: 'B', h: 'X', g: 'Y',
  u: 'SEL', o: 'STA',
  y: 'L', p: 'R',
  p3_up: '↑', p3_down: '↓', p3_left: '←', p3_right: '→',
  p3_lp: 'LP', p3_mp: 'MP', p3_hp: 'HP', p3_lk: 'LK', p3_mk: 'MK', p3_hk: 'HK',
  p3_coin: 'COIN', p3_start: 'STA',
  p4_up: '↑', p4_down: '↓', p4_left: '←', p4_right: '→',
  p4_lp: 'LP', p4_mp: 'MP', p4_hp: 'HP', p4_lk: 'LK', p4_mk: 'MK', p4_hk: 'HK',
  p4_coin: 'COIN', p4_start: 'STA',
}

function keyToButton(key: string): number | null {
  if (key in KEY_TO_RETROPAD) return KEY_TO_RETROPAD[key]
  const n = parseInt(key, 10)
  return !isNaN(n) && n >= 0 && n <= 11 ? n : null
}

// ── Free legal homebrew ROMs ─────────────────────────────────────
const FREE_ROMS = [
  { name: 'Blade Buster',  system: 'nes',  desc: 'Shoot-em-up — freeware by High Level Challenge', url: 'https://www.romhacking.net/homebrew/105/' },
  { name: 'Alter Ego',     system: 'nes',  desc: 'Puzzle platformer — freeware by Shiru',          url: 'https://www.romhacking.net/homebrew/2/'   },
  { name: 'Böbl',          system: 'nes',  desc: 'Platformer — free demo by Morphcat Games',        url: 'https://morphcatgames.itch.io/bobl'        },
  { name: 'Anguna',        system: 'gba',  desc: 'Action RPG — open source, fully free',            url: 'https://www.bitethechili.com/anguna/'      },
  { name: 'pdroms GBA',    system: 'gba',  desc: 'Kho tổng hợp homebrew GBA miễn phí',             url: 'https://pdroms.de/gameboy-advance'         },
  { name: 'pdroms NES',    system: 'nes',  desc: 'Kho tổng hợp homebrew NES miễn phí',             url: 'https://pdroms.de/nintendo-entertainment-system' },
]

// ── Player badge colors ──────────────────────────────────────────
const BADGE_CLS = [
  'border-violet-500/40 bg-violet-500/10 text-violet-400 [[data-theme=light]_&]:text-violet-700',
  'border-blue-500/40   bg-blue-500/10   text-blue-400 [[data-theme=light]_&]:text-blue-700',
  'border-green-500/40  bg-green-500/10  text-green-400 [[data-theme=light]_&]:text-green-700',
  'border-amber-500/40  bg-amber-500/10  text-amber-400 [[data-theme=light]_&]:text-amber-700',
]
const DOT_CLS = ['bg-violet-400', 'bg-blue-400', 'bg-green-400', 'bg-amber-400']

function generateRoomId() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

// iOS Safari (and any WKWebView-based browser there) caps a single tab at
// roughly ~265MB of RAM — confirmed by testing: NES loads fine on iPhone,
// but a heavier Arcade/CPS2 core (FBNeo) renders a black screen despite
// EmulatorJS reporting "Running". This is a documented platform limit of
// EmulatorJS itself on iOS (see github.com/EmulatorJS/EmulatorJS issues
// #82/#131/#233), not something fixable from our own bootstrap code.
function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

// Smart TV browsers (LG WebOS, Samsung Tizen, Android TV, etc.) use older or
// memory-constrained JS engines. They enforce strict autoplay/gesture policies
// and often can't compile large WASM modules (FBNeo, N64) in time.
// EJS_startOnLoaded must be false on TV so EmulatorJS shows its own
// "▶ click to play" button — without a user gesture the AudioContext is
// blocked and the boot sequence hangs with a cross-origin "Script error."
function isSmartTV(): boolean {
  if (typeof navigator === 'undefined') return false
  return /\b(webOS|web0S|Tizen|SMART-TV|SmartTV|Android TV|GoogleTV|HbbTV|NetCast|BRAVIA|Viera|Roku)\b/i
    .test(navigator.userAgent)
}

// ── ROM library (admin-uploaded, see /tools/emulator/admin) ──────
type LibraryRom = { id: string; name: string; url: string; bytes: number; cover_url: string | null }

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024).toFixed(0)} KB`
}

// Extract the original ROM filename from a storage URL.
// Supabase paths are stored as "{system}/{timestamp}-{filename}" so we strip
// the numeric timestamp prefix to recover "avsp.zip", "kovplus.zip", etc.
// For other URL formats (Cloudinary, direct links) the last path segment is
// used as-is since it already contains the real filename.
function extractRomFilename(url: string): string {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '')
    return last.replace(/^\d{10,}-/, '') || last
  } catch {
    return ''
  }
}

// FBNeo picks the driver from the archive's filename, so a duplicate-download
// name like "orlegend_2.zip" / "orlegend (1).zip" boots nothing ("romset is
// unknown"). No FBNeo short name ends in "_<digits>" or contains spaces/"-",
// so stripping those suffixes is safe; names are always lowercase.
function normalizeArcadeZipName(name: string): string {
  const m = name.match(/^(.*)\.zip$/i)
  if (!m) return name
  const base = m[1]
    .trim()
    .replace(/\s*\(\d+\)$/, '')
    .replace(/[_-]\d{1,2}$/, '')
    .trim()
    .toLowerCase()
  return base ? `${base}.zip` : name
}

// EmulatorJS (stable 4.2.x) always *extracts* a zip passed as EJS_biosUrl and
// writes its loose files next to the ROM — so "pgm.zip" never exists in the
// virtual FS and FBNeo reports the BIOS files missing. FBNeo however matches
// ROMs by CRC across every archive it opens, so a "non-merged" set (BIOS
// files inside the game zip itself) boots fine. Merge the BIOS in here
// instead of relying on EJS_biosUrl. STORE keeps it fast; files the game zip
// already has (by basename) are left untouched.
async function mergeBiosIntoRom(rom: Blob, bios: Blob): Promise<Blob> {
  const [romZip, biosZip] = await Promise.all([JSZip.loadAsync(rom), JSZip.loadAsync(bios)])
  const existing = new Set(
    Object.keys(romZip.files).map((n) => (n.split('/').pop() ?? n).toLowerCase()),
  )
  for (const entry of Object.values(biosZip.files)) {
    if (entry.dir) continue
    const base = entry.name.split('/').pop() ?? entry.name
    if (!base || existing.has(base.toLowerCase())) continue
    romZip.file(base, await entry.async('uint8array'))
    existing.add(base.toLowerCase())
  }
  return romZip.generateAsync({ type: 'blob', compression: 'STORE' })
}

// ── Arcade virtual joystick ─────────────────────────────────────
// Circular touch area: drag in any direction to press that dpad button.
// Supports 8 directions (including diagonals like up-left, down-right).
function ArcadeJoystick({ simulate }: { simulate: (btn: number, val: 0 | 1) => void }) {
  const baseRef  = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef<number[]>([])
  const RADIUS = 46   // half the base circle diameter
  const DEAD   = 13   // deadzone px from centre — no direction inside this

  // Returns which RetroPad buttons to press for a given (dx, dy) offset.
  // Uses 8 sectors of 45° each; overlapping sectors produce diagonals.
  const dirs8 = (dx: number, dy: number): number[] => {
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d < DEAD) return []
    const a = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360
    if (a >= 337.5 || a < 22.5)  return [7]      // →  right
    if (a < 67.5)                 return [7, 5]   // ↘  right+down
    if (a < 112.5)                return [5]      // ↓  down
    if (a < 157.5)                return [5, 6]   // ↙  down+left
    if (a < 202.5)                return [6]      // ←  left
    if (a < 247.5)                return [4, 6]   // ↖  up+left
    if (a < 292.5)                return [4]      // ↑  up
    return                               [4, 7]   // ↗  up+right
  }

  const update = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!baseRef.current) return
    const rect = baseRef.current.getBoundingClientRect()
    let dx = e.clientX - (rect.left + rect.width / 2)
    let dy = e.clientY - (rect.top  + rect.height / 2)
    const dist = Math.sqrt(dx * dx + dy * dy)
    if (dist > RADIUS) { dx = dx / dist * RADIUS; dy = dy / dist * RADIUS }
    if (thumbRef.current)
      thumbRef.current.style.transform = `translate(${dx}px,${dy}px)`
    const next = dirs8(dx, dy)
    const prev = activeRef.current
    prev.filter(b => !next.includes(b)).forEach(b => simulate(b, 0))
    next.filter(b => !prev.includes(b)).forEach(b => simulate(b, 1))
    activeRef.current = next
  }

  const release = () => {
    activeRef.current.forEach(b => simulate(b, 0))
    activeRef.current = []
    if (thumbRef.current) thumbRef.current.style.transform = 'translate(0,0)'
  }

  return (
    <div
      ref={baseRef}
      className="relative shrink-0 flex items-center justify-center rounded-full bg-zinc-900 border-2 border-zinc-700 select-none"
      style={{ width: RADIUS * 2, height: RADIUS * 2, touchAction: 'none' }}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); update(e) }}
      onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) { e.preventDefault(); update(e) } }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {/* Direction hints */}
      <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 text-[9px] text-zinc-600">↑</span>
      <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] text-zinc-600">↓</span>
      <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-[9px] text-zinc-600">←</span>
      <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-zinc-600">→</span>
      {/* Thumb */}
      <div
        ref={thumbRef}
        className="h-9 w-9 rounded-full bg-zinc-600 border-2 border-zinc-500 shadow-lg pointer-events-none"
        style={{ transform: 'translate(0,0)' }}
      />
    </div>
  )
}

// ── Host page ────────────────────────────────────────────────────
function EmulatorHost() {
  // Random, so it can't be created during SSR — the server's code would never
  // match the browser's and React would throw away the whole pre-rendered page.
  const [roomId, setRoomId] = useState('')
  // Lets you jump straight to the controller for any room code by typing
  // it (defaults to this session's own code) — handy for testing controller
  // in a second tab on the same PC without needing a phone to scan the QR.
  const [manualRoomCode, setManualRoomCode] = useState('')
  useEffect(() => {
    const id = generateRoomId()
    setRoomId(id)
    setManualRoomCode(id)
  }, [])

  const [system,    setSystem]    = useState<System>('nes')
  const [romUrl,      setRomUrl]      = useState<string | null>(null)
  const [romName,     setRomName]     = useState<string | null>(null)
  // The actual ROM filename (e.g. "avsp.zip") passed to EJS_gameName so
  // FBNeo can look it up by short name — differs from romName when loading
  // from the library, where romName is a human display name.
  const [romFileName, setRomFileName] = useState<string | null>(null)
  const [biosFile,  setBiosFile]  = useState<File | null>(null)
  const [biosName,  setBiosName]  = useState<string | null>(null)
  const [wrapZip,   setWrapZip]   = useState(false)
  // Smart TV: we block EmulatorJS from loading until the user explicitly taps
  // our own Start button — that click is the user gesture needed to unlock
  // AudioContext. Without it, TV browsers auto-suspend any AudioContext created
  // inside EmulatorJS and the engine hangs silently.
  const [tvReady,   setTvReady]   = useState(false)
  const [gameReady, setGameReady] = useState(false)
  const [romUrlInput,  setRomUrlInput]  = useState('')
  const [urlLoading,   setUrlLoading]   = useState(false)
  const [urlError,     setUrlError]     = useState<string | null>(null)
  const [showRomSwap,  setShowRomSwap]  = useState(false)
  const [cacheStatus,  setCacheStatus]  = useState<'idle' | 'cleaning' | 'done' | 'error'>('idle')
  // iOS Safari has no Fullscreen API for plain elements (only <video> can go
  // native fullscreen there) — requestFullscreen() is either undefined or
  // silently rejects, so the button did nothing on iPhone. Fall back to a
  // CSS-only "fake fullscreen" (fixed, covers the viewport) whenever the
  // real API is missing or fails.
  const [fakeFullscreen, setFakeFullscreen] = useState(false)
  const [runtimeError,   setRuntimeError]   = useState(false)
  // Captured from a window error/unhandledrejection during boot, or from the
  // stall-timeout classification — shown in the error banner so a report
  // like "stuck on iPhone/LG TV" comes with an actual message next time
  // instead of just "still loading, no idea why".
  const [runtimeErrorMsg, setRuntimeErrorMsg] = useState<string | null>(null)
  const [loadAttempt,    setLoadAttempt]    = useState(0)
  const [saveMsg,        setSaveMsg]        = useState<{ text: string; ok: boolean } | null>(null)
  const [hasSave,        setHasSave]        = useState(false)
  const [showArcadeOverlay, setShowArcadeOverlay] = useState(true)

  // ROM library — admin-uploaded ROMs (see /tools/emulator/admin), filtered
  // to the currently selected system.
  const [libraryRoms,    setLibraryRoms]    = useState<LibraryRom[]>([])
  const [libraryLoading, setLibraryLoading] = useState(false)
  const [libraryError,   setLibraryError]   = useState<string | null>(null)
  const [copiedRomId,    setCopiedRomId]    = useState<string | null>(null)
  const [showLibrary,    setShowLibrary]    = useState(false)
  const [librarySearch,  setLibrarySearch]  = useState('')

  const ejsRef     = useRef<EJSManager | null>(null)
  const prevRef    = useRef<Record<string, Record<string, boolean>>>({})
  const blobRef    = useRef<string | null>(null)
  // Raw ROM bytes behind romUrl. EmulatorJS revokes the blob: URL it was
  // given right after fetching it, so every (re)boot builds a fresh URL from
  // this — which also lets arcade boots merge the BIOS in first.
  const romBlobRef = useRef<Blob | null>(null)
  const scriptRef  = useRef<HTMLScriptElement | null>(null)
  const screenRef  = useRef<HTMLDivElement | null>(null)
  // Mirrors gameReady for the stall-timeout closure below, which is set up
  // once per ROM load and would otherwise only ever see the stale value
  // gameReady had at that time.
  const gameReadyRef = useRef(false)
  useEffect(() => { gameReadyRef.current = gameReady }, [gameReady])

  // Best-effort, silent — used right when the game finishes loading
  // (EJS_onGameStart), which isn't a real user gesture so the browser is
  // very likely to reject it anyway. No fallback here: we don't want to
  // auto-drop the page into the CSS fake-fullscreen overlay without the
  // user actually asking for it.
  const tryAutoFullscreen = useCallback(() => {
    screenRef.current?.requestFullscreen?.().catch(() => { /* expected — no active user gesture */ })
  }, [])

  // The manual "⛶" button — a real user gesture, so requestFullscreen()
  // should work here even where the auto-attempt above didn't. On iOS
  // Safari there's no Fullscreen API for a plain <div> at all (only
  // <video> gets native fullscreen there), so this falls back to a
  // CSS-only "fake fullscreen" (fixed, covers the viewport) whenever the
  // real API is missing or still fails.
  const requestFullscreen = useCallback(() => {
    const el = screenRef.current
    if (!el?.requestFullscreen) { setFakeFullscreen(true); return }
    el.requestFullscreen().catch(() => setFakeFullscreen(true))
  }, [])

  const exitFakeFullscreen = useCallback(() => setFakeFullscreen(false), [])

  // Re-check whether a save exists in localStorage whenever the ROM changes.
  useEffect(() => {
    const key = romFileName ?? romName
    setHasSave(key ? !!localStorage.getItem(`ejs_save_${key}`) : false)
  }, [romFileName, romName])

  const handleSaveState = useCallback(() => {
    try {
      const bytes = ejsRef.current?.getState?.()
      if (!bytes?.length) throw new Error('empty')
      // Encode Uint8Array as base64 in chunks to avoid call-stack overflow on
      // large states (N64 can exceed the default spread-operator stack limit).
      const CHUNK = 8192
      let binary = ''
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + CHUNK)))
      }
      const key = `ejs_save_${romFileName ?? romName ?? 'game'}`
      localStorage.setItem(key, btoa(binary))
      setHasSave(true)
      setSaveMsg({ text: '✓ Đã lưu', ok: true })
    } catch (e) {
      const msg =
        e instanceof DOMException && e.name === 'QuotaExceededError'
          ? '✗ Bộ nhớ đầy'
          : '✗ Lỗi save'
      setSaveMsg({ text: msg, ok: false })
    }
    setTimeout(() => setSaveMsg(null), 2500)
  }, [romFileName, romName])

  const handleLoadState = useCallback(() => {
    try {
      const key = `ejs_save_${romFileName ?? romName ?? 'game'}`
      const stored = localStorage.getItem(key)
      if (!stored) {
        setSaveMsg({ text: '✗ Chưa có save', ok: false })
        setTimeout(() => setSaveMsg(null), 2500)
        return
      }
      const binary = atob(stored)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      ejsRef.current?.loadState?.(bytes)
      setSaveMsg({ text: '✓ Đã tải', ok: true })
    } catch {
      setSaveMsg({ text: '✗ Lỗi load', ok: false })
    }
    setTimeout(() => setSaveMsg(null), 2500)
  }, [romFileName, romName])

  // TV-specific start: called by our own big "▶ Start" button so the click
  // event is the user gesture that unlocks AudioContext before EJS loads.
  const startOnTV = useCallback(async () => {
    try {
      const ctx = new AudioContext()
      await ctx.resume()
      ctx.close()
    } catch { /* some TV browsers throw — ignore, still proceed */ }
    setTvReady(true)
  }, [])

  // Returns pointer event handlers for an on-screen arcade button. Uses
  // setPointerCapture so the button keeps receiving events even if the finger
  // slides off it — crucial for fast inputs on touch screens.
  const arcadeBtnProps = useCallback((btns: number[]) => ({
    onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
      e.currentTarget.setPointerCapture(e.pointerId)
      e.preventDefault()
      btns.forEach(b => ejsRef.current?.simulateInput(0, b, 1))
    },
    onPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
      e.preventDefault()
      btns.forEach(b => ejsRef.current?.simulateInput(0, b, 0))
    },
    onPointerCancel() {
      btns.forEach(b => ejsRef.current?.simulateInput(0, b, 0))
    },
  }), [])

  // Clear all browser storage used by EmulatorJS (Cache API cores, IndexedDB saves, localStorage)
  const cleanCache = async () => {
    setCacheStatus('cleaning')
    try {
      // Release the emulator core's own IndexedDB connection first — otherwise
      // the deleteDatabase calls below are far more likely to get "blocked".
      if (romUrl) resetRom()
      if ('caches' in window) {
        const keys = await caches.keys()
        await Promise.all(keys.map((k) => caches.delete(k)))
      }
      if ('indexedDB' in window && indexedDB.databases) {
        const dbs = await indexedDB.databases()
        await Promise.all(dbs.map((db) => db.name ? new Promise<void>((res) => {
          const req = indexedDB.deleteDatabase(db.name!)
          const finish = () => res()
          req.onsuccess = finish
          req.onerror   = finish
          // Fires instead of onsuccess/onerror when something (e.g. the
          // emulator core, or another tab) still holds an open connection
          // to this database — deletion stays queued and completes once
          // that connection closes, but we shouldn't block the UI on it.
          req.onblocked = finish
          setTimeout(finish, 3000)
        }) : Promise.resolve()))
      }
      localStorage.clear()
      setCacheStatus('done')
    } catch {
      setCacheStatus('error')
    } finally {
      setTimeout(() => setCacheStatus('idle'), 3000)
    }
  }

  // Called by phone controller when player pastes a ROM URL
  const loadRomFromUrl = useCallback(async (url: string, sys: string) => {
    const targetSys = SYSTEMS.some((s) => s.value === sys) ? (sys as System) : system
    setSystem(targetSys)
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.blob()
      const nameFromUrl = decodeURIComponent(url.split('/').pop()?.split(/[?#]/)[0] || '')
      const name = nameFromUrl || 'rom' + (SYSTEMS.find((s) => s.value === targetSys)?.exts.split(' ')[0] ?? '')
      if (blobRef.current) URL.revokeObjectURL(blobRef.current)
      setRomName(name)
      setRomFileName(name)
      setGameReady(false)
      ejsRef.current = null
      romBlobRef.current = blob
      const blobUrl = URL.createObjectURL(blob)
      blobRef.current = blobUrl
      setRomUrl(blobUrl)
    } catch { /* silent fail — phone user sees no error UI on host */ }
  }, [system])

  // Fetch the admin-uploaded ROM library only once the picker popup is
  // opened (and again if the system changes while it's open) — no point
  // loading it eagerly before the user has asked to browse it.
  useEffect(() => {
    if (!showLibrary) return
    let cancelled = false
    setLibraryLoading(true)
    setLibraryError(null)
    fetch(`/api/emulator/roms?system=${system}`)
      .then((res) => res.json())
      .then((data) => { if (!cancelled) setLibraryRoms(data.roms ?? []) })
      .catch(() => { if (!cancelled) setLibraryError('Không tải được danh sách ROM.') })
      .finally(() => { if (!cancelled) setLibraryLoading(false) })
    return () => { cancelled = true }
  }, [system, showLibrary])

  // Escape closes the popup, matching the app's command-palette convention.
  useEffect(() => {
    if (!showLibrary) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowLibrary(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showLibrary])

  // "▶ Chơi" on a library ROM — same fetch+blob approach as loadRomFromUrl,
  // but keeps the library's own display name instead of parsing one from
  // the Cloudinary URL, and surfaces an error since this is a direct user
  // action (unlike the phone-initiated path, which fails silently).
  const loadRomFromLibrary = useCallback(async (rom: LibraryRom) => {
    setLibraryError(null)
    try {
      const res = await fetch(rom.url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.blob()
      if (blobRef.current) URL.revokeObjectURL(blobRef.current)
      setRomName(rom.name)
      setRomFileName(extractRomFilename(rom.url))
      setGameReady(false)
      ejsRef.current = null
      romBlobRef.current = blob
      const blobUrl = URL.createObjectURL(blob)
      blobRef.current = blobUrl
      setRomUrl(blobUrl)
      setShowLibrary(false)
    } catch {
      setLibraryError('Không tải được ROM này — thử lại sau.')
    }
  }, [])

  const copyRomUrl = useCallback((rom: LibraryRom) => {
    navigator.clipboard.writeText(rom.url).then(() => {
      setCopiedRomId(rom.id)
      setTimeout(() => setCopiedRomId((id) => (id === rom.id ? null : id)), 1500)
    }).catch(() => {})
  }, [])

  const { players, playerInputs, kickPlayer } = useGameController(roomId, loadRomFromUrl)

  const controllerUrl = roomId
    ? `${window.location.origin}/tools/game-controller?room=${roomId}`
    : ''

  // ── Wire controller inputs → EJS button API ──────────────────
  useEffect(() => {
    const prev = prevRef.current
    for (const [peerId, btns] of Object.entries(playerInputs)) {
      const prevBtns = prev[peerId] ?? {}
      const player   = players.find((p) => p.peerId === peerId)
      if (!player) continue
      const pidx = player.playerIndex
      for (const [key, pressed] of Object.entries(btns)) {
        if (pressed === prevBtns[key]) continue
        const btnIdx = keyToButton(key)
        if (btnIdx !== null) {
          try {
            ejsRef.current?.simulateInput(pidx, btnIdx, pressed ? 1 : 0)
          } catch { /* ejs not ready yet */ }
        }
      }
    }
    prevRef.current = playerInputs
  }, [playerInputs, players])

  // ── Handle ROM file pick ──────────────────────────────────────
  const handleRomFile = (file: File) => {
    if (blobRef.current) URL.revokeObjectURL(blobRef.current)
    setRomName(file.name)
    setRomFileName(file.name)
    setGameReady(false)
    ejsRef.current = null

    // Arcade BIOS merge / optional outer-zip wrap happen at boot time (see
    // the bootstrap effect) so they apply to library/URL loads too.
    romBlobRef.current = file
    const url = URL.createObjectURL(file)
    blobRef.current = url
    setRomUrl(url)
  }

  // ── Import ROM directly from a URL (skips the manual download step) ──
  // Only works if the host serves the file with CORS allowed for this
  // origin — most ROM sites don't, so this is best-effort with a clear
  // error message rather than a guaranteed feature.
  const handleRomUrlImport = async (afterSuccess?: () => void) => {
    const trimmed = romUrlInput.trim()
    if (!trimmed) return
    setUrlError(null)
    setUrlLoading(true)
    try {
      const res = await fetch(trimmed)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.blob()
      const nameFromUrl = decodeURIComponent(trimmed.split('/').pop()?.split(/[?#]/)[0] || '')
      const name = nameFromUrl || 'rom' + (SYSTEMS.find((s) => s.value === system)?.exts.split(' ')[0] ?? '')
      handleRomFile(new File([blob], name, { type: blob.type }))
      setRomUrlInput('')
      afterSuccess?.()
    } catch {
      setUrlError('Không tải được ROM từ link này — thường do server không cho phép CORS. Thử tải file về máy rồi upload thủ công.')
    } finally {
      setUrlLoading(false)
    }
  }

  // ── Handle BIOS file pick (arcade only, e.g. neogeo.zip) ───────
  const handleBiosFile = (file: File) => {
    setBiosFile(file)
    setBiosName(file.name)
  }

  // ── Bootstrap EmulatorJS when romUrl is set ───────────────────
  useEffect(() => {
    if (!romUrl) return
    // On Smart TV, wait until the user has provided a gesture via our own
    // Start button — only then do we inject the EmulatorJS script.
    if (isSmartTV() && !tvReady) return

    if (scriptRef.current) {
      try { document.body.removeChild(scriptRef.current) } catch { /* already removed */ }
      scriptRef.current = null
    }
    setRuntimeError(false)
    setRuntimeErrorMsg(null)

    // blob: URLs carry no filename at all (just an opaque id) — FBNeo needs
    // the real filename (its MAME/FBNeo "short name", e.g. "dino.zip") to
    // mount the romset where its own virtual-filesystem lookup expects it.
    // EJS_gameName is EmulatorJS's documented way to supply that name when
    // the URL itself can't. Keep the extension: dropping it got the driver
    // recognized ("dino" is a known game) but the core then reported the
    // archive "not found in your paths" — it's searching for "dino.zip"
    // specifically, not the extension-less name.
    let cancelled = false
    let bootUrl: string | null = null
    const gameName = romFileName ?? romName

    const boot = async () => {
      // Fresh blob: URL every boot — EmulatorJS revokes the one it fetched,
      // so a "Thử lại" with the old romUrl would fail to load anything.
      let gameUrl = romUrl
      const raw = romBlobRef.current
      if (raw) {
        let blob: Blob = raw
        if (system === 'arcade' && biosFile) {
          try {
            blob = await mergeBiosIntoRom(raw, biosFile)
          } catch (e) {
            if (cancelled) return
            setRuntimeError(true)
            setRuntimeErrorMsg(`Không gộp được BIOS (${biosFile.name}) vào ROM — file .zip có thể bị hỏng: ${e instanceof Error ? e.message : String(e)}`)
            return
          }
        }
        // Optional outer-zip wrap (troubleshooting checkbox) — applied last
        // so the BIOS-merged archive is what ends up inside it.
        if (system === 'arcade' && wrapZip && gameName?.toLowerCase().endsWith('.zip')) {
          const wrapper = new JSZip()
          wrapper.file(normalizeArcadeZipName(gameName), blob)
          blob = await wrapper.generateAsync({ type: 'blob', compression: 'STORE' })
        }
        if (cancelled) return
        bootUrl = URL.createObjectURL(blob)
        gameUrl = bootUrl
      }
      if (cancelled) return

      window.EJS_player        = '#ejs-mount'
      window.EJS_gameUrl       = gameUrl
      window.EJS_gameName      = system === 'arcade' && gameName ? normalizeArcadeZipName(gameName) : (gameName ?? undefined)
      window.EJS_core          = SYSTEMS.find((s) => s.value === system)?.core ?? 'fceumm'
      window.EJS_pathtodata    = EJS_DATA
      // AudioContext is always unlocked before we reach this point:
      // — non-TV: no strict autoplay policy, EJS handles it fine
      // — Smart TV: startOnTV() already called AudioContext.resume() in the
      //   user-gesture handler before this effect ran (tvReady gate above)
      window.EJS_startOnLoaded = true
      // Arcade BIOS is merged into the game zip above — EJS_biosUrl would only
      // get extracted into loose files FBNeo can't use.
      delete window.EJS_biosUrl
      window.EJS_onGameStart   = () => {
        const gm = window.EJS_emulator?.gameManager ?? null
        ejsRef.current = gm
        // Port 0 has a joypad connected by default; ports 1-3 (players 2-4)
        // need to be connected explicitly or the core ignores their input
        // entirely. Harmless to connect all 3 even for 2-player-max systems
        // like NES/SNES — the extra ports just go unused.
        for (const port of [1, 2, 3]) {
          try { gm?.setControllerPortDevice(port, RETRO_DEVICE_JOYPAD) } catch { /* core doesn't support this many players */ }
        }
        setGameReady(true)
        setRuntimeError(false)
        setRuntimeErrorMsg(null)
        tryAutoFullscreen()
      }

      const s  = document.createElement('script')
      // Cache-bust on retry so a "Thử lại" tap forces a fresh network request
      // instead of reusing whatever just failed.
      s.src         = loadAttempt > 0 ? `${EJS_LOADER}?retry=${loadAttempt}` : EJS_LOADER
      s.async       = true
      // crossOrigin="anonymous" exposes real error messages from cross-origin scripts,
      // but some Smart TV browsers silently fail CORS requests (no onerror, no window
      // error event) when the CDN doesn't return matching headers for their UA — the
      // script just never loads and the 90s timeout fires instead. Skip on TV.
      if (!isSmartTV()) s.crossOrigin = 'anonymous'
      s.onerror = () => { setRuntimeError(true); setRuntimeErrorMsg('Không tải được loader.js từ CDN.') }
      document.body.appendChild(s)
      scriptRef.current = s
    }
    void boot()

    // EmulatorJS itself never reports a specific "failed to init" reason —
    // catch whatever error/rejection happens on the page while it's booting
    // (a WASM instantiation failure, an AudioContext/autoplay rejection,
    // an out-of-memory abort, etc.) so a report from an affected device
    // comes back with an actual message instead of just "still loading".
    let capturedDetail: string | null = null
    const onWinError = (e: ErrorEvent) => { capturedDetail = e.message || String(e.error ?? 'unknown error') }
    const onRejection = (e: PromiseRejectionEvent) => { capturedDetail = String(e.reason?.message ?? e.reason ?? 'unhandled rejection') }
    window.addEventListener('error', onWinError)
    window.addEventListener('unhandledrejection', onRejection)

    // TV browsers compile WASM much slower than phones/PCs — give them 120s.
    const stallMs = isSmartTV() ? 120000 : 45000
    const tvMsg = 'Smart TV browser không tải được EmulatorJS. Thử: (1) bấm "↻ Thử lại" 1–2 lần, (2) dọn cache rồi thử lại, (3) dùng điện thoại/máy tính thay thế — TV browser thường quá cũ để chạy WASM.'

    // EmulatorJS gives no explicit "failed to init" callback — if the game
    // hasn't actually started after the timeout, treat it as stalled.
    const timeout = setTimeout(() => {
      if (!gameReadyRef.current) {
        setRuntimeError(true)
        setRuntimeErrorMsg(
          isSmartTV()
            ? (capturedDetail && capturedDetail !== 'Script error.' ? capturedDetail : tvMsg)
            : (capturedDetail ??
              (window.EJS_emulator
                ? 'Core đã khởi tạo nhưng game không bao giờ báo sẵn sàng (có thể do trình duyệt chặn tự phát âm thanh, hoặc thiết bị quá yếu để biên dịch core kịp thời).'
                : 'EmulatorJS chưa từng khởi tạo được (window.EJS_emulator không tồn tại) sau 45 giây.'))
        )
      }
    }, stallMs)

    return () => {
      cancelled = true
      if (bootUrl) URL.revokeObjectURL(bootUrl)
      clearTimeout(timeout)
      window.removeEventListener('error', onWinError)
      window.removeEventListener('unhandledrejection', onRejection)
      if (scriptRef.current && document.body.contains(scriptRef.current)) {
        document.body.removeChild(scriptRef.current)
        scriptRef.current = null
      }
    }
  }, [romUrl, romName, romFileName, system, biosFile, wrapZip, tryAutoFullscreen, loadAttempt, tvReady])

  const retryLoad = useCallback(() => {
    setRuntimeError(false)
    setRuntimeErrorMsg(null)
    setGameReady(false)
    setLoadAttempt((n) => n + 1)
  }, [])

  // Revoke blobs on unmount
  useEffect(() => () => {
    if (blobRef.current) URL.revokeObjectURL(blobRef.current)
  }, [])

  // Lock page scroll behind the CSS fake-fullscreen overlay, same as a real
  // fullscreen would — otherwise the page underneath can still scroll on
  // touch devices while the emulator looks fullscreen.
  useEffect(() => {
    if (!fakeFullscreen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [fakeFullscreen])

  const resetRom = () => {
    ejsRef.current = null
    if (scriptRef.current && document.body.contains(scriptRef.current)) {
      document.body.removeChild(scriptRef.current)
      scriptRef.current = null
    }
    if (blobRef.current) { URL.revokeObjectURL(blobRef.current); blobRef.current = null }
    romBlobRef.current = null
    delete window.EJS_player
    delete window.EJS_gameUrl
    delete window.EJS_gameName
    delete window.EJS_onGameStart
    delete window.EJS_biosUrl
    setRomUrl(null)
    setRomName(null)
    setRomFileName(null)
    setBiosFile(null)
    setBiosName(null)
    setGameReady(false)
    setRuntimeError(false)
    setRuntimeErrorMsg(null)
    setTvReady(false)
    setSaveMsg(null)
    setHasSave(false)
    setShowArcadeOverlay(true)
  }

  const filteredLibraryRoms = librarySearch.trim()
    ? libraryRoms.filter((rom) => rom.name.toLowerCase().includes(librarySearch.trim().toLowerCase()))
    : libraryRoms

  return (
    <ToolShell
      name="Emulator"
      icon="🕹️"
      description="Nintendo emulator trực tiếp trên web — điện thoại làm controller, multiplayer"
      wide
    >
      <>
      <div className="mx-auto max-w-5xl">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_270px]">

          {/* ── LEFT: Emulator ── */}
          <div className="space-y-4">
            {!romUrl ? (
              <div className="rounded-xl border border-border bg-surface p-5 space-y-5">
                {/* System picker */}
                <div>
                  <p className="mb-2 font-mono text-xs uppercase tracking-widest text-fg/60">Hệ máy</p>
                  <div className="flex flex-wrap gap-2">
                    {SYSTEMS.map((s) => (
                      <button
                        key={s.value}
                        onClick={() => setSystem(s.value)}
                        className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${system === s.value ? 'border-accent/40 bg-accent/10 text-accent-soft' : 'border-border bg-background text-fg/60 hover:text-fg'}`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  {(system === 'arcade' || system === 'n64') && isIOS() && (
                    <p className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">
                      ⚠️ Safari trên iPhone/iPad giới hạn RAM mỗi tab rất thấp — core{' '}
                      {system === 'arcade' ? 'Arcade (FBNeo)' : 'N64'} thường chỉ hiện màn hình
                      đen dù báo &quot;Running&quot;. Trên iPhone nên dùng NES/SNES/GBA/Game Boy
                      thay thế, hoặc thử &quot;Thêm vào Màn hình chính&quot; từ Safari rồi mở lại
                      từ đó để có thêm bộ nhớ.
                    </p>
                  )}
                  {isSmartTV() && (
                    <p className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-300">
                      ⚠️ Smart TV browser: nhiều TV dùng trình duyệt cũ, không hỗ trợ tốt WASM.
                      Nếu lỗi hãy bấm &quot;↻ Thử lại&quot; vài lần. Nên dùng{' '}
                      <strong>NES / SNES / GBA</strong> — core nhẹ nhất. Sau khi load xong,
                      bấm nút <strong>▶</strong> trên màn hình để bắt đầu chơi.
                      Nếu vẫn lỗi: mở web này trên điện thoại/máy tính sẽ chạy tốt hơn.
                    </p>
                  )}
                </div>

                {/* ROM library — admin-uploaded ROMs for the selected system */}
                <div>
                  <p className="mb-2 font-mono text-xs uppercase tracking-widest text-fg/60">Thư viện ROM</p>
                  <button
                    onClick={() => { setLibrarySearch(''); setShowLibrary(true) }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background px-4 py-3 text-sm text-fg/60 transition-colors hover:border-accent/40 hover:text-fg"
                  >
                    🎮 Chọn game có sẵn — {SYSTEMS.find((s) => s.value === system)?.label}
                  </button>
                </div>

                {/* ROM upload */}
                <div>
                  <p className="mb-2 font-mono text-xs uppercase tracking-widest text-fg/60">Upload ROM</p>
                  <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-background p-10 transition-colors hover:border-accent/40 hover:bg-accent/5">
                    <span className="text-4xl">📁</span>
                    <div className="text-center">
                      <p className="text-sm font-medium text-fg">Chọn file ROM</p>
                      <p className="mt-0.5 font-mono text-xs text-fg/60">
                        {SYSTEMS.find((s) => s.value === system)?.exts}
                      </p>
                    </div>
                    <input
                      type="file"
                      accept=".nes,.sfc,.smc,.gba,.gbc,.gb,.n64,.z64,.v64,.zip"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) handleRomFile(f) }}
                      className="hidden"
                    />
                  </label>

                  {/* Import ROM from URL — skips downloading to disk first */}
                  <div className="mt-3 flex items-center gap-2">
                    <div className="h-px flex-1 bg-border" />
                    <span className="font-mono text-xs text-fg/60">hoặc dán link ROM</span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="url"
                      value={romUrlInput}
                      onChange={(e) => setRomUrlInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && !urlLoading && void handleRomUrlImport()}
                      placeholder="https://example.com/game.zip"
                      aria-label="Link file game"
                      className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-fg outline-none placeholder:text-fg/50 focus:border-accent/40"
                    />
                    <button
                      onClick={() => void handleRomUrlImport()}
                      disabled={urlLoading || !romUrlInput.trim()}
                      className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-4 py-2 text-xs font-medium text-accent-soft transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {urlLoading ? 'Đang tải...' : 'Import'}
                    </button>
                  </div>
                  {urlError && (
                    <p className="mt-2 text-xs text-red-400">{urlError}</p>
                  )}
                  <p className="mt-2 text-xs text-fg/60">
                    Chỉ chạy được nếu server host file cho phép CORS — nhiều trang ROM không hỗ trợ,
                    lúc đó vẫn cần tải về máy rồi upload thủ công như trên.
                  </p>
                </div>

                {/* Arcade troubleshooting ────────── */}
                {system === 'arcade' && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 space-y-2">
                    <p className="text-xs font-medium text-amber-300">
                      Xử lý lỗi Arcade (FBNeo)
                    </p>
                    <p className="text-xs text-fg/60">
                      <span className="text-fg">Romset is unknown</span> — Đặt tên file .zip đúng mã
                      ngắn FBNeo/MAME (vd &quot;dino.zip&quot;, &quot;kovplus.zip&quot;). Tra mã
                      chính xác trên trang romset FBNeo rồi đổi tên trước khi chọn file.
                    </p>
                    <p className="text-xs text-fg/60">
                      <span className="text-fg">Missing romset files / thiếu file</span> — Game cần
                      thêm ROM cha (parent/BIOS). Tải file đó về rồi upload vào ô &quot;ROM cha&quot;
                      bên dưới. Ví dụ thường gặp:
                    </p>
                    <ul className="ml-3 space-y-0.5 text-xs text-fg/60 list-none">
                      <li><span className="font-mono text-fg">pgm.zip</span> — PGM platform (Knights of Valour, DoDonPachi, ...)</li>
                      <li><span className="font-mono text-fg">neogeo.zip</span> — Neo Geo (KOF, Metal Slug, ...)</li>
                      <li><span className="font-mono text-fg">skns.zip</span> — Super Kaneko Nova System</li>
                      <li><span className="font-mono text-fg">coh1002m.zip</span> — ZN1/ZN2 (Tekken, SF EX, ...)</li>
                    </ul>
                    <p className="text-xs text-fg/60">
                      <span className="text-fg">Đã upload ROM cha nhưng vẫn còn thiếu vài file?</span>{' '}
                      File .zip của bạn đúng nhưng là phiên bản cũ — FBNeo trên CDN này yêu cầu
                      romset FBNeo mới nhất, không tương thích với bộ MAME cũ. Tìm lại{' '}
                      <span className="font-mono">pgm.zip</span> /
                      <span className="font-mono"> neogeo.zip</span> đúng phiên bản FBNeo hiện tại.
                      Ví dụ <span className="font-mono">pgm.zip</span> bản FBNeo có 6 file — bản MAME cũ
                      chỉ có 4 file, thiếu <span className="font-mono text-fg">ddp3_bios.u37</span> và{' '}
                      <span className="font-mono text-fg">bios.u42</span>.
                    </p>
                    <p className="text-xs text-fg/60">
                      <span className="text-fg">Vẫn lỗi sau khi đúng tên?</span> — Thử bật/tắt tùy
                      chọn bọc zip bên dưới, cần thử cả 2 chiều.
                    </p>
                    <label className="flex items-center gap-2 pt-1 text-xs text-fg">
                      <input
                        type="checkbox"
                        checked={wrapZip}
                        onChange={(e) => setWrapZip(e.target.checked)}
                        className="h-3.5 w-3.5 accent-accent"
                      />
                      Bọc ROM trong 1 lớp zip nữa trước khi upload
                    </label>
                  </div>
                )}

                {/* Parent/BIOS ROM upload (arcade only) */}
                {system === 'arcade' && (
                  <div>
                    <p className="mb-1 font-mono text-xs uppercase tracking-widest text-fg/60">
                      ROM cha / BIOS (arcade)
                    </p>
                    <p className="mb-2 text-xs text-fg/60">
                      Một số game cần file ROM cha riêng: PGM → <span className="font-mono text-fg">pgm.zip</span>,
                      Neo Geo → <span className="font-mono text-fg">neogeo.zip</span>. Upload file đó vào đây <strong>trước</strong> khi chọn ROM game — BIOS sẽ được tự gộp vào file game khi chạy. Tên file kiểu <span className="font-mono text-fg">orlegend_2.zip</span> / <span className="font-mono text-fg">orlegend (1).zip</span> cũng được tự sửa về <span className="font-mono text-fg">orlegend.zip</span>.
                    </p>
                    {biosName ? (
                      <div className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3">
                        <span className="font-mono text-xs text-fg truncate">{biosName}</span>
                        <button
                          onClick={() => {
                            setBiosFile(null)
                            setBiosName(null)
                          }}
                          className="text-xs text-fg/60 transition-colors hover:text-fg"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background px-4 py-3 text-sm text-fg/60 transition-colors hover:border-accent/40 hover:text-fg">
                        📁 Chọn file BIOS (.zip)
                        <input
                          type="file"
                          accept=".zip"
                          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleBiosFile(f) }}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                )}

              </div>
            ) : romUrl && isSmartTV() && !tvReady ? (
              /* TV gesture screen — shown instead of the emulator until user
                 provides the click that unlocks AudioContext */
              <div className="flex flex-col items-center justify-center gap-6 rounded-xl border border-border bg-surface p-16 text-center">
                <p className="font-mono text-xs uppercase tracking-widest text-fg/60">
                  {SYSTEMS.find((s) => s.value === system)?.label}
                </p>
                <p className="text-lg font-medium text-fg">{romName}</p>
                <button
                  onClick={() => void startOnTV()}
                  className="rounded-2xl border border-accent/40 bg-accent px-12 py-5 text-2xl font-bold text-white transition-colors hover:bg-accent/80 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-surface"
                >
                  ▶ BẮT ĐẦU
                </button>
                <p className="text-xs text-fg/60">
                  Bấm <strong>OK</strong> trên remote để bắt đầu tải game
                </p>
              </div>
            ) : (
              <div
                ref={screenRef}
                // EmulatorJS renders its own always-dark control skin — it
                // isn't aware of the app's light/dark toggle, so force this
                // subtree back to a dark color-scheme regardless of the
                // page theme (otherwise light mode can flip default
                // colors inside its menu/buttons to something unreadable).
                style={{ colorScheme: 'dark' }}
                className={`group flex flex-col overflow-hidden rounded-xl border border-border bg-black ${
                  fakeFullscreen ? 'fixed inset-0 z-[9999] rounded-none border-0' : ''
                }`}
              >
                <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2">
                  <span className="font-mono text-xs text-fg/60 truncate max-w-xs">{romName}</span>
                  <div className="flex shrink-0 items-center gap-3">
                    {runtimeError ? (
                      <span className="flex items-center gap-1.5 font-mono text-xs text-red-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                        Lỗi tải EmulatorJS runtime
                      </span>
                    ) : gameReady ? (
                      <span className="flex items-center gap-1.5 font-mono text-xs text-green-400">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" />
                        Running
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 font-mono text-xs text-amber-400">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                        Loading...
                      </span>
                    )}
                    {runtimeError && (
                      <button
                        onClick={retryLoad}
                        className="text-xs text-accent-soft transition-colors hover:text-fg"
                      >
                        ↻ Thử lại
                      </button>
                    )}
                    {gameReady && (
                      <>
                        {saveMsg && (
                          <span className={`font-mono text-xs ${saveMsg.ok ? 'text-green-400' : 'text-red-400'}`}>
                            {saveMsg.text}
                          </span>
                        )}
                        <button
                          onClick={handleSaveState}
                          title="Save state — lưu tiến độ vào bộ nhớ trình duyệt"
                          className="text-xs text-fg/60 transition-colors hover:text-fg"
                        >
                          💾 Save
                        </button>
                        <button
                          onClick={handleLoadState}
                          disabled={!hasSave}
                          title={hasSave ? 'Load state — tải lại tiến độ đã lưu' : 'Chưa có save'}
                          className="text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 text-fg/60 hover:text-fg"
                        >
                          📂 Load
                        </button>
                      </>
                    )}
                    {fakeFullscreen ? (
                      <button
                        onClick={exitFakeFullscreen}
                        title="Thoát toàn màn hình"
                        className="text-xs text-fg/60 transition-colors hover:text-fg"
                      >
                        ✕ Thoát toàn màn hình
                      </button>
                    ) : gameReady && (
                      <button
                        onClick={requestFullscreen}
                        title="Toàn màn hình"
                        className="text-xs text-fg/60 transition-colors hover:text-fg"
                      >
                        ⛶ Fullscreen
                      </button>
                    )}
                    {system === 'arcade' && gameReady && (
                      <button
                        onClick={() => setShowArcadeOverlay(v => !v)}
                        title={showArcadeOverlay ? 'Tắt nút arcade' : 'Hiện nút arcade'}
                        className={`text-xs transition-colors ${showArcadeOverlay ? 'text-accent-soft' : 'text-fg/60 hover:text-fg'}`}
                      >
                        🕹️ Nút
                      </button>
                    )}
                    <button
                      onClick={() => { setShowRomSwap((v) => !v); setUrlError(null) }}
                      className={`text-xs transition-colors ${showRomSwap ? 'text-accent-soft' : 'text-fg/60 hover:text-fg'}`}
                    >
                      🔗 Đổi ROM
                    </button>
                    <button
                      onClick={resetRom}
                      className="text-xs text-fg/60 transition-colors hover:text-fg"
                    >
                      ✕ Reset
                    </button>
                  </div>
                </div>

                {gameReady && (system === 'arcade' || system === 'n64') && isIOS() && (
                  <p className="border-b border-border bg-amber-500/5 px-4 py-2 text-xs text-amber-300">
                    ⚠️ Nếu màn hình đen dù báo &quot;Running&quot;: Safari trên iPhone/iPad
                    giới hạn RAM quá thấp cho core {system === 'arcade' ? 'Arcade' : 'N64'} này.
                    Đổi ROM sang NES/SNES/GBA/Game Boy để chơi được trên iPhone.
                  </p>
                )}
                {!gameReady && !runtimeError && isSmartTV() && (
                  <p className="border-b border-border bg-blue-500/5 px-4 py-2 text-xs text-blue-300">
                    📺 Smart TV: đang tải WASM core, có thể mất 30–60 giây...
                  </p>
                )}

                {/* ── Inline ROM swap panel (Player 1) ─────────────── */}
                {showRomSwap && (
                  <div className="border-b border-border bg-surface/80 px-4 py-3 space-y-2">
                    <p className="font-mono text-xs text-fg/60">Dán URL ROM mới để đổi game ngay</p>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={romUrlInput}
                        onChange={(e) => setRomUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !urlLoading)
                            void handleRomUrlImport(() => setShowRomSwap(false))
                        }}
                        placeholder="https://example.com/game.nes"
                        aria-label="Link file game"
                        className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-fg outline-none placeholder:text-fg/50 focus:border-accent/40"
                      />
                      <button
                        onClick={() => void handleRomUrlImport(() => setShowRomSwap(false))}
                        disabled={urlLoading || !romUrlInput.trim()}
                        className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-4 py-2 text-xs font-medium text-accent-soft transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {urlLoading ? 'Đang tải...' : 'Tải ROM'}
                      </button>
                    </div>
                    {urlError && <p className="text-xs text-red-400">{urlError}</p>}
                    <p className="text-xs text-fg/60">
                      Chỉ hoạt động nếu server ROM cho phép CORS. Nếu lỗi thì tải file về máy → dùng nút &quot;✕ Reset&quot; → upload thủ công.
                    </p>
                  </div>
                )}

                {runtimeError && (
                  <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
                    <span className="text-3xl">⚠️</span>
                    <p className="text-sm text-fg">Không tải được EmulatorJS runtime.</p>
                    <p className="max-w-sm text-xs text-fg/60">
                      Thường do CDN emulatorjs.org chập chờn, trình chặn quảng cáo (ad blocker)
                      chặn script, hoặc mạng chặn. Thử tắt ad blocker rồi bấm &quot;↻ Thử lại&quot;,
                      hoặc đổi mạng/wifi khác.
                    </p>
                    {runtimeErrorMsg && (
                      <p className="max-w-sm break-words rounded-lg border border-border bg-background px-3 py-2 font-mono text-[11px] text-fg/60">
                        {runtimeErrorMsg}
                      </p>
                    )}
                  </div>
                )}
                {/* EJS mounts here — do NOT conditionally render this div */}
                <div
                  id="ejs-mount"
                  className={`w-full min-h-[400px] group-[:fullscreen]:min-h-0 group-[:fullscreen]:flex-1 ${
                    fakeFullscreen ? 'min-h-0 flex-1' : ''
                  } ${runtimeError ? 'hidden' : ''}`}
                />

                {/* ── Arcade on-screen controls ─────────────────────── */}
                {system === 'arcade' && gameReady && !runtimeError && (
                  <button
                    onClick={() => setShowArcadeOverlay(v => !v)}
                    className="shrink-0 flex w-full items-center justify-center gap-1.5 border-t border-border bg-black/95 py-1.5 font-mono text-[10px] text-zinc-500 transition-colors hover:text-zinc-300 select-none"
                  >
                    {showArcadeOverlay ? '▼ Ẩn nút' : '▲ Hiện nút'}
                  </button>
                )}
                {system === 'arcade' && gameReady && showArcadeOverlay && !runtimeError && (
                  <div
                    className="shrink-0 bg-black/95 px-3 py-2.5 select-none"
                    style={{ touchAction: 'none' }}
                  >
                    <div className="flex items-center justify-between gap-2">

                      {/* Joystick */}
                      <ArcadeJoystick simulate={(btn, val) => ejsRef.current?.simulateInput(0, btn, val)} />

                      {/* Attack + system buttons */}
                      <div className="flex flex-col gap-1">
                        {/* Column combos — top row: press both buttons in same column simultaneously */}
                        <div className="flex gap-1">
                          {(
                            [
                              { label: 'L', btns: [1, 0],   cls: 'bg-amber-600/80 border-amber-500/60' },
                              { label: 'M', btns: [9, 8],   cls: 'bg-amber-700/80 border-amber-600/60' },
                              { label: 'H', btns: [10, 11], cls: 'bg-amber-800/80 border-amber-700/60' },
                            ] as { label: string; btns: number[]; cls: string }[]
                          ).map(btn => (
                            <button
                              key={btn.label}
                              {...arcadeBtnProps(btn.btns)}
                              className={`flex h-7 w-12 items-center justify-center rounded-md border font-mono text-[10px] font-bold text-white active:brightness-125 ${btn.cls}`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                        {/* Punch row + row combo (3P) */}
                        <div className="flex gap-1">
                          {(
                            [
                              { label: 'LP', btns: [1],        cls: 'bg-blue-600/80   border-blue-500/60'    },
                              { label: 'MP', btns: [9],        cls: 'bg-blue-700/80   border-blue-600/60'    },
                              { label: 'HP', btns: [10],       cls: 'bg-blue-900/80   border-blue-800/60'    },
                              { label: '3P', btns: [1, 9, 10], cls: 'bg-violet-700/80 border-violet-500/60'  },
                            ] as { label: string; btns: number[]; cls: string }[]
                          ).map(btn => (
                            <button
                              key={btn.label}
                              {...arcadeBtnProps(btn.btns)}
                              className={`flex h-10 w-12 items-center justify-center rounded-lg border font-mono text-xs font-bold text-white active:brightness-125 ${btn.cls}`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                        {/* Kick row + row combo (3K) */}
                        <div className="flex gap-1">
                          {(
                            [
                              { label: 'LK', btns: [0],        cls: 'bg-red-600/80    border-red-500/60'    },
                              { label: 'MK', btns: [8],        cls: 'bg-red-700/80    border-red-600/60'    },
                              { label: 'HK', btns: [11],       cls: 'bg-red-900/80    border-red-800/60'    },
                              { label: '3K', btns: [0, 8, 11], cls: 'bg-orange-700/80 border-orange-500/60' },
                            ] as { label: string; btns: number[]; cls: string }[]
                          ).map(btn => (
                            <button
                              key={btn.label}
                              {...arcadeBtnProps(btn.btns)}
                              className={`flex h-10 w-12 items-center justify-center rounded-lg border font-mono text-xs font-bold text-white active:brightness-125 ${btn.cls}`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                        {/* System */}
                        <div className="flex gap-1">
                          {(
                            [
                              { label: 'COIN',  btns: [2] },
                              { label: 'START', btns: [3] },
                            ] as { label: string; btns: number[] }[]
                          ).map(btn => (
                            <button
                              key={btn.label}
                              {...arcadeBtnProps(btn.btns)}
                              className="flex h-7 w-[49px] items-center justify-center rounded-full border border-border/60 bg-zinc-800/80 font-mono text-[9px] text-fg/60 active:bg-accent/30"
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>

                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── RIGHT: Room + Players ── */}
          <div className="flex flex-col gap-4">
            {/* QR + room code */}
            <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
              <div>
                <p className="font-mono text-xs text-fg/60">Room code</p>
                <p className="font-mono text-2xl font-bold tracking-widest text-accent-soft">{roomId}</p>
              </div>
              {controllerUrl && (
                <div className="flex flex-col items-center gap-2">
                  <div className="overflow-hidden rounded-xl bg-white p-2.5">
                    <QRCodeSVG value={controllerUrl} size={150} title="Mã QR mở tay cầm trên điện thoại" bgColor="#FFFFFF" fgColor="#08080E" />
                  </div>
                  <p className="text-center font-mono text-xs text-fg/60">
                    Điện thoại scan QR để join làm controller
                  </p>
                  <a
                    href={controllerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="-my-2 inline-flex min-h-[40px] items-center break-all text-center font-mono text-xs text-accent-soft underline underline-offset-2 transition-colors hover:text-fg"
                  >
                    Mở controller →
                  </a>
                </div>
              )}

              {/* Manual code entry — jump into the controller without scanning */}
              <div className="flex items-center gap-2 pt-1">
                <div className="h-px flex-1 bg-border" />
                <span className="font-mono text-xs text-fg/60">hoặc nhập mã</span>
                <div className="h-px flex-1 bg-border" />
              </div>
              <div className="flex gap-2">
                <input
                  value={manualRoomCode}
                  onChange={(e) => setManualRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && manualRoomCode.length >= 4)
                      window.open(`${window.location.origin}/tools/game-controller?room=${manualRoomCode}`, '_blank')
                  }}
                  placeholder="Mã phòng"
                  aria-label="Mã phòng"
                  className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-center font-mono text-sm tracking-widest text-fg outline-none placeholder:text-fg/50 focus:border-accent"
                />
                <button
                  onClick={() => manualRoomCode.length >= 4 && window.open(`${window.location.origin}/tools/game-controller?room=${manualRoomCode}`, '_blank')}
                  disabled={manualRoomCode.length < 4}
                  className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs font-medium text-accent-soft transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Vào controller
                </button>
              </div>
            </div>

            {/* Player slots */}
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="mb-3 font-mono text-xs uppercase tracking-widest text-fg/60">
                Controllers — {players.filter((p) => p.connected).length}/4
              </p>
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: 4 }, (_, i) => {
                  const player = players.find((p) => p.playerIndex === i && p.connected)
                  const btns   = player
                    ? Object.entries(playerInputs[player.peerId] ?? {})
                        .filter(([, v]) => v)
                        .map(([k]) => KEY_LABEL[k] ?? k)
                    : []
                  return (
                    <div
                      key={i}
                      className={`group relative rounded-xl border p-2.5 text-center transition-all ${player ? BADGE_CLS[i] : 'border-dashed border-border bg-background text-fg/60'}`}
                    >
                      {player && (
                        <button
                          onClick={() => kickPlayer(player.peerId)}
                          title="Kick — ngắt kết nối player này"
                          aria-label={`Kick P${i + 1}`}
                          className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background text-xs text-fg/60 hover:border-red-500 hover:text-red-400"
                        >
                          ✕
                        </button>
                      )}
                      <div className="flex items-center justify-center gap-1">
                        <span className={`h-2 w-2 rounded-full ${player ? DOT_CLS[i] : 'bg-muted/30'}`} />
                        <span className="text-xs font-bold">P{i + 1}</span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-xs">
                        {player ? (btns.length ? btns.join('+') : '●') : '—'}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>


            {/* Multiplayer tips */}
            <div className="rounded-xl border border-border/50 bg-surface/60 p-3 space-y-1.5 text-xs text-fg/60">
              <p className="font-medium text-fg">Multiplayer</p>
              <p>→ Tối đa 4 người chơi. Mỗi người scan QR từ điện thoại riêng.</p>
              <p>→ P1 = người join đầu tiên. P2, P3, P4 = lần lượt tiếp theo.</p>
              <p>→ NES/SNES: chọn layout &quot;— Player 1&quot; / &quot;— Player 2&quot; đúng thứ tự join.</p>
              <p>→ Arcade: chọn layout &quot;Arcade Fighter — Player 1/2/3/4&quot; đủ 6 nút đấm/đá + combo 3P/3K.</p>
              <p>→ Game phải hỗ trợ multiplayer (không phải game nào cũng có).</p>
            </div>

            {/* Cache cleanup */}
            <div className="rounded-xl border border-border/50 bg-surface/60 p-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-fg">Dọn cache game</p>
                  <p className="text-xs text-fg/60">Xóa file core/WASM, save state, localStorage — dùng sau khi chơi xong để giải phóng bộ nhớ</p>
                </div>
                <button
                  onClick={() => void cleanCache()}
                  disabled={cacheStatus !== 'idle'}
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed ${
                    cacheStatus === 'done'     ? 'border-green-500/40 bg-green-500/10 text-green-400' :
                    cacheStatus === 'error'    ? 'border-red-500/40   bg-red-500/10   text-red-400'   :
                    cacheStatus === 'cleaning' ? 'border-border bg-background text-fg/60'              :
                    'border-border bg-background text-fg/60 hover:border-accent/40 hover:text-fg'
                  }`}
                >
                  {cacheStatus === 'cleaning' ? 'Đang xóa...' :
                   cacheStatus === 'done'     ? '✓ Đã xóa'    :
                   cacheStatus === 'error'    ? '✕ Lỗi'       :
                   '🗑 Dọn cache'}
                </button>
              </div>
            </div>

            {/* Admin */}
            <Link
              href="/tools/emulator/admin"
              className="flex items-center justify-center gap-2 rounded-xl border border-border/50 bg-surface/60 px-3 py-2 text-xs text-fg/60 transition-colors hover:border-accent/40 hover:text-fg"
            >
              🛠️ Quản lý ROM (Admin)
            </Link>
          </div>
        </div>
      </div>

      {/* ── ROM library popup — opens on demand, loads/searches on open ── */}
      {showLibrary && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-[10vh] backdrop-blur-sm"
          onClick={() => setShowLibrary(false)}
        >
          <div
            className="flex max-h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface/95 shadow-2xl shadow-black/60 backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
              <svg className="shrink-0 text-fg/60" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
              </svg>
              <input
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder={`Tìm game — ${SYSTEMS.find((s) => s.value === system)?.label}`}
                className="flex-1 bg-transparent font-sans text-sm text-fg placeholder-muted outline-none"
              />
              <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-fg/60">esc</kbd>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {libraryLoading ? (
                <p className="px-2 py-8 text-center text-xs text-fg/60">Đang tải danh sách...</p>
              ) : libraryError ? (
                <p className="px-2 py-8 text-center text-xs text-red-400">{libraryError}</p>
              ) : filteredLibraryRoms.length === 0 ? (
                <p className="px-2 py-8 text-center text-xs text-fg/60">
                  {libraryRoms.length === 0 ? 'Chưa có ROM nào cho hệ máy này.' : 'Không tìm thấy game phù hợp.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {filteredLibraryRoms.map((rom) => (
                    <div key={rom.id} className="flex items-center gap-3 rounded-lg border border-border bg-background p-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface text-fg/60">
                        {rom.cover_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={rom.cover_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-sm">🕹️</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-fg">{rom.name}</p>
                        <p className="font-mono text-xs text-fg/60">{formatBytes(rom.bytes)}</p>
                      </div>
                      <button
                        onClick={() => void loadRomFromLibrary(rom)}
                        className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent-soft transition-colors hover:bg-accent/20"
                      >
                        ▶ Chơi
                      </button>
                      <button
                        onClick={() => copyRomUrl(rom)}
                        title="Copy link ROM để dán vào điện thoại controller"
                        className="shrink-0 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-fg/60 transition-colors hover:text-fg"
                      >
                        {copiedRomId === rom.id ? '✓ Đã copy' : '🔗 Copy'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </>
    </ToolShell>
  )
}

export default function EmulatorPage() {
  return <EmulatorHost />
}
