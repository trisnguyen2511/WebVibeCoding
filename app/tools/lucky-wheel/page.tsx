'use client'
import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { Teams } from '@/components/lucky-wheel/teams'
import { Chip, FOCUS, QUIET, SECONDARY, Switch } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import {
  LONG_SHARE_LENGTH, MAX_DRAW, MAX_HISTORY, MAX_ITEMS, MAX_ITEM_LENGTH,
  decodeShare, drawMany, encodeShare, fitText, formatOdds, landOnSlice, odds, parseEntry, parseList, prizeName, sanitizeWheel, sliceAt,
  type Entry,
} from '@/lib/lucky-wheel'
import { randomInt } from '@/lib/password'

// ------- palette -------
const SEG_COLORS = [
  '#7C3AED', '#2563EB', '#059669', '#D97706',
  '#DC2626', '#0891B2', '#9333EA', '#16A34A',
  '#EA580C', '#4F46E5', '#DB2777', '#0D9488',
]

/** No two neighbours share a colour, also where the last slice meets the first. */
const segColor = (i: number, n: number) => SEG_COLORS[n > 1 && i === n - 1 && i % SEG_COLORS.length === 0 ? 5 : i % SEG_COLORS.length]

const WHEEL_SIZE = 340
const LS_KEY = 'wv-lucky-wheel'
/** "#w=<code>" in the address carries a list from a friend. */
const SHARE_PARAM = 'w'
const STEP = `h-11 w-11 shrink-0 rounded-xl border border-border bg-background text-lg text-fg/80 transition-colors hover:border-accent/50 hover:text-fg disabled:opacity-30 ${FOCUS}`

// ------- speed levels -------
// slide: 0–1, controls how much sinusoidal easing blends in.
// sine ease keeps speed uniform longer → "gliding on ice" sensation.
// Higher suspense = higher slide = smoother, more hypnotic deceleration.
const SPEED_LEVELS = [
  {
    label:    'Tà tà',
    icon:     '🐢',
    timeHint: '~2–3 giây',
    desc:     'Vài vòng rồi dừng ngay — hợp khi cần quyết định nhanh',
    minSpins: 2,   maxSpins: 3,
    minDur:   2000, maxDur:  3000,
    easePow:  3,   slide: 0,
    activeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400 [[data-theme=light]_&]:text-emerald-700',
    barClass:    'bg-emerald-500',
  },
  {
    label:    'Bình thường',
    icon:     '🎯',
    timeHint: '~4–5 giây',
    desc:     'Cân bằng giữa tốc độ và cảm giác — lựa chọn mặc định',
    minSpins: 5,   maxSpins: 7,
    minDur:   3500, maxDur:  5000,
    easePow:  4,   slide: 0.15,
    activeClass: 'border-blue-500/40 bg-blue-500/10 text-blue-400 [[data-theme=light]_&]:text-blue-700',
    barClass:    'bg-blue-500',
  },
  {
    label:    'Hồi hộp',
    icon:     '😬',
    timeHint: '~6–8 giây',
    desc:     'Nhiều vòng hơn, khó đoán hơn — bắt đầu có cảm giác hồi hộp',
    minSpins: 8,   maxSpins: 12,
    minDur:   6000, maxDur:  8000,
    easePow:  5,   slide: 0.35,
    activeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-400 [[data-theme=light]_&]:text-amber-700',
    barClass:    'bg-amber-500',
  },
  {
    label:    'Nín thở',
    icon:     '😰',
    timeHint: '~10–13 giây',
    desc:     'Rất nhiều vòng, giảm tốc siêu chậm — tim đập mạnh khi gần dừng',
    minSpins: 15,  maxSpins: 20,
    minDur:   10000, maxDur: 13000,
    easePow:  6,   slide: 0.55,
    activeClass: 'border-red-500/40 bg-red-500/10 text-red-400 [[data-theme=light]_&]:text-red-700',
    barClass:    'bg-red-500',
  },
  {
    label:    'Cực căng',
    icon:     '🌀',
    timeHint: '~15–18 giây',
    desc:     '⚠️ ~30 vòng, tốc độ giảm cực chậm — không dành cho người yếu tim!',
    minSpins: 28,  maxSpins: 36,
    minDur:   15000, maxDur: 18000,
    easePow:  8,   slide: 0.72,
    activeClass: 'border-accent/40 bg-accent/10 text-accent-soft',
    barClass:    'bg-accent',
  },
] as const

