'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { FIELD, FOCUS, PRIMARY, QUIET, SECONDARY, Field, Panel, Sheet, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import {
  MAX_ENVELOPES, MAX_ROWS, PEOPLE_TEXT_MAX, QUICK_AMOUNTS, SHARES, STEPS, WISHES,
  addDenomination, currentName, emptyGame, finish, groupAmounts, isJackpot, manualAmounts, newTray, openEnvelope, peopleList, planRandom, resultText, sanitize,
  sealedCount, shortMoney, startDraw, summarize, turnName, undoLast,
  type LiXi, type Mode, type RandomSettings, type RowText, type Split, type Step,
} from '@/lib/li-xi'
import { randomInt } from '@/lib/password'
import { formatMoney } from '@/lib/split-bill'

const KEY = 'wv-li-xi'
const DESCRIPTION = 'Khay lì xì ngày Tết'
const WARN = 'rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300 [[data-theme=light]_&]:text-amber-800'
const MODES: readonly (readonly [Mode, string])[] = [['manual', 'Tự xếp'], ['random', 'Chia ngẫu nhiên']]
const STEP_OPTIONS: readonly (readonly [string, string])[] = STEPS.map((s) => [String(s), shortMoney(s)] as const)

function readGame(): LiXi {
  try { return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return emptyGame() }
}

/** A soft three-note chime when an envelope opens, made on the spot — no audio files. */
function useChime(muted: boolean) {
  const ctxRef = useRef<AudioContext | null>(null)
  useEffect(() => () => { void ctxRef.current?.close().catch(() => undefined) }, [])
  return useCallback(() => {
    if (muted) return
    try {
      if (!ctxRef.current) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctor) return
        ctxRef.current = new Ctor()
      }
      const ctx = ctxRef.current
      if (ctx.state === 'suspended') void ctx.resume()
      const notes = [659.25, 783.99, 1046.5]
      notes.forEach((freq, i) => {
        const at = ctx.currentTime + i * 0.1
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = freq
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(0.14, at + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6)
        osc.connect(gain).connect(ctx.destination)
        osc.start(at)
        osc.stop(at + 0.65)
      })
    } catch { /* sound is optional */ }
  }, [muted])
}

function Rules() {
  return (
    <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-fg/80">
      <li><b className="text-fg">Chủ nhà xếp khay</b>: tự chọn từng mệnh giá, hoặc nhập tổng tiền để máy chia ngẫu nhiên thành các bao.</li>
      <li>Nhập tên mọi người nếu muốn máy gọi tên từng lượt. Bỏ trống thì máy đếm “Người thứ 1, 2…”.</li>
      <li>Chuyền máy cho người tới lượt. Mỗi lượt <b className="text-fg">chỉ bốc một bao</b>, bốc rồi không đổi.</li>
      <li>Lỡ tay bấm nhầm thì chủ nhà dùng <b className="text-fg">Hoàn tác lượt vừa rồi</b> — các bao còn lại được xáo lại.</li>
      <li>Hết bao (hoặc chủ nhà kết thúc sớm) là có bảng tổng kết để copy gửi nhóm chat.</li>
      <li>Tool chỉ bốc thăm cho vui — <b className="text-fg">tiền thật trao tay hoặc chuyển khoản ở ngoài</b>.</li>
    </ol>
  )
}

