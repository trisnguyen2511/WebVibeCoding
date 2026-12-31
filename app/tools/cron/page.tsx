'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { Chip, FIELD, FOCUS, Panel, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { CRON_KEY, FIELD_SPECS, PRESETS, SEARCH_YEARS, buildDaily, cleanExpr, describeCron, describeField, nextRuns, parseCron, usesOrRule, type FieldId } from '@/lib/cron'
import { relative } from '@/lib/date-time'
import { WORLD, offsetOf, offsetText, wallIn, wallToMs, zoneName } from '@/lib/zones'

const RUNS = 10
const SHORT_DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
/** Monday first, the way a Vietnamese week is read. */
const WEEK = [1, 2, 3, 4, 5, 6, 0]
const FIVE: FieldId[] = ['min', 'hour', 'dom', 'month', 'dow']
const SIX: FieldId[] = ['sec', ...FIVE]
const two = (n: number) => String(n).padStart(2, '0')

/** "T6 01/01/2027" and "08:30" (with seconds when the schedule has them) on the clock of a zone. */
function stamp(ms: number, zone: string, seconds: boolean): { date: string; time: string } {
  const w = wallIn(ms, zone)
  const day = SHORT_DAYS[new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay()]
  return { date: `${day} ${two(w.d)}/${two(w.m)}/${w.y}`, time: `${two(w.h)}:${two(w.min)}${seconds ? `:${two(Math.floor(ms / 1000) % 60)}` : ''}` }
}

function readSaved(): { expr: string | null; zone: string | null } {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CRON_KEY) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return { expr: null, zone: null }
    const { expr, zone } = raw as { expr?: unknown; zone?: unknown }
    return { expr: cleanExpr(expr), zone: typeof zone === 'string' && WORLD.some((w) => w.zone === zone) ? zone : null }
  } catch { return { expr: null, zone: null } }
}

const NOTE = 'rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-400 [[data-theme=light]_&]:text-amber-700'

