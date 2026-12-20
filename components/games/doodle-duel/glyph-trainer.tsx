'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GlyphPreview } from './glyph-preview'
import { ALL_GLYPH_IDS, GLYPHS, GlyphId } from '@/lib/games/doodle-duel/glyphs'
import { StrokePoint } from '@/lib/games/doodle-duel/recognizer'
import {
  DRILL_ROUNDS, DrawingScore, TRAINER_KEY, TrainerRecords, average, drillPlan, mastery, parseTrainer, pickDistractors, recordAttempt, scoreDrawing,
} from '@/lib/games/doodle-duel/trainer'
import { WEAPONS } from '@/lib/games/doodle-duel/weapons'
import { FOCUS, ProgressBar, Stars, TEXT_2, TEXT_3 } from './ui'

type Mode = { kind: 'free'; glyph: GlyphId } | { kind: 'drill'; plan: GlyphId[]; round: number; scores: DrawingScore[] }

const INK = '#A78BFA'

/** Luyện Vẽ: draw each glyph on a pad and see how a duel would read it. */
export function GlyphTrainer({ onExit, initialGlyph = 'circle' }: { onExit: () => void; initialGlyph?: GlyphId }) {
  const [recs, setRecs] = useState<TrainerRecords>({})
  const [mode, setMode] = useState<Mode>({ kind: 'free', glyph: initialGlyph })
  const [result, setResult] = useState<DrawingScore | null>(null)
  const [ghost, setGhost] = useState(true)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointsRef = useRef<StrokePoint[]>([])
  const drawingRef = useRef(false)
  const nextTimer = useRef<number | null>(null)

  useEffect(() => {
    try {
      setRecs(parseTrainer(localStorage.getItem(TRAINER_KEY)))
    } catch {
      /* storage off */
    }
    return () => {
      if (nextTimer.current) window.clearTimeout(nextTimer.current)
    }
  }, [])

  const target: GlyphId | null = mode.kind === 'free' ? mode.glyph : mode.plan[mode.round] ?? null
  const roundKey = mode.kind === 'drill' ? mode.round : -1
  const [distractors, setDistractors] = useState<GlyphId[]>([])
  const weaponsFor = target ? WEAPONS.filter((w) => w.glyph === target) : []

  const clearPad = useCallback(() => {
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height)
    pointsRef.current = []
  }, [])

  // A fresh "hand" around the target for every glyph / round.
  useEffect(() => {
    clearPad()
    setResult(null)
    setDistractors(target ? pickDistractors(target, Math.random) : [])
  }, [target, roundKey, clearPad])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!target) return
    e.currentTarget.setPointerCapture(e.pointerId)
    if (nextTimer.current) return // between drill rounds
    clearPad()
    setResult(null)
    drawingRef.current = true
    const p = pos(e)
    pointsRef.current.push({ x: p.x, y: p.y, stroke: 0, t: performance.now() })
  }

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const p = pos(e)
    const pts = pointsRef.current
    const last = pts[pts.length - 1]
    pts.push({ x: p.x, y: p.y, stroke: 0, t: performance.now() })
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx || !last) return
    const k = c.width / c.getBoundingClientRect().width
    ctx.strokeStyle = INK
    ctx.lineWidth = 7 * k
    ctx.lineCap = 'round'
    ctx.shadowColor = INK
    ctx.shadowBlur = 12 * k
    ctx.beginPath()
    ctx.moveTo(last.x * k, last.y * k)
    ctx.lineTo(p.x * k, p.y * k)
    ctx.stroke()
  }

  const onUp = () => {
    if (!drawingRef.current || !target) return
    drawingRef.current = false
    const pts = pointsRef.current
    if (pts.length < 6) return
    const s = scoreDrawing(pts, target, distractors)
    setResult(s)
    const next = recordAttempt(recs, target, s)
    setRecs(next)
    try {
      localStorage.setItem(TRAINER_KEY, JSON.stringify(next))
    } catch {
      /* storage off */
    }
    if (mode.kind === 'drill') {
      nextTimer.current = window.setTimeout(() => {
        nextTimer.current = null
        setMode((m) => (m.kind === 'drill' ? { ...m, round: m.round + 1, scores: [...m.scores, s] } : m))
      }, 1100)
    }
  }

  const startDrill = () => {
    setGhost(false)
    setMode({ kind: 'drill', plan: drillPlan(recs, Math.random), round: 0, scores: [] })
  }

  const drillDone = mode.kind === 'drill' && mode.round >= mode.plan.length
  const totalStars = ALL_GLYPH_IDS.reduce((n, g) => n + mastery(recs[g]), 0)

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-10">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-fg">✍️ Luyện Vẽ</h2>
          <p className={`text-xs ${TEXT_2}`}>Vẽ cho quen tay — chấm điểm y như trong trận (4 lá bài trên tay).</p>
        </div>
        <button onClick={onExit} className={`min-h-[44px] shrink-0 rounded-full border border-border px-3.5 text-xs font-semibold text-fg hover:border-accent/50 ${FOCUS}`}>
          ← Về sảnh
        </button>
      </div>

      {drillDone && mode.kind === 'drill' ? (
        <DrillSummary scores={mode.scores} plan={mode.plan} onAgain={startDrill} onFree={() => setMode({ kind: 'free', glyph: mode.plan[0] })} />
      ) : (
        target && (
          <div className="rounded-3xl border border-border bg-surface p-4">
            <div className="flex items-center gap-3">
              <GlyphPreview glyph={target} className="h-16 w-16 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-base font-bold text-fg">{GLYPHS[target].label}</span>
                  {mode.kind === 'drill' && (
                    <span className="font-mono text-[11px] text-accent-soft">
                      {mode.round + 1}/{mode.plan.length}
                    </span>
                  )}
                </div>
                <p className={`truncate text-[11px] ${TEXT_2}`}>
                  Gọi ra: {weaponsFor.map((w) => `${w.emoji} ${w.name}`).join(' · ') || '—'}
                </p>
                <p className={`font-mono text-[10px] ${TEXT_3}`}>
                  {recs[target]?.tries ? `${recs[target]?.tries} lần · TB ${Math.round(average(recs[target]) * 100)}% · cao nhất ${Math.round((recs[target]?.best ?? 0) * 100)}%` : 'chưa vẽ lần nào'}
                </p>
              </div>
              {mode.kind === 'free' && (
                <button
                  onClick={() => setGhost((g) => !g)}
                  className={`min-h-[44px] shrink-0 rounded-full border px-3 text-[11px] font-semibold ${FOCUS} ${
                    ghost ? 'border-accent/60 bg-accent/10 text-accent-soft' : `border-border ${TEXT_2}`
                  }`}
                >
                  {ghost ? 'Ẩn nét mẫu' : 'Hiện nét mẫu'}
                </button>
              )}
            </div>

            <div className="relative mx-auto mt-3 aspect-square w-full max-w-[340px] overflow-hidden rounded-2xl border border-border bg-background">
              {ghost && <GlyphPreview glyph={target} className="pointer-events-none absolute inset-[12%] h-[76%] w-[76%] opacity-25" />}
              <canvas
                ref={canvasRef}
                width={680}
                height={680}
                className="absolute inset-0 h-full w-full touch-none"
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
              />
              {!result && (
                <p className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[11px] text-fg/60">Vẽ một nét liền, bắt đầu từ chấm trắng</p>
              )}
              <div aria-live="polite">{result && <ResultBadge r={result} />}</div>
            </div>
            {mode.kind === 'drill' && (
              <div className="mt-3">
                <div className={`mb-1 flex justify-between font-mono text-[10px] ${TEXT_2}`}>
                  <span>
                    Vòng {Math.min(mode.round + 1, mode.plan.length)}/{mode.plan.length}
                  </span>
                  <span>
                    ✓ {mode.scores.filter((x) => x.ok).length} · ✗ {mode.scores.filter((x) => !x.ok).length}
                  </span>
                </div>
                <div className="flex gap-1" aria-hidden>
                  {mode.plan.map((g, i) => {
                    const s = mode.scores[i]
                    return (
                      <span
                        key={i}
                        className={`h-2 flex-1 rounded-full ${
                          s ? (s.ok ? 'bg-accent' : 'bg-fg/30') : i === mode.round ? 'bg-accent/40 ring-1 ring-accent-soft' : 'bg-overlay/10'
                        }`}
                      />
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )
      )}

      {!(mode.kind === 'drill' && !drillDone) && (
        <button
          onClick={startDrill}
          className={`min-h-[48px] w-full rounded-2xl bg-accent py-3 font-display text-sm font-bold text-white shadow-[0_0_24px_rgba(124,58,237,0.45)] active:scale-[0.98] motion-reduce:active:scale-100 ${FOCUS}`}
        >
          🎯 Ôn {DRILL_ROUNDS} hình (ưu tiên hình còn yếu)
        </button>
      )}

      <div className="rounded-2xl border border-border bg-surface p-3.5">
        <div className="flex min-h-[28px] items-center gap-2">
          <span aria-hidden className="text-lg leading-none">
            🏅
          </span>
          <h3 className="min-w-0 flex-1 font-display text-sm font-semibold text-fg">Bảng thành thạo</h3>
          <span className="shrink-0 rounded-full bg-overlay/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-soft">
            ★ {totalStars}/{ALL_GLYPH_IDS.length * 3}
          </span>
        </div>
        <ProgressBar value={totalStars / (ALL_GLYPH_IDS.length * 3)} label={`Sao thành thạo: ${totalStars} trên ${ALL_GLYPH_IDS.length * 3}`} className="mb-2.5 mt-2" />
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {ALL_GLYPH_IDS.map((g) => {
            const st = recs[g]
            const stars = mastery(st)
            const active = mode.kind === 'free' && mode.glyph === g
            return (
              <button
                key={g}
                onClick={() => {
                  setGhost(true)
                  setMode({ kind: 'free', glyph: g })
                }}
                aria-pressed={active}
                aria-label={`${GLYPHS[g].label}: ${stars}/3 sao${st?.tries ? `, trung bình ${Math.round(average(st) * 100)}%` : ', chưa vẽ'}`}
                className={`rounded-xl border p-2 text-center transition ${FOCUS} ${active ? 'border-accent bg-accent/15' : 'border-border bg-background/60 hover:border-accent/40'}`}
              >
                <GlyphPreview glyph={g} className="mx-auto h-9 w-9" />
                <span className="mt-1 block truncate text-[11px] text-fg">{GLYPHS[g].label}</span>
                <Stars n={stars} className="block text-[11px]" />
                <span className={`block font-mono text-[10px] ${st?.tries ? TEXT_2 : TEXT_3}`}>{st?.tries ? `${Math.round(average(st) * 100)}%` : 'chưa vẽ'}</span>
              </button>
            )
          })}
        </div>
        <p className={`mt-2.5 text-[11px] leading-snug ${TEXT_2}`}>★ vẽ được (TB ≥ 55%) · ★★ từng vẽ Hoàn hảo · ★★★ đều tay (5 lần, TB ≥ 75%)</p>
      </div>
    </div>
  )
}

function ResultBadge({ r }: { r: DrawingScore }) {
  const pct = Math.round(r.quality * 100)
  return (
    <div
      className={`pointer-events-none absolute inset-x-3 top-3 rounded-2xl border px-3 py-2.5 text-center shadow-lg backdrop-blur ${
        r.ok ? 'border-accent bg-surface/95' : 'border-fg/30 bg-surface/95'
      }`}
    >
      {r.ok ? (
        <>
          <div className="font-display text-2xl font-bold text-accent-soft">{r.perfect ? '✨ HOÀN HẢO' : '✓ Được rồi'}</div>
          <div className="mx-auto mt-1 flex max-w-[220px] items-center gap-2">
            <ProgressBar value={r.quality} size="md" done={r.perfect} label={`Sức mạnh ${pct}%`} className="flex-1" />
            <span className="w-9 shrink-0 text-right font-mono text-xs font-bold text-fg">{pct}%</span>
          </div>
          <div className="mt-1 text-[11px] text-fg/80">
            {r.perfect ? 'Lá bài quay lại nhanh x2' : pct < 60 && !r.lookedLike ? 'Vẽ to và tròn trịa hơn để mạnh hơn' : 'Sức mạnh trong trận'}
          </div>
          {r.lookedLike && (
            <div className="mt-0.5 text-[11px] leading-snug text-fg/70">Nhưng nét này giống “{GLYPHS[r.lookedLike].label}” hơn — trong trận vẫn ăn, ở đây trừ nửa điểm</div>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center justify-center gap-2 font-display text-lg font-bold text-fg">
            <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full border-2 border-fg/50 text-xs">
              ✗
            </span>
            Chưa nhận ra
          </div>
          <div className="mt-0.5 text-xs leading-snug text-fg/75">
            {r.lookedLike ? `Trông giống “${GLYPHS[r.lookedLike].label}” hơn — thử lại nhé` : 'Vẽ to hơn, một nét liền theo hướng mũi tên'}
          </div>
        </>
      )}
    </div>
  )
}

function DrillSummary({ scores, plan, onAgain, onFree }: { scores: DrawingScore[]; plan: GlyphId[]; onAgain: () => void; onFree: () => void }) {
  const avg = scores.length ? scores.reduce((n, s) => n + s.quality, 0) / scores.length : 0
  const ok = scores.filter((s) => s.ok).length
  const perfects = scores.filter((s) => s.perfect).length
  return (
    <div className="rounded-3xl border border-accent/40 bg-surface p-4 text-center">
      <div className="text-4xl">{avg >= 0.75 ? '🏆' : avg >= 0.5 ? '👍' : '💪'}</div>
      <h3 className="mt-1 font-display text-lg font-bold text-fg">Xong {plan.length} hình!</h3>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Nhận ra" value={`${ok}/${plan.length}`} />
        <Stat label="Hoàn hảo" value={String(perfects)} />
        <Stat label="Sức mạnh TB" value={`${Math.round(avg * 100)}%`} />
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {plan.map((g, i) => (
          <span key={i} className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${scores[i]?.ok ? 'border-accent/50 text-accent-soft' : `border-dashed border-fg/25 ${TEXT_2}`}`}>
            {scores[i]?.ok ? '✓' : '✗'} {GLYPHS[g].label} {Math.round((scores[i]?.quality ?? 0) * 100)}%
          </span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={onFree} className={`min-h-[44px] rounded-2xl border border-border py-2.5 text-sm font-semibold text-fg ${FOCUS}`}>
          Tập tự do
        </button>
        <button onClick={onAgain} className={`min-h-[44px] rounded-2xl bg-accent py-2.5 text-sm font-bold text-white ${FOCUS}`}>
          Ôn tiếp
        </button>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background/60 p-2">
      <div className="font-mono text-base font-bold text-fg">{value}</div>
      <div className={`text-[10px] ${TEXT_2}`}>{label}</div>
    </div>
  )
}