// ------- presets -------
const PRESETS = [
  { label: 'Có / Không',      options: ['Có ✅', 'Không ❌', 'Có thể 🤔', 'Hỏi lại 🔄'] },
  { label: 'Ăn gì?',          options: ['Phở 🍜', 'Cơm tấm 🍚', 'Bún bò 🥣', 'Bánh mì 🥖', 'Sushi 🍣', 'Pizza 🍕', 'Burger 🍔', 'Gà rán 🍗'] },
  { label: 'Xúc xắc 🎲',     options: ['1', '2', '3', '4', '5', '6'] },
  { label: 'Truth / Dare',    options: ['Truth 💬', 'Dare 🎯', 'Truth 💬', 'Dare 🎯', 'Skip ⏭️', '2× Dare 🔥'] },
  { label: 'Ngày trong tuần', options: ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'] },
  { label: 'Nhóm làm việc',   options: ['Team A 🔵', 'Team B 🔴', 'Team C 🟢', 'Team D 🟡'] },
  { label: 'Tự đặt',          options: ['Lựa chọn 1', 'Lựa chọn 2', 'Lựa chọn 3', 'Lựa chọn 4'] },
]

// ------- wheel painter -------
function paintWheel(canvas: HTMLCanvasElement, items: Entry[], rotDeg: number) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const cx  = WHEEL_SIZE / 2
  const cy  = WHEEL_SIZE / 2
  const R   = WHEEL_SIZE / 2 - 8
  const n   = items.length
  const total = items.reduce((a, e) => a + e.weight, 0) || 1
  const rot = (rotDeg * Math.PI) / 180

  // Sharp on retina screens and when shown large: draw at device pixels, keep coordinates in wheel units.
  const dpr = canvas.width / WHEEL_SIZE
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE)

  // Glow ring
  ctx.save()
  ctx.shadowColor = 'rgba(124,58,237,0.38)'
  ctx.shadowBlur  = 20
  ctx.beginPath()
  ctx.arc(cx, cy, R + 1, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(124,58,237,0.22)'
  ctx.lineWidth   = 3
  ctx.stroke()
  ctx.restore()

  // Labels run along the radius, so length is limited by the radius and height by the slice at the rim end.
  const maxWidth = R - 20 - 22

  let a0 = rot - Math.PI / 2
  for (let i = 0; i < n; i++) {
    // A slice is as wide as its share of the draw.
    const seg = (items[i].weight / total) * Math.PI * 2
    const a1  = a0 + seg
    const mid = a0 + seg / 2

    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, R, a0, a1)
    ctx.closePath()
    ctx.fillStyle   = segColor(i, n)
    ctx.fill()
    ctx.strokeStyle = 'rgba(8,8,14,0.7)'
    ctx.lineWidth   = n > 30 ? 0.5 : 1.5
    ctx.stroke()
    a0 = a1

    // Only draw label if segment is large enough to be readable
    const fontSize = Math.min(15, seg * R * 0.6)
    if (fontSize >= 10.1) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(mid)
      ctx.textAlign    = 'right'
      ctx.textBaseline = 'middle'
      // Shrink a long label a little before cutting it.
      let size = fontSize
      const font = () => { ctx.font = `bold ${size}px Inter, system-ui, sans-serif` }
      font()
      while (size > 10 && ctx.measureText(items[i].label).width > maxWidth) { size -= 1; font() }
      ctx.fillStyle    = '#fff'
      ctx.shadowColor  = 'rgba(0,0,0,0.6)'
      ctx.shadowBlur   = 3
      ctx.fillText(fitText(items[i].label, maxWidth, (t) => ctx.measureText(t).width), R - 12, 0)
      ctx.restore()
    }
  }

  // Hub
  const hub = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 20)
  hub.addColorStop(0, '#A78BFA')
  hub.addColorStop(1, '#4C1D95')
  ctx.beginPath()
  ctx.arc(cx, cy, 20, 0, Math.PI * 2)
  ctx.fillStyle   = hub
  ctx.fill()
  ctx.strokeStyle = '#08080E'
  ctx.lineWidth   = 2.5
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx - 5, cy - 5, 5, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fill()
}

// ------- page -------
type Mode = 'spin' | 'teams'

