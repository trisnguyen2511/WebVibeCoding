'use client'
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FIELD, FOCUS, PRIMARY, QUIET, SECONDARY, Panel, Sheet, Switch } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import {
  AUTO_SECONDS, CALL_OUTS, MAX_NUMBER, MAX_TICKET_NO,
  callNumber, callOut, checkTicket, drawNext, makeRoom, newGame, numberWords, openRoom, parseTicketNo, setSettings, undoCall,
  type AutoSeconds, type LoTo,
} from '@/lib/lo-to'
import { randomInt } from '@/lib/password'
import { useWakeLock } from '@/lib/use-wake-lock'
import { TicketGrid } from './ticket'
import { useVoice } from './use-voice'

const OK = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 [[data-theme=light]_&]:text-emerald-700'
const NO = 'border-red-500/40 bg-red-500/10 text-red-300 [[data-theme=light]_&]:text-red-600'
const AUTO_OPTIONS = AUTO_SECONDS.map((s) => [String(s), s === 0 ? 'Tắt' : `${s} giây`] as const)
const BOARD = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1)

/** The caller's check: the player's ticket re-created from its number, with the called numbers lit. */
function CheckSheet({ room, called, onClose }: { room: string; called: number[]; onClose: () => void }) {
  const [text, setText] = useState('')
  const no = parseTicketNo(text)
  const check = no === null ? null : checkTicket(room, no, called)
  const closest = check ? check.rows.slice().sort((a, b) => a.missing.length - b.missing.length)[0] : null
  return (
    <Sheet title="Kiểm tra vé" onClose={onClose}>
      <label className="block">
        <span className="mb-1.5 block text-xs text-fg/70">Số vé người chơi đọc lên (ghi ở đầu tờ dò)</span>
        <input
          data-check-input
          value={text}
          onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 4))}
          inputMode="numeric"
          autoComplete="off"
          placeholder="Ví dụ: 27"
          className={`${FIELD} font-mono text-lg`}
        />
      </label>
      {text !== '' && no === null && <p className="mt-2 text-xs text-fg/60">Số vé từ 1 đến {MAX_TICKET_NO}.</p>}
      {check && no !== null && closest && (
        <div className="mt-4 space-y-3">
          <div data-verdict={check.win ? 'win' : 'no'} role="status" className={`rounded-xl border p-3 ${check.win ? OK : NO}`}>
            {check.win ? (
              <>
                <p className="font-display text-xl font-bold">KINH thật! 🎉</p>
                {check.rows.map((row, r) => row.wonAt !== null && (
                  <p key={r} className="mt-1 text-sm">
                    Hàng {r + 1} — đủ từ lượt kêu thứ <span className="font-mono font-semibold">{row.wonAt}</span>
                    <span className="block font-mono text-base font-semibold">{row.numbers.join(' · ')}</span>
                  </p>
                ))}
              </>
            ) : (
              <>
                <p className="font-display text-xl font-bold">Chưa kinh</p>
                <p className="mt-1 text-sm">
                  Hàng gần nhất còn thiếu{' '}
                  <span className="font-mono font-semibold">{closest.missing.join(' · ')}</span>
                  {called.length === 0 ? ' — chưa kêu số nào.' : '.'}
                </p>
              </>
            )}
          </div>
          <p className="text-xs text-fg/60">Vé <span className="font-mono">{no}</span> — số đã kêu được tô màu.</p>
          <TicketGrid ticket={check.ticket} lit={called} glow={check.rows.map((row, r) => (row.wonAt !== null ? r : -1)).filter((r) => r >= 0)} label={`Vé ${no}`} />
        </div>
      )}
      <button type="button" onClick={onClose} className={`${SECONDARY} mt-5 w-full`}>Xong</button>
    </Sheet>
  )
}

function InviteSheet({ room, onClose }: { room: string; onClose: () => void }) {
  const [url, setUrl] = useState('')
  const { copied, copy } = useCopyToClipboard()
  useEffect(() => { setUrl(`${window.location.origin}/tools/lo-to?phong=${room}&vai=choi`) }, [room])
  return (
    <Sheet title="Mời người chơi" onClose={onClose}>
      <p className="text-sm text-fg/70">Mỗi người quét mã bằng điện thoại của mình để nhận tờ dò riêng.</p>
      <div className="mx-auto mt-4 h-56 w-56 rounded-2xl bg-white p-3">
        {url && <QRCodeSVG value={url} className="h-full w-full" bgColor="#FFFFFF" fgColor="#08080E" />}
      </div>
      <p className="mt-4 text-center text-xs text-fg/60">hoặc mở Lô Tô, chọn “Tôi chơi” và nhập mã phòng</p>
      <p data-room-big className="mt-1 pl-[0.3em] text-center font-mono text-4xl font-bold tracking-[0.3em] text-fg">{room}</p>
      <button type="button" onClick={() => copy(url)} disabled={!url} className={`${SECONDARY} mt-5 w-full`}>
        {copied ? '✓ Đã copy link' : 'Copy link mời'}
      </button>
    </Sheet>
  )
}