export default function CronPage() {
  const [expr, setExpr] = useState('30 8 * * 1-5')
  const [zone, setZone] = useState('UTC')
  const [device, setDevice] = useState('')
  const [now, setNow] = useState(0)
  const [from, setFrom] = useState('')
  const [time, setTime] = useState('08:30')
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5])
  const [loaded, setLoaded] = useState(false)
  const linkRef = useRef<string | null>()
  const { copied, copy } = useCopyToClipboard()
  const { copied: linkCopied, copy: copyLink } = useCopyToClipboard(2500)

  // A link wins over what was left here last time; once read it leaves the address bar.
  useEffect(() => {
    // Read once: in development React runs this effect twice, and the second pass no longer sees the link.
    if (linkRef.current === undefined) linkRef.current = cleanExpr(new URLSearchParams(window.location.search).get('expr'))
    const linked = linkRef.current
    if (linked) window.history.replaceState(window.history.state, '', window.location.pathname)
    const saved = readSaved()
    const first = linked ?? saved.expr
    if (first) setExpr(first)
    if (saved.zone) setZone(saved.zone)
    let tz = 'UTC'
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { /* very old browser */ }
    setDevice(tz)
    setNow(Date.now())
    setLoaded(true)
    const tick = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    if (!loaded) return
    const later = setTimeout(() => {
      try { localStorage.setItem(CRON_KEY, JSON.stringify({ expr: cleanExpr(expr) ?? '', zone })) } catch { /* storage full or blocked */ }
    }, 300)
    return () => clearTimeout(later)
  }, [loaded, expr, zone])

  const parsed = useMemo(() => parseCron(expr), [expr])
  const cron = parsed.ok ? parsed.cron : null
  const error = parsed.ok ? null : parsed.error
  const words = useMemo(() => (cron ? cron.text.split(' ') : expr.trim().split(/\s+/).filter(Boolean)), [cron, expr])
  const ids = words.length === 6 ? SIX : words.length === 5 ? FIVE : null

  /** The moment the list starts from: now, or the date-time typed in (read on this device's clock). */
  const base = useMemo(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(from)
    if (!m || !device) return now
    const ms = wallToMs({ y: +m[1], m: +m[2], d: +m[3], h: +m[4], min: +m[5] }, device)
    return Number.isFinite(ms) ? ms : now
  }, [from, now, device])

  const runs = useMemo(() => (cron && device && base > 0 ? nextRuns(cron, base, RUNS, device) : []), [cron, device, base])
  const sentence = cron ? describeCron(cron) : ''
  // Chrome calls Việt Nam "Asia/Saigon": compare what the clocks show, not the names.
  const sameZone = device !== '' && (zone === device || runs.every((ms) => offsetOf(ms, zone) === offsetOf(ms, device)))

  function build(nextTime: string, nextDays: number[]) {
    setTime(nextTime)
    setDays(nextDays)
    setExpr(buildDaily(nextTime, nextDays))
  }

  const link = () => void copyLink(`${window.location.origin}${window.location.pathname}?expr=${encodeURIComponent(expr.trim())}`)

  return (
    <ToolShell name="Cron" icon="⏱" description="Đọc, dựng và xem trước lịch chạy cron">
      <div className="mx-auto max-w-2xl space-y-4 [font-variant-ligatures:none]">
        <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <label htmlFor="cron-expr" className="mb-2 block font-display text-base font-semibold text-fg">Biểu thức cron</label>
          <input
            id="cron-expr"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="phút giờ ngày tháng thứ — ví dụ 30 8 * * 1-5"
            aria-invalid={error !== null}
            aria-describedby={error ? 'cron-error' : undefined}
            maxLength={200}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            className={`${FIELD} font-mono text-base ${error && expr.trim() ? '!border-red-500' : ''}`}
          />

          {ids && (
            <div className={`mt-3 grid gap-1.5 ${ids.length === 6 ? 'grid-cols-6' : 'grid-cols-5'}`} data-testid="cron-fields">
              {ids.map((id, i) => {
                const bad = error?.field === id
                return (
                  <div key={id} className={`min-w-0 rounded-xl border px-1 py-2 text-center ${bad ? 'border-red-500 bg-red-500/10' : 'border-border bg-background'}`}>
                    <div className={`truncate font-mono text-sm font-semibold ${bad ? 'text-red-400 [[data-theme=light]_&]:text-red-700' : 'text-accent-soft'}`}>{words[i]}</div>
                    <div className="mt-0.5 text-[11px] text-fg/60">{FIELD_SPECS[id].label}</div>
                  </div>
                )
              })}
            </div>
          )}

          {error && <p id="cron-error" role="alert" className="mt-3 text-sm leading-relaxed text-red-400 [[data-theme=light]_&]:text-red-700">{error.message}</p>}

          {cron && (
            <p className="mt-4 rounded-xl border border-accent/40 bg-accent/10 p-4 font-display text-lg font-semibold leading-snug text-fg" role="status" data-testid="cron-sentence">{sentence}</p>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => copy(cron ? cron.text : expr.trim())} disabled={!expr.trim()} className={SECONDARY}>{copied ? '✓ Đã copy' : 'Copy biểu thức'}</button>
            <button type="button" onClick={link} disabled={!expr.trim()} className={SECONDARY}>{linkCopied ? '✓ Đã copy link' : 'Copy link'}</button>
          </div>
        </section>

        {cron && (
          <Panel title="Từng ô nghĩa là gì">
            <dl className="divide-y divide-border" data-testid="cron-breakdown">
              {(cron.hasSeconds ? SIX : FIVE).map((id) => (
                <div key={id} className="flex items-baseline gap-3 py-2.5">
                  <dt className="w-12 shrink-0 text-xs text-fg/60">{FIELD_SPECS[id].label}</dt>
                  <dd className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="max-w-full break-all font-mono text-sm font-semibold text-accent-soft">{cron[id].raw}</span>
                    <span className="min-w-0 text-sm text-fg/80">{describeField(cron[id])}</span>
                  </dd>
                </div>
              ))}
            </dl>
            {usesOrRule(cron) && (
              <p className={`mt-3 ${NOTE}`} data-testid="cron-or-note">
                Ô Ngày và ô Thứ cùng có giá trị: cron chạy khi <strong>một trong hai</strong> khớp, không phải cả hai. Nhiều người tưởng là “ngày {cron.dom.raw} mà rơi vào đúng thứ đó”, nhưng không phải vậy.
              </p>
            )}
            {!usesOrRule(cron) && !cron.dow.star && cron.dom.raw !== '*' && cron.dom.raw !== '?' && (
              <p className={`mt-3 ${NOTE}`}>Ô Ngày bắt đầu bằng “*” nên không tính là giới hạn riêng: lịch chỉ chạy khi cả ngày lẫn thứ cùng khớp (cách cron gốc xử lý).</p>
            )}
            {cron.hasSeconds && /\d/.test(cron.dow.raw) && (
              <p className={`mt-3 ${NOTE}`}>Ô Thứ đang ghi bằng số, đọc theo kiểu Unix / Spring: 0 và 7 là Chủ nhật, 1 là thứ Hai. Quartz lại đếm 1 là Chủ nhật. Ghi bằng tên (MON–FRI) thì ở đâu cũng hiểu như nhau.</p>
            )}
          </Panel>
        )}

        {cron && (
          <Panel title={`${RUNS} lần chạy kế tiếp`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs text-fg/70">Tính từ</span>
                <span className="flex gap-2">
                  <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Tính từ thời điểm" className={`${FIELD} min-w-0 font-mono`} />
                  {from && <button type="button" onClick={() => setFrom('')} className={`shrink-0 ${QUIET}`}>Bây giờ</button>}
                </span>
                <span className="mt-1.5 block text-xs text-fg/60">{from ? 'Đang tính từ thời điểm đã chọn.' : 'Để trống là tính từ bây giờ.'}</span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs text-fg/70">Xem thêm theo giờ ở</span>
                <select value={zone} onChange={(e) => setZone(e.target.value)} className={`${FIELD} appearance-none`}>
                  {WORLD.map((w) => <option key={w.zone} value={w.zone}>{w.name}{base > 0 && w.zone !== 'UTC' ? ` (${offsetText(offsetOf(base, w.zone))})` : ''}</option>)}
                </select>
              </label>
            </div>

            {!loaded ? (
              <p className="mt-4 text-sm text-fg/60">Đang tính…</p>
            ) : runs.length === 0 ? (
              <p className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm leading-relaxed text-red-400 [[data-theme=light]_&]:text-red-700" role="status" data-testid="cron-never">
                <strong className="font-semibold">Không bao giờ chạy.</strong> Trong {SEARCH_YEARS} năm tới không có ngày nào khớp lịch này (ví dụ ngày 31 tháng 2 không tồn tại).
              </p>
            ) : (
              <>
                <div className="mt-4 flex items-center gap-3 px-1 text-[11px] uppercase tracking-wide text-fg/60">
                  <span className="w-5 shrink-0" />
                  <span className="min-w-0 flex-1">Giờ máy này</span>
                  {!sameZone && <span className="w-[7.5rem] shrink-0 truncate text-right sm:w-40">{zoneName(zone)}</span>}
                </div>
                <ol className="mt-1 divide-y divide-border" data-testid="cron-runs">
                  {runs.map((ms, i) => {
                    const here = stamp(ms, device, cron.hasSeconds)
                    const there = stamp(ms, zone, cron.hasSeconds)
                    return (
                      <li key={ms} className="flex items-center gap-3 px-1 py-2.5">
                        <span className="w-5 shrink-0 font-mono text-xs text-fg/50">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-mono text-sm text-fg" data-testid="cron-run">{here.date} <strong className="font-semibold text-accent-soft">{here.time}</strong></span>
                          <span className="block text-xs text-fg/60">{relative(ms, base)}{from ? ' kể từ mốc đã chọn' : ''}</span>
                        </span>
                        {!sameZone && (
                          <span className="w-[7.5rem] shrink-0 text-right font-mono text-xs leading-relaxed text-fg/70 sm:w-40" data-testid="cron-run-zone">
                            <span className="block sm:inline">{there.date}</span> <span className="text-fg">{there.time}</span>
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ol>
                {runs.length < RUNS && <p className="mt-2 text-xs text-fg/60">Chỉ tìm thấy {runs.length} lần trong {SEARCH_YEARS} năm tới.</p>}
              </>
            )}
            <p className="mt-3 text-xs leading-relaxed text-fg/60">
              Giờ chạy được tính theo đồng hồ của máy này{device && base > 0 && <> (<span className="font-mono">{device}</span>, {offsetText(offsetOf(base, device))})</>}. Server của bạn có thể đặt múi giờ khác, thường là UTC: hãy so cột bên phải.
            </p>
          </Panel>
        )}

        <Panel title="Dựng nhanh">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lịch mẫu">
            {PRESETS.map((p) => (
              <Chip key={p.expr} on={cron?.text === p.expr} onClick={() => setExpr(p.expr)}>{p.label}</Chip>
            ))}
          </div>
          <div className="mt-4 rounded-xl border border-border bg-background p-3.5">
            <p className="mb-3 text-xs text-fg/70">Hoặc tự chọn giờ và các thứ trong tuần:</p>
            <div className="flex flex-wrap items-center gap-2">
              <input type="time" value={time} onChange={(e) => build(e.target.value, days)} aria-label="Giờ chạy" className={`${FIELD} !w-32 bg-surface font-mono`} />
              <button type="button" onClick={() => build(time, [1, 2, 3, 4, 5])} className={QUIET}>T2–T6</button>
              <button type="button" onClick={() => build(time, [])} className={QUIET}>Mỗi ngày</button>
            </div>
            <div className="mt-3 grid grid-cols-7 gap-1" role="group" aria-label="Các thứ trong tuần">
              {WEEK.map((d) => {
                const on = days.includes(d)
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => build(time, on ? days.filter((x) => x !== d) : [...days, d])}
                    className={`min-h-[44px] rounded-lg border text-sm transition-colors ${FOCUS} ${on ? 'border-accent bg-accent/15 font-semibold text-accent-soft' : 'border-border bg-surface text-fg/70 hover:text-fg'}`}
                  >
                    {SHORT_DAYS[d]}
                  </button>
                )
              })}
            </div>
            <p className="mt-2.5 text-xs text-fg/60">Không chọn thứ nào là chạy mỗi ngày. Bấm vào là biểu thức ở trên đổi theo.</p>
          </div>
        </Panel>

        <details className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <summary className={`cursor-pointer rounded-lg font-display text-base font-semibold text-fg ${FOCUS}`}>Cú pháp đọc được</summary>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-fg/80">
            <li><span className="font-mono text-accent-soft">phút giờ ngày tháng thứ</span> — 5 ô chuẩn của crontab. Có 6 ô thì ô đầu là <span className="font-mono text-accent-soft">giây</span> (Spring, Quartz).</li>
            <li><span className="font-mono text-accent-soft">*</span> mọi giá trị · <span className="font-mono text-accent-soft">a,b</span> danh sách · <span className="font-mono text-accent-soft">a-b</span> khoảng · <span className="font-mono text-accent-soft">*/n</span> và <span className="font-mono text-accent-soft">a-b/n</span> bước nhảy.</li>
            <li>Tên tháng <span className="font-mono text-accent-soft">JAN–DEC</span>, tên thứ <span className="font-mono text-accent-soft">SUN–SAT</span>; <span className="font-mono text-accent-soft">0</span> và <span className="font-mono text-accent-soft">7</span> đều là Chủ nhật.</li>
            <li>Lối tắt <span className="font-mono text-accent-soft">@hourly @daily @weekly @monthly @yearly</span>; dấu <span className="font-mono text-accent-soft">?</span> của Quartz ở ô Ngày và ô Thứ.</li>
            <li>Chưa hỗ trợ <span className="font-mono text-accent-soft">L</span>, <span className="font-mono text-accent-soft">W</span>, <span className="font-mono text-accent-soft">#</span> và ô năm của Quartz: gặp là báo rõ, không đoán.</li>
          </ul>
        </details>

        <p className="text-center text-xs text-fg/60">Tính ngay trên máy bạn. Biểu thức gần nhất được nhớ lại cho lần sau.</p>
      </div>
    </ToolShell>
  )
}