export default function LuckyWheelPage() {
  const canvasRef  = useRef<HTMLCanvasElement>(null)
  const stageRef   = useRef<HTMLDivElement>(null)
  const audioRef   = useRef<AudioContext | null>(null)
  const animRef    = useRef<number | null>(null)
  const rotRef     = useRef(0)
  const lastSegRef = useRef(-1)
  const mutedRef   = useRef(false)
  const opened     = useRef<string[] | null | undefined>(undefined)

  const [mode,            setMode]            = useState<Mode>('spin')
  const [items,           setItems]           = useState(PRESETS[0].options)
  const [spinning,        setSpinning]        = useState(false)
  /** Winners of the last spin in the order drawn, and how many of them are on screen yet. */
  const [result,          setResult]          = useState<string[] | null>(null)
  const [shown,           setShown]           = useState(0)
  const [history,         setHistory]         = useState<string[]>([])
  const [editMode,        setEditMode]        = useState(false)
  const [pasteMode,       setPasteMode]       = useState(false)
  const [newItem,         setNewItem]         = useState('')
  const [bulkText,        setBulkText]        = useState('')
  const [activePreset,    setActivePreset]    = useState(0)
  const [speedIdx,        setSpeedIdx]        = useState(1)
  const [removeAfterSpin, setRemoveAfterSpin] = useState(false)
  const [winnerRemoved,   setWinnerRemoved]   = useState(false)
  const [drawCount,       setDrawCount]       = useState(1)
  const [ranked,          setRanked]          = useState(false)
  const [muted,           setMuted]           = useState(false)
  const [big,             setBig]             = useState(false)
  /**
   * Set when the list came from a link. `previous` is the person's own list: it stays in storage, untouched,
   * until they choose to keep the new one. Null when there was nothing of theirs to protect.
   */
  const [fromLink,        setFromLink]        = useState<{ previous: string[] | null; preset: number } | null>(null)

  const [ready,           setReady]           = useState(false)

  const linkCopy   = useCopyToClipboard()
  const resultCopy = useCopyToClipboard()

  const parsedBulk = useMemo(() => parseList(bulkText), [bulkText])
  const entries    = useMemo(() => items.map(parseEntry), [items])
  const chances    = useMemo(() => odds(entries.map((e) => e.weight)), [entries])
  const names      = useMemo(() => entries.map((e) => e.label).filter(Boolean), [entries])
  const weighted   = entries.some((e) => e.weight > 1)
  const shareCode  = useMemo(() => encodeShare(items.map((v) => v.trim()).filter(Boolean)), [items])
  const drawing    = Math.max(1, Math.min(drawCount, MAX_DRAW, items.length))

  useEffect(() => { mutedRef.current = muted }, [muted])
  const itemsRef = useRef(items)
  const presetRef = useRef(activePreset)
  useEffect(() => { itemsRef.current = items; presetRef.current = activePreset }, [items, activePreset])

  /** Takes a list out of the address, then clears it so a reload doesn't bring the list back over later edits. */
  const readLink = useCallback((): string[] | null => {
    const hash = window.location.hash.replace(/^#/, '')
    if (!hash.startsWith(`${SHARE_PARAM}=`)) return null
    const shared = decodeShare(hash.slice(SHARE_PARAM.length + 1))
    try { window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search) } catch { /* keep the address as it is */ }
    return shared
  }, [])

  // The list, options and history survive a reload. A list in the link wins, and the saved one can be brought back.
  useEffect(() => {
    let mine = PRESETS[0].options
    let preset = 0
    let own = false
    try {
      const saved = sanitizeWheel(JSON.parse(localStorage.getItem(LS_KEY) ?? 'null'), PRESETS.length, SPEED_LEVELS.length)
      if (saved) {
        mine = saved.items; preset = saved.preset; own = true
        setItems(saved.items); setActivePreset(saved.preset); setSpeedIdx(saved.speed)
        setRemoveAfterSpin(saved.removeWinner); setHistory(saved.history)
        setMuted(saved.muted); setDrawCount(saved.draw); setRanked(saved.ranked)
      }
    } catch { /* unreadable — start with the first preset */ }
    // Read once: the address is cleared by the read, and React runs this effect twice while developing.
    if (opened.current === undefined) opened.current = readLink()
    const shared = opened.current
    if (shared && shared.join('\n') !== mine.join('\n')) {
      setItems(shared); setActivePreset(-1); setFromLink({ previous: own ? mine : null, preset })
    }
    setReady(true)
  }, [readLink])

  // A link pasted into the address bar while the page is open.
  useEffect(() => {
    const onHash = () => {
      const shared = readLink()
      if (!shared || animRef.current !== null) return
      const mine = { previous: itemsRef.current, preset: presetRef.current }
      setFromLink((f) => (f?.previous ? f : mine))
      setItems(shared); setActivePreset(-1); setResult(null); setEditMode(false); rotRef.current = 0
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [readLink])

  useEffect(() => {
    if (!ready) return
    // A friend's list is only tried out: the person's own stays saved until they say to keep the new one.
    const own = fromLink?.previous
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        items: own ?? items, preset: own ? fromLink.preset : activePreset,
        speed: speedIdx, removeWinner: removeAfterSpin, history, muted, draw: drawCount, ranked,
      }))
    } catch { /* storage full or blocked */ }
  }, [ready, items, activePreset, fromLink, speedIdx, removeAfterSpin, history, muted, drawCount, ranked])

  // audio — the context is only made inside a tap (spin), so nothing plays before the person has touched the page
  const getAudio = useCallback((): AudioContext | null => {
    try {
      if (!audioRef.current)
        audioRef.current = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      return audioRef.current
    } catch { return null }
  }, [])

  const beep = useCallback((freq: number, gain: number, length: number, delay = 0) => {
    if (mutedRef.current) return
    const ac = audioRef.current
    if (!ac) return
    try {
      const o = ac.createOscillator(); const g = ac.createGain()
      o.connect(g); g.connect(ac.destination)
      o.frequency.value = freq
      g.gain.setValueAtTime(gain, ac.currentTime + delay)
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + delay + length)
      o.start(ac.currentTime + delay); o.stop(ac.currentTime + delay + length)
    } catch { /* ignore */ }
  }, [])

  const playTick = useCallback(() => beep(550 + Math.random() * 250, 0.07, 0.04), [beep])
  const playName = useCallback(() => beep(880, 0.08, 0.12), [beep])
  const playWin  = useCallback(() => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.1, 0.22, i * 0.13)), [beep])

  // draw — the canvas holds as many pixels as it shows, so the big wheel stays sharp
  const draw = useCallback((rot: number, list: Entry[] = entries) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const shownAt = canvas.clientWidth || WHEEL_SIZE
    const px = Math.min(2400, Math.round(shownAt * Math.min(window.devicePixelRatio || 1, 3)))
    if (canvas.width !== px) { canvas.width = px; canvas.height = px }
    paintWheel(canvas, list, rot)
  }, [entries])

  const drawRef = useRef(draw)
  useEffect(() => { drawRef.current = draw; draw(rotRef.current) }, [draw])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => { if (animRef.current === null) drawRef.current(rotRef.current) })
    watch.observe(canvas)
    return () => watch.disconnect()
  }, [])

  // spin
  const spin = useCallback(() => {
    // An open editor may hold blanked-out items; the wheel spins on what is left and the editor closes.
    const list = items.map((v) => v.trim()).filter(Boolean)
    if (spinning || list.length < 2) return
    const parsed  = list.map(parseEntry)
    const weights = parsed.map((e) => e.weight)
    setItems(list)
    setEditMode(false)
    setPasteMode(false)
    setResult(null)
    setShown(0)
    setSpinning(true)
    lastSegRef.current = sliceAt(rotRef.current, weights)
    if (!mutedRef.current) void getAudio()?.resume()

    const { minSpins, maxSpins, minDur, maxDur, easePow, slide } = SPEED_LEVELS[speedIdx]
    const turns    = minSpins + randomInt(maxSpins - minSpins + 1)
    const startRot = rotRef.current
    // Who wins is settled here, by the browser's secure random source; the wheel then turns to the first winner.
    const winners  = drawMany(weights, Math.max(1, Math.min(drawCount, MAX_DRAW, list.length)), randomInt)
    const idx      = winners[0]
    const endRot   = landOnSlice(idx, weights, startRot, turns, Math.random())
    const calm     = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dur      = calm ? 600 : minDur + Math.random() * (maxDur - minDur)
    const t0       = performance.now()
    // Blend polynomial ease-out with sine ease-out.
    // Sine maintains higher speed longer then glides smoothly to zero —
    // higher slide value = more "ice rink" deceleration.
    const ease = (t: number) => {
      const poly = 1 - Math.pow(1 - t, easePow)
      const sine = Math.sin((t * Math.PI) / 2)
      return poly * (1 - slide) + sine * slide
    }

    const frame = (now: number) => {
      const t   = Math.min((now - t0) / dur, 1)
      const cur = startRot + (endRot - startRot) * ease(t)
      rotRef.current = cur
      drawRef.current(cur, parsed)
      const under = sliceAt(cur, weights)
      if (under !== lastSegRef.current) { lastSegRef.current = under; playTick() }
      if (t < 1) {
        animRef.current = requestAnimationFrame(frame)
      } else {
        animRef.current = null
        setSpinning(false)
        const won = winners.map((i) => parsed[i].label)
        setResult(won)
        setShown(1)
        setHistory((h) => [...won, ...h].slice(0, MAX_HISTORY))
        // At least two stay on the wheel, or there would be nothing left to spin.
        const remove = removeAfterSpin && list.length - winners.length >= 2
        setWinnerRemoved(remove)
        if (remove) {
          setItems(list.filter((_, j) => !winners.includes(j)))
          rotRef.current = 0
        }
        if (won.length === 1) playWin(); else playName()
      }
    }
    animRef.current = requestAnimationFrame(frame)
  }, [spinning, items, speedIdx, drawCount, getAudio, playTick, playWin, playName, removeAfterSpin])

  useEffect(() => () => { if (animRef.current) cancelAnimationFrame(animRef.current) }, [])

  // Several winners come up one by one.
  const revealing = result !== null && shown < result.length
  useEffect(() => {
    if (!result || shown >= result.length) return
    const timer = setTimeout(() => {
      setShown(shown + 1)
      if (shown + 1 === result.length) playWin(); else playName()
    }, result.length > 5 ? 450 : 800)
    return () => clearTimeout(timer)
  }, [result, shown, playWin, playName])

  // ------- big screen -------
  const openBig = () => {
    setBig(true)
    // Real full screen where the browser has it (TV, laptop, Android); on iPhone the page itself fills the screen.
    try { void stageRef.current?.requestFullscreen?.().catch(() => undefined) } catch { /* not supported */ }
  }
  const closeBig = useCallback(() => {
    setBig(false)
    try { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) } catch { /* not supported */ }
  }, [])

  useEffect(() => {
    if (!big) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeBig() }
    const onChange = () => { if (!document.fullscreenElement) setBig(false) }
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onChange)
    }
  }, [big, closeBig])

  // item management
  const addItem = () => {
    const v = newItem.trim()
    if (!v || items.length >= MAX_ITEMS) return
    setItems((p) => [...p, v]); setNewItem(''); setResult(null)
  }

  const addBulk = () => {
    if (!parsedBulk.length) return
    setItems((p) => [...p, ...parsedBulk].slice(0, MAX_ITEMS))
    setBulkText(''); setResult(null)
  }

  const replaceBulk = () => {
    if (parsedBulk.length < 2) return
    setItems(parsedBulk.slice(0, MAX_ITEMS))
    setActivePreset(-1); setFromLink(null)
    setBulkText(''); setResult(null); rotRef.current = 0
  }

  const removeItem = (i: number) => {
    if (items.length <= 2) return
    setItems((p) => p.filter((_, j) => j !== i)); setResult(null)
  }

  const updateItem = (i: number, val: string) =>
    setItems((p) => p.map((o, j) => (j === i ? val : o)))

  // Leaving edit mode drops items that were blanked out.
  const finishEdit = () => {
    const kept = items.map((v) => v.trim()).filter(Boolean)
    setItems(kept.length >= 2 ? kept : [...kept, 'Lựa chọn 1', 'Lựa chọn 2'].slice(0, 2))
  }

  const deleteHistory = (i: number) =>
    setHistory((h) => h.filter((_, j) => j !== i))

  const loadPreset = (i: number) => {
    setActivePreset(i); setItems([...PRESETS[i].options]); setFromLink(null)
    setResult(null); setEditMode(false); setPasteMode(false)
    setBulkText(''); rotRef.current = 0
  }

  const undoLink = () => {
    if (!fromLink?.previous) return
    setItems(fromLink.previous); setActivePreset(fromLink.preset)
    setFromLink(null); setResult(null); setEditMode(false); rotRef.current = 0
  }

  const copyLink = () => {
    if (shareCode) void linkCopy.copy(`${window.location.origin}${window.location.pathname}#${SHARE_PARAM}=${shareCode}`)
  }

  const activeSpeed = SPEED_LEVELS[speedIdx]
  const place = (i: number) => (ranked ? prizeName(i) : `${i + 1}.`)
  const resultText = result ? (result.length === 1 ? result[0] : result.map((r, i) => `${place(i)}${ranked ? ':' : ''} ${r}`).join('\n')) : ''
  const spinLabel = spinning
    ? `⏳ Đang quay... (${activeSpeed.label})`
    : drawing > 1 ? `🎯 Bốc ${drawing} ${ranked ? 'giải' : 'mục'}` : '🎯 Quay ngay!'

  // Behind the big wheel nothing else may be reached by Tab or a screen reader.
  const rest = big ? 'hidden' : ''

  // ------- render -------
  return (
    <ToolShell
      name="Lucky Wheel"
      icon="🎡"
      description="Quay chọn một hay nhiều người, chia đội — tới 100 lựa chọn"
      hideHeader={big}
    >
      <div className="mx-auto max-w-4xl">
        {fromLink && (
          <div role="status" className={`mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm text-fg ${rest}`}>
            <span className="min-w-0 flex-1 basis-48">
              Đang dùng danh sách từ link bạn bè gửi (<span className="font-mono">{items.length}</span> mục).
              {fromLink.previous && ' Danh sách của bạn vẫn còn nguyên trên máy.'}
            </span>
            {fromLink.previous ? (
              <>
                <button type="button" onClick={() => setFromLink(null)} className={`${QUIET} -mx-1`}>Giữ danh sách mới</button>
                <button type="button" onClick={undoLink} disabled={spinning} className={`${QUIET} -mx-1 text-accent-soft`}>Về danh sách của tôi</button>
              </>
            ) : (
              <button type="button" onClick={() => setFromLink(null)} aria-label="Đóng thông báo" className={`${QUIET} -mx-1`}>✕</button>
            )}
          </div>
        )}

        <div className={`mb-4 ${rest}`}>
          <Switch label="Chế độ" value={mode} options={[['spin', '🎡 Vòng quay'], ['teams', '👥 Chia đội']]} onChange={(m) => { if (!spinning) setMode(m) }} />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,388px)_minmax(0,1fr)]">

          {/* ── Left: teams ── */}
          <div hidden={mode !== 'teams'}>
            <Teams names={names} colors={SEG_COLORS} />
          </div>

          {/* ── Left: wheel + controls ── */}
          <div hidden={mode !== 'spin'} className={mode === 'spin' ? 'flex min-w-0 flex-col items-center gap-4' : undefined}>

            {/* Stage: the part that fills the screen in big mode */}
            <div
              ref={stageRef}
              className={big
                ? 'fixed inset-0 z-50 flex flex-col items-center gap-4 overflow-y-auto bg-background p-4 pt-14 landscape:flex-row landscape:justify-center landscape:gap-8 landscape:pt-4'
                : 'flex w-full flex-col items-center gap-4'}
            >
              <div className={big ? 'absolute right-3 top-3 z-20 flex gap-1' : 'flex w-full items-center justify-between gap-2'}>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-pressed={!muted}
                  className={QUIET}
                >
                  {muted ? '🔇 Đang tắt tiếng' : '🔊 Có tiếng'}
                </button>
                {big ? (
                  <button type="button" onClick={closeBig} className={QUIET}>✕ Thoát</button>
                ) : (
                  <button type="button" onClick={openBig} className={QUIET}>⛶ Toàn màn hình</button>
                )}
              </div>

              {/* Canvas. Auto margins centre the stage and, unlike justify-center, keep the top reachable when a long result list makes it taller than the screen. */}
              <div className={`relative shrink-0 select-none ${big ? 'mt-auto landscape:mt-0' : ''}`}>
                <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-0.5">
                  <svg width={big ? 33 : 22} height={big ? 39 : 26} viewBox="0 0 22 26" fill="none" aria-hidden>
                    <polygon points="11,26 0,0 22,0" fill="url(#ptrGrad)" />
                    <defs>
                      <linearGradient id="ptrGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#A78BFA" />
                        <stop offset="100%" stopColor="#7C3AED" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
                <button
                  type="button"
                  aria-label="Quay bánh xe"
                  onClick={spin}
                  disabled={spinning}
                  className="block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
                >
                  <canvas
                    ref={canvasRef}
                    width={WHEEL_SIZE}
                    height={WHEEL_SIZE}
                    className={`block aspect-square rounded-full drop-shadow-xl ${big
                      ? 'w-[min(calc(100vw-2rem),calc(100dvh-19rem),900px)] landscape:w-[min(calc(100dvh-2rem),52vw,900px)]'
                      : 'w-[min(340px,calc(100vw-3rem))]'}`}
                  />
                </button>
              </div>

              <div className={big ? 'mb-auto flex w-full max-w-xl flex-col items-center gap-4 landscape:mb-0 landscape:min-w-0 landscape:flex-1' : 'flex w-full flex-col items-center gap-4'}>
                {/* Spin button */}
                <button
                  type="button"
                  onClick={spin}
                  disabled={spinning || items.length < 2}
                  className={`w-full rounded-2xl bg-accent font-display font-bold text-white transition-all duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS} ${big ? 'py-5 text-xl sm:text-2xl' : 'py-3.5 text-base'}`}
                  style={{ boxShadow: spinning ? 'none' : '0 0 28px rgba(124,58,237,0.42)' }}
                >
                  {spinLabel}
                </button>

                {/* Result */}
                {result && !spinning && (
                  <div role="status" className={`w-full animate-fade-up rounded-2xl border border-accent/40 bg-accent/10 text-center ${big ? 'p-6' : 'p-5'}`}>
                    <p className="mb-1 font-mono text-xs uppercase tracking-widest text-fg/60">Kết quả</p>
                    {result.length === 1 ? (
                      <p className={`break-words font-display font-bold text-fg ${big ? 'text-4xl sm:text-6xl' : 'text-2xl'}`}>{result[0]}</p>
                    ) : (
                      <ol role="list" className={`mx-auto mt-2 max-w-md space-y-1.5 text-left ${big ? 'max-h-[40dvh] overflow-y-auto' : ''}`}>
                        {result.slice(0, shown).map((r, i) => (
                          <li key={i} className={`flex items-baseline gap-3 rounded-xl bg-background/60 px-3 py-2 motion-safe:animate-pop-in ${big ? 'text-2xl sm:text-3xl' : 'text-lg'}`}>
                            <span className={`shrink-0 font-mono text-accent-soft ${big ? 'text-base' : 'text-xs'} ${ranked ? '' : 'w-7'}`}>{place(i)}</span>
                            <span className="min-w-0 flex-1 break-words font-display font-bold text-fg">{r}</span>
                          </li>
                        ))}
                        {revealing && <li aria-hidden className="px-3 py-1 font-mono text-sm text-fg/60">… còn {result.length - shown}</li>}
                      </ol>
                    )}
                    {winnerRemoved && !revealing && (
                      <p className="mt-2 font-mono text-xs text-fg/60">
                        Đã xoá khỏi bánh xe · còn {items.length} mục
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-x-1">
                      {revealing ? (
                        <button type="button" onClick={() => setShown(result.length)} className={`${QUIET} text-accent-soft`}>Hiện hết luôn</button>
                      ) : (
                        <>
                          {!big && (
                            <button type="button" onClick={spin} disabled={items.length < 2} className={`${QUIET} text-accent-soft disabled:cursor-not-allowed disabled:opacity-40`}>
                              {items.length < 2 ? 'Hết mục để quay' : 'Quay lại'}
                            </button>
                          )}
                          <button type="button" onClick={() => resultCopy.copy(resultText)} className={QUIET}>{resultCopy.copied ? '✓ Đã copy' : 'Copy kết quả'}</button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ── How many per spin ── */}
            <div className={`w-full rounded-xl border border-border bg-surface p-3 ${rest}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-fg">Số mục bốc mỗi lượt</p>
                  <p className="text-xs leading-snug text-fg/60">{drawing > 1 ? 'Quay một lần, tên hiện ra lần lượt — không trùng nhau' : 'Tăng lên để bốc nhiều người cùng lúc'}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button type="button" onClick={() => setDrawCount(drawing - 1)} disabled={spinning || drawing <= 1} aria-label="Bốc ít hơn" className={STEP}>−</button>
                  <span aria-live="polite" className="w-8 text-center font-mono text-lg font-semibold text-fg">{drawing}</span>
                  <button type="button" onClick={() => setDrawCount(drawing + 1)} disabled={spinning || drawing >= Math.min(MAX_DRAW, items.length)} aria-label="Bốc nhiều hơn" className={STEP}>+</button>
                </div>
              </div>
              {drawing > 1 && (
                <div className="mt-2.5 flex flex-wrap gap-2 border-t border-border pt-2.5" role="group" aria-label="Cách gọi kết quả">
                  <Chip on={!ranked} onClick={() => setRanked(false)}>1. 2. 3.</Chip>
                  <Chip on={ranked} onClick={() => setRanked(true)}>Giải nhất, nhì, ba</Chip>
                </div>
              )}
            </div>

            {/* ── Speed selector ── */}
            <div className={`w-full rounded-xl border border-border bg-surface p-3 ${rest}`}>
              <div className="mb-2.5 flex items-center justify-between">
                <p className="font-mono text-xs uppercase tracking-widest text-fg/60">Mức độ hồi hộp</p>
                <span className={`rounded-md border px-2 py-0.5 font-mono text-xs ${activeSpeed.activeClass}`}>
                  {activeSpeed.icon} {activeSpeed.timeHint}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {SPEED_LEVELS.map((lvl, i) => {
                  const isActive = speedIdx === i
                  return (
                    <button
                      key={lvl.label}
                      onClick={() => setSpeedIdx(i)}
                      disabled={spinning}
                      title={lvl.desc}
                      aria-pressed={isActive}
                      className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-xs transition-all disabled:opacity-40 ${
                        isActive ? lvl.activeClass : 'border-border bg-background text-fg/60 hover:text-fg'
                      }`}
                    >
                      <span className="text-base leading-none">{lvl.icon}</span>
                      <span className="font-medium leading-tight" style={{ fontSize: '10px' }}>
                        {lvl.label}
                      </span>
                      {/* Signal-strength bars */}
                      <div className="flex items-end gap-0.5">
                        {Array.from({ length: 5 }).map((_, j) => (
                          <div
                            key={j}
                            className={`w-[3px] rounded-sm transition-all ${
                              j <= i
                                ? isActive ? lvl.barClass : 'bg-muted/50'
                                : 'bg-border'
                            }`}
                            style={{ height: `${(j + 1) * 3}px` }}
                          />
                        ))}
                      </div>
                    </button>
                  )
                })}
              </div>

              <p className="mt-2 text-center font-mono text-xs leading-snug text-fg/60">
                {activeSpeed.desc}
              </p>
            </div>

            {/* Remove-after-spin toggle */}
            <label className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-accent/30 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/70 ${rest}`}>
              <input
                type="checkbox"
                checked={removeAfterSpin}
                onChange={(e) => setRemoveAfterSpin(e.target.checked)}
                disabled={spinning}
                className="sr-only"
              />
              <div className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${removeAfterSpin ? 'bg-accent' : 'bg-border'}`}>
                <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${removeAfterSpin ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-fg">Xoá mục trúng sau mỗi lượt</p>
                <p className="text-xs leading-snug text-fg/60">
                  {removeAfterSpin
                    ? `Còn ${items.length} mục · mỗi lượt xoá ${drawing > 1 ? `${drawing} mục` : 'mục'} vừa trúng`
                    : 'Hữu ích khi chọn ngẫu nhiên không trùng lặp'}
                </p>
              </div>
            </label>
          </div>

          {/* ── Right panel ── */}
          <div className={`flex min-w-0 flex-col gap-4 ${rest}`}>

            {/* Presets */}
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="mb-3 font-mono text-xs uppercase tracking-widest text-fg/60">Chủ đề có sẵn</p>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p, i) => (
                  <button
                    key={p.label}
                    onClick={() => loadPreset(i)}
                    disabled={spinning}
                    aria-pressed={activePreset === i}
                    className={`min-h-[40px] rounded-lg border px-3 py-1.5 disabled:opacity-40 text-xs font-medium transition-all ${
                      activePreset === i
                        ? 'border-accent/40 bg-accent/15 text-accent-soft'
                        : 'border-border bg-background text-fg/60 hover:border-accent/30 hover:text-fg'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Options */}
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="font-mono text-xs uppercase tracking-widest text-fg/60">
                    {mode === 'teams' ? 'Người chơi' : 'Lựa chọn'}
                  </p>
                  <span className="rounded-full border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-fg/60">
                    {items.length}
                  </span>
                  {items.length > 30 && mode === 'spin' && (
                    <span className="truncate text-xs text-amber-400 [[data-theme=light]_&]:text-amber-700">· Nhiều ô → chữ nhỏ</span>
                  )}
                </div>
                <button
                  onClick={() => { if (editMode) finishEdit(); setEditMode((v) => !v); setPasteMode(false); setBulkText('') }}
                  disabled={spinning}
                  className={`min-h-[40px] shrink-0 rounded-lg border px-3 py-1 text-xs transition-colors disabled:opacity-40 ${
                    editMode ? 'border-accent bg-accent/20 text-accent-soft' : 'border-border text-fg/60 hover:text-fg'
                  }`}
                >
                  {editMode ? '✓ Xong' : '✏️ Sửa'}
                </button>
              </div>

              {/* Item list */}
              <div className="max-h-52 space-y-1.5 overflow-y-auto">
                {items.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 rounded-lg px-1.5 py-0.5 transition-colors hover:bg-background/40"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: segColor(i, items.length) }}
                    />
                    {editMode ? (
                      <input
                        value={item}
                        onChange={(e) => updateItem(i, e.target.value)}
                        maxLength={MAX_ITEM_LENGTH}
                        aria-label={`Lựa chọn ${i + 1}`}
                        className="min-h-[40px] min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-0.5 text-sm text-fg outline-none focus:border-accent"
                      />
                    ) : (
                      <span className="min-w-0 flex-1 break-words text-sm text-fg">
                        {entries[i].label}
                        {entries[i].weight > 1 && <span className="ml-1.5 rounded border border-accent/40 bg-accent/10 px-1 font-mono text-xs text-accent-soft">×{entries[i].weight}</span>}
                      </span>
                    )}
                    {mode === 'spin' && (
                      <span className="w-12 shrink-0 text-right font-mono text-xs text-fg/60" title="Khả năng trúng">{formatOdds(chances[i])}</span>
                    )}
                    {editMode && (
                      <button
                        onClick={() => removeItem(i)}
                        disabled={items.length <= 2}
                        aria-label={`Xoá ${item || `lựa chọn ${i + 1}`}`}
                        className="h-10 w-10 shrink-0 text-xs text-fg/60 transition-colors hover:text-red-400 disabled:opacity-25"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {mode === 'teams' && weighted && (
                <p className="mt-2 text-xs text-fg/60">Khi chia đội, mỗi dòng là một người — phần ×2, ×3 không tính.</p>
              )}

              {/* Edit controls */}
              {editMode && (
                <div className="mt-3 border-t border-border pt-3">
                  {/* Toggle: single add / paste list */}
                  <div className="mb-2.5 flex gap-1 rounded-lg border border-border bg-background p-0.5">
                    <button
                      onClick={() => setPasteMode(false)}
                      aria-pressed={!pasteMode}
                      className={`min-h-[40px] flex-1 rounded-md py-1 text-xs font-medium transition-colors ${
                        !pasteMode ? 'bg-surface text-fg' : 'text-fg/60 hover:text-fg'
                      }`}
                    >
                      Thêm từng mục
                    </button>
                    <button
                      onClick={() => setPasteMode(true)}
                      aria-pressed={pasteMode}
                      className={`min-h-[40px] flex-1 rounded-md py-1 text-xs font-medium transition-colors ${
                        pasteMode ? 'bg-surface text-fg' : 'text-fg/60 hover:text-fg'
                      }`}
                    >
                      📋 Dán danh sách
                    </button>
                  </div>

                  {/* Single add */}
                  {!pasteMode && items.length < MAX_ITEMS && (
                    <div className="flex gap-2">
                      <input
                        value={newItem}
                        onChange={(e) => setNewItem(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && addItem()}
                        placeholder="Nhập lựa chọn rồi Enter..."
                        maxLength={MAX_ITEM_LENGTH}
                        aria-label="Lựa chọn mới"
                        className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-fg placeholder:text-fg/45 outline-none focus:border-accent"
                      />
                      <button
                        onClick={addItem}
                        disabled={!newItem.trim()}
                        aria-label="Thêm lựa chọn"
                        className="min-w-[44px] rounded-lg bg-accent px-3.5 py-1.5 text-sm font-bold text-white transition-colors hover:bg-accent/80 disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  )}

                  {/* Bulk paste */}
                  {pasteMode && (
                    <div className="space-y-2">
                      <textarea
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                        placeholder={'Dán danh sách vào đây...\nMỗi dòng = 1 lựa chọn\nHoặc phân tách bằng dấu phẩy'}
                        rows={5}
                        aria-label="Danh sách lựa chọn"
                        className="w-full resize-none rounded-lg border border-border bg-background p-2.5 font-mono text-sm text-fg placeholder:text-fg/45 outline-none focus:border-accent"
                      />
                      {parsedBulk.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex-1 font-mono text-xs text-fg/60">
                            {parsedBulk.length} mục{parsedBulk.length > MAX_ITEMS && `, lấy ${MAX_ITEMS} mục đầu`}
                          </span>
                          <button
                            onClick={addBulk}
                            className="rounded-lg border border-accent/40 bg-accent/10 min-h-[40px] px-3 py-1 text-xs text-accent-soft transition-colors hover:bg-accent/20"
                          >
                            + Thêm vào
                          </button>
                          <button
                            onClick={replaceBulk}
                            disabled={parsedBulk.length < 2}
                            className="rounded-lg bg-accent min-h-[40px] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-accent/80 disabled:opacity-40"
                          >
                            Thay thế tất cả
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <p className="mt-2 text-xs leading-relaxed text-fg/60">
                    Muốn một mục dễ trúng hơn? Viết <span className="font-mono text-fg/80">Phở x3</span> hoặc <span className="font-mono text-fg/80">Phở*3</span> — ô đó rộng gấp 3.
                    Tên thật sự kết thúc bằng “x2” thì thêm <span className="font-mono text-fg/80">x1</span> phía sau.
                  </p>

                  {items.length >= MAX_ITEMS && (
                    <p className="mt-1.5 text-xs text-amber-400 [[data-theme=light]_&]:text-amber-700">Đã đạt giới hạn {MAX_ITEMS} lựa chọn</p>
                  )}
                </div>
              )}

              {/* Share */}
              {!editMode && (
                <div className="mt-3 border-t border-border pt-3">
                  <button type="button" onClick={copyLink} disabled={!shareCode} className={`w-full ${SECONDARY}`}>
                    {linkCopy.copied ? '✓ Đã copy link' : '🔗 Copy link danh sách này'}
                  </button>
                  <p className="mt-1.5 text-xs leading-relaxed text-fg/60">
                    {!shareCode
                      ? 'Danh sách quá dài để gửi bằng link. Hãy rút ngắn tên hoặc bớt mục.'
                      : shareCode.length > LONG_SHARE_LENGTH
                        ? 'Bạn bè mở link là có ngay danh sách này. Link khá dài — vài app chat có thể cắt bớt.'
                        : 'Bạn bè mở link là có ngay danh sách này trên máy họ. Danh sách nằm trong link, không lưu ở đâu khác.'}
                  </p>
                </div>
              )}
            </div>

            {/* History */}
            {history.length > 0 && mode === 'spin' && (
              <div className="rounded-xl border border-border bg-surface p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-mono text-xs uppercase tracking-widest text-fg/60">Lịch sử quay</p>
                  <button onClick={() => setHistory([])} className="-my-2 min-h-[40px] px-2 text-xs text-fg/60 transition-colors hover:text-fg">
                    Xoá hết
                  </button>
                </div>
                <div className="max-h-60 space-y-1 overflow-y-auto">
                  {history.map((h, i) => (
                    <div
                      key={i}
                      className={`flex items-center gap-2 rounded-lg px-2 py-0.5 text-sm transition-colors hover:bg-background/40 ${
                        i === 0 ? 'bg-accent/10 text-fg' : 'text-fg/70'
                      }`}
                    >
                      <span className={`w-7 shrink-0 font-mono text-xs ${i === 0 ? 'text-accent-soft' : 'text-fg/60'}`}>
                        #{i + 1}
                      </span>
                      <span className="flex-1 truncate">{h}</span>
                      {i === 0 && (
                        <span className="shrink-0 text-xs text-accent-soft">mới nhất</span>
                      )}
                      <button
                        onClick={() => deleteHistory(i)}
                        className="h-10 w-10 shrink-0 text-xs text-fg/60 transition-colors hover:text-red-400"
                        aria-label={`Xoá lượt ${i + 1}`}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tips */}
            <div className="rounded-xl border border-border/50 bg-surface/60 p-4">
              <p className="mb-2 font-mono text-xs uppercase tracking-widest text-fg/60">Mẹo sử dụng</p>
              <ul className="space-y-1.5 text-xs text-fg/60">
                <li className="flex gap-2"><span className="text-accent-soft">→</span><span>Tối đa {MAX_ITEMS} lựa chọn — dán cả danh sách lớp, team; lần sau mở lại vẫn còn</span></li>
                <li className="flex gap-2"><span className="text-accent-soft">→</span><span><span className="text-fg font-medium">Bốc nhiều mục một lượt</span>: chọn 3 để ra luôn giải nhất, nhì, ba — tên hiện lần lượt</span></li>
                <li className="flex gap-2"><span className="text-accent-soft">→</span><span><span className="text-fg font-medium">Chia đội</span> dùng chung danh sách này: chọn số đội hoặc số người mỗi đội rồi copy kết quả vào nhóm chat</span></li>
                <li className="flex gap-2"><span className="text-accent-soft">→</span><span>Viết <span className="font-mono text-fg/80">Phở x3</span> để mục đó dễ trúng gấp 3; cột % cho biết khả năng trúng của từng mục</span></li>
                <li className="flex gap-2"><span className="text-accent-soft">→</span><span><span className="text-fg font-medium">Toàn màn hình</span> khi chiếu lên TV hoặc chuyền điện thoại; kết quả do trình duyệt chọn ngẫu nhiên, không ai can thiệp được</span></li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  )
}