export function Caller({ game, room, update, onSwitchRole, onRules }: {
  game: LoTo
  room: string
  update: (change: (g: LoTo) => LoTo) => void
  onSwitchRole: () => void
  onRules: () => void
}) {
  const { called } = game.caller
  const { muted, plain, auto } = game.settings
  const [sheet, setSheet] = useState<'check' | 'invite' | 'new' | null>(null)
  const [running, setRunning] = useState(false)
  const [line, setLine] = useState<{ n: number; text: string } | null>(null)
  const voice = useVoice()
  useWakeLock(true) // the caller's device lies on the table: keep its screen on
  const latest = useRef(game)
  useEffect(() => { latest.current = game })

  const current = called.length > 0 ? called[called.length - 1] : null
  const previous = called.slice(-6, -1).reverse()
  const left = MAX_NUMBER - called.length
  const { say, hush } = voice

  const callNext = useCallback(() => {
    const g = latest.current
    const n = drawNext(g.caller.called, randomInt)
    if (n === null) { setRunning(false); return }
    const text = callOut(n, randomInt(CALL_OUTS.length), g.settings.plain)
    update((x) => callNumber(x, n))
    setLine({ n, text })
    if (!g.settings.muted) say(text)
  }, [say, update])

  // Auto-call: one timer per number; a sheet on top (checking a ticket) holds the next call back.
  useEffect(() => {
    if (!running || auto === 0 || sheet !== null) return
    if (left === 0) { setRunning(false); return }
    const timer = setTimeout(callNext, auto * 1000)
    return () => clearTimeout(timer)
  }, [running, auto, sheet, left, callNext])

  const undo = () => { hush(); setLine(null); update(undoCall) }
  const restart = (freshRoom: boolean) => {
    hush()
    setRunning(false)
    setLine(null)
    update((g) => (freshRoom ? openRoom(g, makeRoom(randomInt)) : newGame(g)))
    setSheet(null)
  }
  const pickAuto = (value: string) => {
    const seconds = AUTO_SECONDS.filter((s) => String(s) === value)[0] ?? 0
    update((g) => setSettings(g, { auto: seconds as AutoSeconds }))
    setRunning(seconds !== 0)
  }

  const caption = current === null ? 'Bấm “Kêu số tiếp” để bắt đầu' : line && line.n === current ? line.text : `Số ${numberWords(current)}`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-invite onClick={() => setSheet('invite')} className={`${SECONDARY} flex items-center gap-2`}>
          <span className="text-xs text-fg/60">Phòng</span>
          <span data-room className="font-mono text-base font-bold tracking-widest text-fg">{room}</span>
          <span className="text-xs text-accent-soft">Mời</span>
        </button>
        <span className="flex-1" />
        <button type="button" onClick={onRules} className={QUIET}>Luật chơi</button>
        <button type="button" onClick={onSwitchRole} className={QUIET}>Đổi vai</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-surface p-4 text-center sm:p-5">
            <p className="text-xs text-fg/60">
              Đã kêu <span data-count className="font-mono text-fg">{called.length}</span> · còn{' '}
              <span data-left className="font-mono text-fg">{left}</span> số
            </p>
            <div
              key={current ?? 'none'}
              data-current={current ?? ''}
              aria-live="polite"
              aria-label={current === null ? 'Chưa kêu số nào' : `Số ${current}, ${numberWords(current)}`}
              className="mx-auto mt-3 flex h-44 w-44 items-center justify-center rounded-full border-4 border-accent bg-background font-mono text-[5.5rem] font-bold leading-none text-fg shadow-[0_0_32px_rgba(124,58,237,0.35)] motion-safe:animate-fade-in sm:h-52 sm:w-52 sm:text-[6.5rem]"
            >
              {current ?? '–'}
            </div>
            <p data-caption className="mx-auto mt-3 flex min-h-[40px] max-w-sm items-center justify-center text-sm text-fg/80">{caption}</p>
            <div className="mt-2 flex min-h-[40px] items-center justify-center gap-2" aria-label="Năm số vừa kêu trước đó">
              {previous.length === 0 && <span className="text-xs text-fg/45">Các số vừa kêu sẽ hiện ở đây</span>}
              {previous.map((n, i) => (
                <span key={n} data-prev={n} className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background font-mono text-sm font-semibold text-fg" style={{ opacity: 1 - i * 0.14 }}>
                  {n}
                </span>
              ))}
            </div>
          </section>

          <button type="button" data-call onClick={callNext} disabled={left === 0} className={`${PRIMARY} w-full !min-h-[64px] !rounded-2xl !text-lg`}>
            {left === 0 ? 'Đã kêu hết 90 số' : 'Kêu số tiếp'}
          </button>

          <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <div>
              <p className="mb-1.5 text-xs text-fg/70">Tự kêu sau mỗi</p>
              <Switch label="Tự kêu số" value={String(auto)} options={AUTO_OPTIONS} onChange={pickAuto} />
            </div>
            {auto !== 0 && (
              <button type="button" data-auto-toggle aria-pressed={running} onClick={() => setRunning((r) => !r)} disabled={left === 0} className={`${SECONDARY} w-full`}>
                {running ? `⏸ Tạm dừng (đang tự kêu mỗi ${auto} giây)` : '▶ Tiếp tục tự kêu'}
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" data-mute aria-pressed={!muted} onClick={() => { if (!muted) hush(); update((g) => setSettings(g, { muted: !muted })) }} className={SECONDARY}>
                {muted ? '🔇 Tắt tiếng' : '🔊 Có tiếng'}
              </button>
              <button type="button" data-plain aria-pressed={!plain} onClick={() => update((g) => setSettings(g, { plain: !plain }))} className={SECONDARY}>
                {plain ? 'Chỉ đọc số' : '🎶 Có lời rao'}
              </button>
            </div>
            {(voice.state === 'none' || voice.state === 'no-vi' || voice.state === 'unsure') && (
              <p data-voice-note className="text-xs text-fg/60">
                {voice.state === 'none' ? 'Trình duyệt này không đọc được thành tiếng'
                  : voice.state === 'no-vi' ? 'Máy này chưa có giọng đọc tiếng Việt'
                  : 'Nếu không nghe thấy tiếng thì máy này chưa cài giọng đọc tiếng Việt'} — số vẫn hiện trên màn hình, bạn kêu giúp nhé.
              </p>
            )}
            <button type="button" data-undo onClick={undo} disabled={called.length === 0} className={`${QUIET} w-full`}>
              ↩ Kêu nhầm — lùi lại một số
            </button>
          </section>
        </div>

        <div className="space-y-4">
          <Panel title="Bảng số" aside={<span className="text-xs text-fg/60">số đã kêu được tô màu</span>}>
            <div data-board className="grid grid-cols-10 gap-1">
              {BOARD.map((n) => {
                const on = called.indexOf(n) >= 0
                return (
                  <span
                    key={n}
                    data-b={n}
                    data-on={on || undefined}
                    className={`flex aspect-square items-center justify-center rounded-md font-mono text-sm font-bold sm:text-base ${
                      n === current ? 'bg-accent text-white ring-2 ring-accent-soft ring-offset-2 ring-offset-surface'
                        : on ? 'bg-accent/80 text-white'
                        : 'border border-border bg-background text-fg/45'
                    }`}
                  >
                    {n}
                  </span>
                )
              })}
            </div>
            {called.length > 0 && (
              <details className="mt-3">
                <summary className={`cursor-pointer rounded-lg py-2.5 text-xs text-fg/70 hover:text-fg ${FOCUS}`}>Thứ tự đã kêu ({called.length} số)</summary>
                <p data-order className="break-words font-mono text-sm leading-relaxed text-fg/80">{called.join(' · ')}</p>
              </details>
            )}
          </Panel>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" data-check onClick={() => setSheet('check')} className={`${PRIMARY} !min-h-[52px]`}>“Kinh!” — dò vé</button>
            <button type="button" data-new onClick={() => setSheet('new')} className={`${SECONDARY} !min-h-[52px]`}>Ván mới</button>
          </div>
        </div>
      </div>

      {sheet === 'check' && <CheckSheet room={room} called={called} onClose={() => setSheet(null)} />}
      {sheet === 'invite' && <InviteSheet room={room} onClose={() => setSheet(null)} />}
      {sheet === 'new' && (
        <Sheet title="Bắt đầu ván mới?" onClose={() => setSheet(null)}>
          <p className="text-sm text-fg/70">
            {called.length > 0 ? <>Xoá <span className="font-mono text-fg">{called.length}</span> số đã kêu. </> : null}
            Giữ phòng thì mọi người giữ nguyên tờ dò, chỉ cần bấm “Xoá hết dấu” trên máy mình. Đổi phòng thì ai cũng phải quét mã lại để nhận vé mới.
          </p>
          <div className="mt-5 space-y-2">
            <button type="button" data-new-keep onClick={() => restart(false)} className={`${PRIMARY} w-full`}>Ván mới, giữ phòng <span className="font-mono">{room}</span></button>
            <button type="button" data-new-room onClick={() => restart(true)} className={`${SECONDARY} w-full`}>Ván mới, đổi phòng khác</button>
            <button type="button" onClick={() => setSheet(null)} className={`${QUIET} w-full ${FOCUS}`}>Thôi, chơi tiếp</button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