function ManualRows({ rows, onChange }: { rows: RowText[]; onChange: (rows: RowText[]) => void }) {
  const set = (i: number, patch: Partial<RowText>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  return (
    <div className="space-y-2">
      <div className="flex gap-2 px-0.5 text-xs text-fg/60" aria-hidden="true">
        <span className="w-[72px] shrink-0">Số bao</span>
        <span className="w-3 shrink-0" />
        <span>Mệnh giá</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} data-row={i} className="flex items-center gap-2">
          <input value={r.count} onChange={(e) => set(i, { count: e.target.value.replace(/\D/g, '').slice(0, 3) })} inputMode="numeric" aria-label={`Số bao dòng ${i + 1}`} placeholder="1" autoComplete="off" className={`${FIELD} !w-[72px] shrink-0 text-center font-mono`} />
          <span aria-hidden="true" className="w-3 shrink-0 text-center text-fg/50">×</span>
          <input value={r.amount} onChange={(e) => set(i, { amount: e.target.value.slice(0, 20) })} aria-label={`Mệnh giá dòng ${i + 1}`} placeholder="50k" autoComplete="off" autoCapitalize="off" enterKeyHint="done" className={`${FIELD} min-w-0 flex-1 font-mono`} />
          <button type="button" onClick={() => onChange(rows.filter((_, k) => k !== i))} disabled={rows.length <= 1} aria-label={`Xoá dòng ${i + 1}`} className={`${QUIET} h-11 w-11 shrink-0 !px-0 text-sm`}>✕</button>
        </div>
      ))}
      <button type="button" data-add-row disabled={rows.length >= MAX_ROWS} onClick={() => onChange([...rows, { count: '1', amount: '' }])} className={`${SECONDARY} w-full border-dashed`}>+ Thêm mệnh giá</button>
      <div className="pt-1">
        <p className="mb-1.5 text-xs text-fg/60">Thêm nhanh một bao</p>
        <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Thêm nhanh một bao">
          {QUICK_AMOUNTS.map((a) => (
            <button key={a} type="button" data-quick={a} onClick={() => onChange(addDenomination(rows, a))} aria-label={`Thêm một bao ${shortMoney(a)}`}
              className={`min-h-[40px] rounded-lg border border-border bg-background font-mono text-xs font-medium text-fg/80 transition-colors hover:border-accent/50 hover:text-fg active:bg-accent/15 ${FOCUS}`}>
              +{shortMoney(a)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function RandomForm({ value, onChange }: { value: RandomSettings; onChange: (v: RandomSettings) => void }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tổng tiền">
          <input value={value.budget} onChange={(e) => onChange({ ...value, budget: e.target.value.slice(0, 20) })} placeholder="1tr" aria-label="Tổng tiền" autoComplete="off" autoCapitalize="off" className={`${FIELD} font-mono`} />
        </Field>
        <Field label="Số bao">
          <input value={value.count} onChange={(e) => onChange({ ...value, count: e.target.value.replace(/\D/g, '').slice(0, 3) })} inputMode="numeric" placeholder="10" aria-label="Số bao" autoComplete="off" className={`${FIELD} font-mono`} />
        </Field>
      </div>
      <Field label="Bao nhỏ nhất" hint="Không bao nào ít hơn số này.">
        <input value={value.min} onChange={(e) => onChange({ ...value, min: e.target.value.slice(0, 20) })} placeholder="20k" aria-label="Bao nhỏ nhất" autoComplete="off" autoCapitalize="off" className={`${FIELD} font-mono`} />
      </Field>
      <div>
        <p className="mb-1.5 text-xs text-fg/70">Làm tròn tới</p>
        <Switch label="Làm tròn tới" value={String(value.step)} options={STEP_OPTIONS} onChange={(v) => onChange({ ...value, step: Number(v) as Step })} />
      </div>
      <div className="rounded-xl border border-border bg-background p-3">
        <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 text-sm text-fg">
          <span>Một bao đặc biệt <span className="text-fg/60">(bao lớn nhất khay)</span></span>
          <input type="checkbox" data-special checked={value.special} onChange={(e) => onChange({ ...value, special: e.target.checked })} className="h-5 w-5 shrink-0 accent-accent" />
        </label>
        {value.special && (
          <div className="mt-2 flex items-center gap-2" role="group" aria-label="Phần của bao đặc biệt">
            <span className="shrink-0 text-xs text-fg/70">Chiếm</span>
            {SHARES.map((s) => (
              <button key={s} type="button" data-share={s} aria-pressed={value.share === s} onClick={() => onChange({ ...value, share: s })}
                className={`min-h-[40px] flex-1 rounded-lg border font-mono text-sm font-semibold transition-colors ${FOCUS} ${value.share === s ? 'border-accent bg-accent text-white' : 'border-border bg-surface text-fg/80'}`}>
                {s}%
              </button>
            ))}
            <span className="shrink-0 text-xs text-fg/70">tổng tiền</span>
          </div>
        )}
      </div>
    </div>
  )
}

export default function LiXiPage() {
  const [game, setGame] = useState<LiXi | null>(null)
  const [roll, setRoll] = useState(0)
  const [showing, setShowing] = useState<number | null>(null)
  const [sheet, setSheet] = useState<'rules' | 'undo' | 'end' | null>(null)
  const busy = useRef(false)
  const { copied, copy } = useCopyToClipboard()

  useEffect(() => { setGame(readGame()) }, [])

  const update = useCallback((next: LiXi) => {
    setGame(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage full */ }
  }, [])

  const chime = useChime(game?.muted ?? true)

  // The random tray is rolled as the host types, so what they see is exactly what gets sealed.
  const random = game?.random
  const rolling = game?.phase === 'setup' && game.mode === 'random'
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `roll` is the "Chia lại" button: same settings, new split
  const draft = useMemo<Split | null>(() => (rolling && random ? planRandom(random, randomInt) : null), [rolling, random, roll])

  if (!game) {
    return <ToolShell name="Bốc Lì Xì" icon="🧧" description={DESCRIPTION}><div className="mx-auto h-64 max-w-xl rounded-2xl border border-border bg-surface" /></ToolShell>
  }

  const people = peopleList(game.people)
  const plan: Split = game.mode === 'manual' ? manualAmounts(game.rows) : draft ?? { ok: false, error: '' }
  const planTotal = plan.ok ? plan.amounts.reduce((a, b) => a + b, 0) : 0
  const total = game.tray.length
  const left = sealedCount(game)
  const turn = currentName(game)
  const lastOpened = game.opened.length > 0 ? game.opened[game.opened.length - 1] : null
  const shown = showing !== null ? game.tray[showing] : null
  const summary = summarize(game)

  function start() {
    if (!game || !plan.ok) return
    busy.current = false
    update(startDraw(game, plan.amounts, randomInt))
    window.scrollTo({ top: 0 })
  }

  function open(index: number) {
    if (!game || busy.current || showing !== null) return
    const next = openEnvelope(game, index, randomInt)
    if (next === game) return
    busy.current = true
    update(next)
    setShowing(index)
    chime()
  }

  function closeReveal() {
    busy.current = false
    setShowing(null)
  }

  return (
    <ToolShell name="Bốc Lì Xì" icon="🧧" description={DESCRIPTION}>
      <div className="mx-auto max-w-xl space-y-3">
        <div className="-mt-1 flex items-center justify-between gap-2">
          <p className="min-w-0 text-xs leading-relaxed text-fg/70">Tool chỉ bốc thăm cho vui — tiền thật trao tay hoặc chuyển khoản ở ngoài.</p>
          <div className="flex shrink-0 gap-1">
            <button type="button" onClick={() => setSheet('rules')} className={QUIET}>Cách chơi</button>
            <button type="button" data-mute aria-pressed={!game.muted} aria-label={game.muted ? 'Bật âm thanh' : 'Tắt âm thanh'} onClick={() => update({ ...game, muted: !game.muted })} className={`${QUIET} w-10 !px-0 text-base`}>
              {game.muted ? '🔇' : '🔊'}
            </button>
          </div>
        </div>

        {game.phase === 'setup' && (
          <>
            <Panel title="Chuẩn bị khay" aside={plan.ok ? <span data-plan className="font-mono text-xs text-fg/70">{plan.amounts.length} bao · {formatMoney(planTotal)}</span> : undefined}>
              <Switch label="Cách xếp khay" value={game.mode} options={MODES} onChange={(mode) => update({ ...game, mode })} />
              <div className="mt-4">
                {game.mode === 'manual'
                  ? <ManualRows rows={game.rows} onChange={(rows) => update({ ...game, rows })} />
                  : <RandomForm value={game.random} onChange={(next) => update({ ...game, random: next })} />}
              </div>

              {!plan.ok && plan.error && <p role="status" data-error className={`mt-3 ${WARN}`}>{plan.error}</p>}

              {plan.ok && game.mode === 'random' && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-xs text-fg/70">Các bao sẽ có trong khay</p>
                    <button type="button" data-reroll onClick={() => setRoll(roll + 1)} className={`${QUIET} text-accent-soft`}>↻ Chia lại</button>
                  </div>
                  <ul data-preview className="flex flex-wrap gap-1.5">
                    {plan.amounts.slice().sort((a, b) => b - a).map((a, i) => (
                      <li key={i} className={`rounded-lg border px-2 py-1 font-mono text-xs ${i === 0 && game.random.special ? 'border-accent bg-accent/15 font-semibold text-fg' : 'border-border bg-background text-fg/80'}`}>{shortMoney(a)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {plan.ok && (
                <p className="mt-3 text-sm text-fg/80">
                  Tổng cộng <span className="font-mono font-semibold text-fg">{plan.amounts.length}</span> bao, <span className="font-mono font-semibold text-fg">{formatMoney(planTotal)}</span>.
                </p>
              )}
            </Panel>

            <Panel title="Người bốc" aside={<span className="font-mono text-xs text-fg/60">{people.length > 0 ? `${people.length} người` : 'không bắt buộc'}</span>}>
              <textarea value={game.people} onChange={(e) => update({ ...game, people: e.target.value.slice(0, PEOPLE_TEXT_MAX) })} rows={3} aria-label="Tên người bốc" placeholder={'Bé Na, Bin, Chị Hai, Cậu Út…\n(cách nhau bằng dấu phẩy hoặc xuống dòng)'} className={`${FIELD} resize-y py-2.5 leading-relaxed`} />
              <p data-people-hint className="mt-2 text-xs leading-relaxed text-fg/60">
                {people.length === 0 ? 'Bỏ trống thì máy gọi “Người thứ 1, 2…”.'
                  : !plan.ok ? 'Máy gọi tên theo đúng thứ tự này.'
                  : people.length > plan.amounts.length ? `Có ${people.length} người mà chỉ ${plan.amounts.length} bao — ${people.length - plan.amounts.length} người cuối sẽ không có bao.`
                  : people.length < plan.amounts.length ? `Có ${plan.amounts.length} bao cho ${people.length} người — hết vòng thì quay lại người đầu.`
                  : 'Vừa đủ mỗi người một bao.'}
              </p>
            </Panel>

            <button type="button" data-start disabled={!plan.ok} onClick={start} className={`${PRIMARY} w-full !min-h-[52px] !text-base`}>
              {plan.ok ? `Xáo ${plan.amounts.length} bao và bắt đầu bốc` : 'Xếp khay xong mới bốc được'}
            </button>
            <p className="text-center text-xs text-fg/60">Tối đa {MAX_ENVELOPES} bao một khay. Bắt đầu rồi thì không ai xem được trong bao có gì.</p>
          </>
        )}

        {game.phase === 'draw' && (
          <>
            <section className="rounded-2xl border border-border bg-surface p-3 sm:p-5">
              <div className="flex items-center justify-between gap-3 px-1 sm:px-0">
                <div className="min-w-0">
                  <p className="text-xs text-fg/60">{left > 0 ? 'Lượt của' : 'Khay đã hết bao'}</p>
                  <h2 data-turn className="truncate font-display text-xl font-semibold text-fg" aria-live="polite">{left > 0 ? turn : 'Bốc xong rồi!'}</h2>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs text-fg/60">Còn lại</p>
                  <p className="font-mono text-xl font-semibold text-fg"><span data-left>{left}</span><span className="text-sm font-normal text-fg/60">/{total} bao</span></p>
                </div>
              </div>
              {left > 0 && <p className="mt-1 px-1 text-xs text-fg/60 sm:px-0">Chọn một bao bất kỳ — mỗi lượt chỉ được bốc một bao.</p>}

              <ul data-tray className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
                {game.tray.map((e, i) => (
                  <li key={i} className="min-w-0">
                    {e.by === null ? (
                      <button type="button" data-env={i} onClick={() => open(i)} aria-label={`Bao số ${i + 1}, chưa mở`}
                        className={`flex aspect-[4/5] w-full touch-manipulation select-none flex-col items-center justify-center rounded-2xl border border-border bg-background transition hover:border-accent/60 active:scale-95 ${FOCUS}`}>
                        <span aria-hidden="true" className="text-[42px] leading-none">🧧</span>
                        <span className="mt-1.5 font-mono text-xs text-fg/60">{i + 1}</span>
                      </button>
                    ) : (
                      <div data-opened={i} className={`flex aspect-[4/5] w-full flex-col items-center justify-center rounded-2xl border px-1 text-center ${i === lastOpened ? 'border-accent bg-accent/15 motion-safe:animate-pop-in' : 'border-accent/30 bg-accent/[0.06]'}`}>
                        <span className="w-full truncate text-[11px] leading-tight text-fg/70">{e.by}</span>
                        <span className="mt-1 w-full truncate font-mono text-[13px] font-semibold leading-tight text-fg">{shortMoney(e.amount)}</span>
                        <span className="mt-1 font-mono text-[10px] text-fg/50">bao {i + 1}</span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              {left === 0 && (
                <button type="button" data-finish onClick={() => update(finish(game))} className={`${PRIMARY} mt-4 w-full !min-h-[52px] !text-base`}>Xem tổng kết</button>
              )}
            </section>

            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" data-undo disabled={game.opened.length === 0} onClick={() => setSheet('undo')} className={SECONDARY}>Hoàn tác lượt vừa rồi</button>
              {left > 0 && <button type="button" data-end onClick={() => setSheet('end')} className={SECONDARY}>Kết thúc sớm</button>}
            </div>
          </>
        )}

        {game.phase === 'done' && (
          <>
            <Panel title="Tổng kết" aside={<span className="font-mono text-xs text-fg/60">{game.opened.length}/{total} bao</span>}>
              {summary.rows.length === 0 ? (
                <p className="text-sm text-fg/60">Chưa ai bốc bao nào.</p>
              ) : (
                <ol data-summary className="divide-y divide-border rounded-xl border border-border bg-background px-3">
                  {summary.rows.map((r, i) => (
                    <li key={r.name} data-line={r.name} className="flex min-h-[48px] items-center gap-2 py-1.5 text-sm">
                      <span className="w-6 shrink-0 text-center font-mono text-xs text-fg/50">{r.top ? <span role="img" aria-label="Lớn nhất" className="text-base">👑</span> : i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate ${r.top ? 'font-semibold text-fg' : 'text-fg/90'}`}>{r.name}</span>
                        {r.amounts.length > 1 && <span className="block truncate font-mono text-[11px] text-fg/60">{r.amounts.map(shortMoney).join(' + ')}</span>}
                      </span>
                      <span className={`shrink-0 font-mono ${r.top ? 'text-base font-bold text-accent-soft' : 'font-semibold text-fg'}`}>{formatMoney(r.total)}</span>
                    </li>
                  ))}
                </ol>
              )}
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-fg/70">Tổng đã phát</dt><dd data-handed className="font-mono font-semibold text-fg">{formatMoney(summary.handed)}</dd></div>
                {summary.leftCount > 0 && (
                  <div className="flex justify-between gap-3"><dt className="text-fg/70">Còn trong khay ({summary.leftCount} bao)</dt><dd data-leftover className="font-mono text-fg/80">{formatMoney(summary.leftTotal)}</dd></div>
                )}
              </dl>
              {summary.leftCount > 0 && (
                <p className="mt-2 break-words text-xs text-fg/60">Bao chưa ai bốc: <span data-leftover-list className="font-mono">{groupAmounts(game.tray.filter((e) => e.by === null).map((e) => e.amount))}</span></p>
              )}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" data-copy disabled={summary.rows.length === 0} onClick={() => void copy(resultText(game))} className={`${SECONDARY} !min-h-[52px]`}>{copied ? '✓ Đã copy' : 'Copy kết quả'}</button>
                <button type="button" data-new onClick={() => update(newTray(game))} className={`${PRIMARY} !min-h-[52px]`}>Chơi khay mới</button>
              </div>
            </Panel>
            <p className="text-center text-xs text-fg/60">“Chơi khay mới” giữ nguyên danh sách người và cách xếp khay.</p>
          </>
        )}
      </div>

      {shown && shown.by !== null && showing !== null && (
        <Sheet title={`${shown.by} bốc được`} onClose={closeReveal}>
          <div data-reveal className="flex flex-col items-center text-center motion-safe:animate-pop-in">
            <span aria-hidden="true" className="text-6xl leading-none">🧧</span>
            <p data-amount className="mt-3 break-all font-mono text-4xl font-bold text-fg">{formatMoney(shown.amount)}</p>
            {isJackpot(game, showing) && <p data-jackpot className="mt-2 rounded-full border border-accent bg-accent/15 px-3 py-1 text-sm font-semibold text-fg">🎉 Bao lớn nhất khay!</p>}
            <p data-wish className="mt-3 text-base leading-relaxed text-accent-soft">{WISHES[shown.wish] ?? WISHES[0]}</p>
            <p className="mt-1 font-mono text-xs text-fg/50">bao số {showing + 1}</p>
          </div>
          <button type="button" data-next onClick={closeReveal} className={`${PRIMARY} mt-5 w-full !min-h-[52px] !text-base`}>
            {left > 0 ? `Xong — tới lượt ${turnName(people, game.opened.length)}` : 'Xong — hết bao rồi'}
          </button>
        </Sheet>
      )}
      {sheet === 'rules' && (
        <Sheet title="Cách chơi" onClose={() => setSheet(null)}>
          <Rules />
          <button type="button" onClick={() => setSheet(null)} className={`${PRIMARY} mt-4 w-full`}>Đã hiểu</button>
        </Sheet>
      )}
      {sheet === 'undo' && lastOpened !== null && (
        <Sheet title="Hoàn tác lượt vừa rồi?" onClose={() => setSheet(null)}>
          <p className="text-sm leading-relaxed text-fg/80">
            Bao số <span className="font-mono text-fg">{lastOpened + 1}</span> của <b className="text-fg">{game.tray[lastOpened].by}</b> được dán lại và tới lượt người đó bốc lại. Các bao chưa mở sẽ được xáo lại để không ai biết bao nào có gì.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setSheet(null)} className={SECONDARY}>Thôi</button>
            <button type="button" data-undo-yes onClick={() => { update(undoLast(game, randomInt)); setSheet(null) }} className={PRIMARY}>Hoàn tác</button>
          </div>
        </Sheet>
      )}
      {sheet === 'end' && (
        <Sheet title="Kết thúc sớm?" onClose={() => setSheet(null)}>
          <p className="text-sm leading-relaxed text-fg/80">Còn <span className="font-mono text-fg">{left}</span> bao chưa ai bốc. Kết thúc thì các bao này được mở ra trong bảng tổng kết và không bốc tiếp được nữa.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setSheet(null)} className={SECONDARY}>Bốc tiếp</button>
            <button type="button" data-end-yes onClick={() => { update(finish(game)); setSheet(null) }} className={PRIMARY}>Kết thúc</button>
          </div>
        </Sheet>
      )}
    </ToolShell>
  )
}
