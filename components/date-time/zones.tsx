'use client'
import { useEffect, useMemo, useState } from 'react'
import { FIELD, FOCUS, Field, Panel, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { toJd, weekday } from '@/lib/lunar'
import { WEEKDAYS, pad2 } from '@/lib/lunar-events'
import {
  DEFAULT_ZONES, MAX_ZONES, WORLD, ZONES_KEY, dayGap, dayShades, hourRanges, offsetOf, offsetText, sanitizeZones, shadeOf, wallIn, wallToMs, zoneName,
  type Shade, type Wall,
} from '@/lib/zones'

const DOT: Record<Shade, string> = { work: 'bg-emerald-500', awake: 'bg-amber-500', night: 'bg-overlay/25' }
const CELL: Record<Shade, string> = {
  work: 'border-emerald-500/50 bg-emerald-500/20 text-fg',
  awake: 'border-amber-500/40 bg-amber-500/10 text-fg/80',
  night: 'border-border bg-background text-fg/45',
}
const SAID: Record<Shade, string> = { work: 'giờ làm việc', awake: 'ngoài giờ làm', night: 'giờ ngủ' }
const clock = (w: Wall) => `${pad2(w.h)}:${pad2(w.min)}`
const dateOf = (w: Wall) => `${WEEKDAYS[weekday(toJd(w))]} ${pad2(w.d)}/${pad2(w.m)}`

/** One moment in several cities, and the hours of that day that suit all of them. */
export function Zones() {
  const [zones, setZones] = useState<string[]>(DEFAULT_ZONES)
  const [base, setBase] = useState(DEFAULT_ZONES[0])
  const [ms, setMs] = useState(() => Math.floor(Date.now() / 60_000) * 60_000)
  const { copied, copy } = useCopyToClipboard()

  useEffect(() => {
    try {
      const saved = sanitizeZones(JSON.parse(localStorage.getItem(ZONES_KEY) ?? 'null'))
      setZones(saved)
      setBase(saved[0])
    } catch { /* nothing saved, or storage blocked */ }
  }, [])

  function keep(next: string[]) {
    setZones(next)
    if (!next.includes(base)) setBase(next[0])
    try { localStorage.setItem(ZONES_KEY, JSON.stringify(next)) } catch { /* storage full or blocked */ }
  }

  const here = wallIn(ms, base)
  const dayStart = useMemo(() => wallToMs({ ...here, h: 0, min: 0 }, base), [here.y, here.m, here.d, base]) // eslint-disable-line react-hooks/exhaustive-deps -- the day, not the minute
  // The day's hours are judged from the base zone first, so its own clock reads 0 to 23 along the strip.
  const shades = useMemo(() => dayShades([base, ...zones.filter((z) => z !== base)], dayStart), [zones, base, dayStart])
  const office = hourRanges(shades.map((s) => s === 'work'))
  const awake = hourRanges(shades.map((s) => s !== 'night'))
  const left = WORLD.filter((w) => !zones.includes(w.zone))
  const summary = zones.map((z) => { const w = wallIn(ms, z); return `${clock(w)} ${dateOf(w)} · ${zoneName(z)}` }).join('\n')

  const setWall = (patch: Partial<Wall>) => setMs(wallToMs({ ...here, ...patch }, base))

  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <Panel title="Thời điểm" aside={<button type="button" onClick={() => setMs(Math.floor(Date.now() / 60_000) * 60_000)} className={`${QUIET} border border-border`}>Bây giờ</button>}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ngày">
              <input
                type="date"
                value={`${here.y}-${pad2(here.m)}-${pad2(here.d)}`}
                onChange={(e) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.target.value); if (m && +m[1] >= 1970 && +m[1] <= 2100) setWall({ y: +m[1], m: +m[2], d: +m[3] }) }}
                className={`${FIELD} font-mono [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]`}
              />
            </Field>
            <Field label="Giờ">
              <input
                type="time"
                value={clock(here)}
                onChange={(e) => { const m = /^(\d{2}):(\d{2})/.exec(e.target.value); if (m) setWall({ h: +m[1], min: +m[2] }) }}
                className={`${FIELD} font-mono [color-scheme:dark] [[data-theme=light]_&]:[color-scheme:light]`}
              />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="Là giờ ở">
              <select value={base} onChange={(e) => setBase(e.target.value)} className={FIELD}>
                {zones.map((z) => <option key={z} value={z}>{zoneName(z)} ({offsetText(offsetOf(ms, z))})</option>)}
              </select>
            </Field>
          </div>
        </Panel>

        <Panel title={`Giờ họp hợp cho mọi nơi, ngày ${pad2(here.d)}/${pad2(here.m)}`}>
          <div role="group" aria-label={`Chọn giờ theo đồng hồ ${zoneName(base)}`} className="grid grid-cols-8 gap-1 sm:grid-cols-12">
            {shades.map((shade, hour) => (
              <button
                key={hour}
                type="button"
                aria-pressed={here.h === hour}
                aria-label={`${hour} giờ: ${SAID[shade]}`}
                onClick={() => setWall({ h: hour, min: 0 })}
                className={`h-10 rounded-lg border font-mono text-xs tabular-nums transition-colors ${CELL[shade]} ${here.h === hour ? 'ring-2 ring-accent' : ''} ${FOCUS}`}
              >
                {hour}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-fg/60">Giờ theo đồng hồ {zoneName(base)}. Bấm một ô để xem lúc đó mỗi nơi mấy giờ.</p>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex gap-2">
              <dt className="flex shrink-0 items-center gap-2 text-fg/70"><span aria-hidden className={`h-2.5 w-2.5 rounded-full ${DOT.work}`} />Ai cũng trong giờ làm</dt>
              <dd className="min-w-0 flex-1 text-right font-mono text-fg">{office || 'không có'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="flex shrink-0 items-center gap-2 text-fg/70"><span aria-hidden className={`h-2.5 w-2.5 rounded-full ${DOT.awake}`} />Ai cũng còn thức</dt>
              <dd className="min-w-0 flex-1 text-right font-mono text-fg">{awake || 'không có'}</dd>
            </div>
          </dl>
        </Panel>
      </div>

      <Panel title="Lúc đó ở các nơi" aside={<button type="button" onClick={() => copy(summary)} className={`${QUIET} border border-border`}>{copied ? '✓ Đã copy' : 'Copy'}</button>}>
        <ul className="divide-y divide-border">
          {zones.map((z) => {
            const w = wallIn(ms, z)
            const gap = dayGap(here, w)
            const shade = shadeOf(w.h)
            return (
              <li key={z} className="flex items-center gap-3 py-2.5">
                <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[shade]}`} />
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm ${z === base ? 'font-semibold text-fg' : 'text-fg/80'}`}>{zoneName(z)}</p>
                  <p className="truncate font-mono text-xs text-fg/60">{offsetText(offsetOf(ms, z))} · <span className="font-sans">{SAID[shade]}</span></p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-lg tabular-nums leading-6 text-fg">{clock(w)}</p>
                  <p className={`text-xs ${gap === 0 ? 'text-fg/60' : 'text-accent-soft'}`}>{dateOf(w)}{gap > 0 ? ', hôm sau' : gap < 0 ? ', hôm trước' : ''}</p>
                </div>
                <button type="button" onClick={() => keep(zones.filter((x) => x !== z))} disabled={zones.length === 1} aria-label={`Bỏ ${zoneName(z)}`} className={`h-10 w-9 shrink-0 rounded-lg text-xs text-fg/60 hover:text-fg disabled:opacity-30 ${FOCUS}`}>✕</button>
              </li>
            )
          })}
        </ul>
        {zones.length < MAX_ZONES && left.length > 0 && (
          <select value="" onChange={(e) => { if (e.target.value) keep([...zones, e.target.value]) }} aria-label="Thêm một nơi" className={`${SECONDARY} mt-3 w-full`}>
            <option value="">＋ Thêm một nơi</option>
            {left.map((w) => <option key={w.zone} value={w.zone}>{w.name} ({offsetText(offsetOf(ms, w.zone))})</option>)}
          </select>
        )}
      </Panel>
    </div>
  )
}
