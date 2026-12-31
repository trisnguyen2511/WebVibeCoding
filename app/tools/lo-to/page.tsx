'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Caller } from '@/components/lo-to/caller'
import { Player } from '@/components/lo-to/player'
import { ToolShell } from '@/components/tool-shell'
import { FIELD, PRIMARY, QUIET, Sheet } from '@/components/tool-ui'
import {
  MAX_TICKETS, ROOM_LENGTH,
  emptyGame, freshTicketNo, joinRoom, makeRoom, normalizeRoom, openRoom, sanitize, setRole,
  type LoTo,
} from '@/lib/lo-to'
import { randomInt } from '@/lib/password'

const KEY = 'wv-lo-to'

function readGame(): LoTo {
  try { return sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return emptyGame() }
}

/** Enters a room as a player; a room the player is already in keeps its tickets and marks. */
function enter(g: LoTo, room: string): LoTo {
  const no = freshTicketNo([], randomInt)
  return setRole(no === null ? g : joinRoom(g, room, no), 'player')
}

function Rules({ onClose }: { onClose: () => void }) {
  const items = [
    'Một máy làm người kêu số, đặt giữa bàn hoặc chiếu lên TV. Mỗi người chơi mở tờ dò trên điện thoại của mình.',
    `Người chơi quét mã QR hoặc nhập mã phòng để nhận vé. Mỗi vé có 15 số, mỗi hàng ngang 5 số. Một người cầm tối đa ${MAX_TICKETS} vé.`,
    'Người kêu rút lần lượt các số từ 1 đến 90, không trùng. Nghe thấy số nào có trên vé thì chạm vào số đó để dò.',
    'Ai đủ trước một hàng ngang 5 số thì hô “Kinh!” và đọc số vé của mình.',
    'Người kêu bấm “dò vé”, nhập số vé đó: máy hiện lại đúng tờ dò và cho biết kinh thật hay kinh nhầm.',
    'Điện thoại của người chơi không biết số nào đã kêu — phải tự nghe và tự dò, y như dò giấy.',
    'Chơi cho vui ngày Tết, không ăn tiền.',
  ]
  return (
    <Sheet title="Luật chơi Lô Tô" onClose={onClose}>
      <ol className="list-decimal space-y-2 pl-5 text-sm text-fg/80">
        {items.map((text) => <li key={text}>{text}</li>)}
      </ol>
      <button type="button" onClick={onClose} className={`${PRIMARY} mt-5 w-full`}>Đã hiểu</button>
    </Sheet>
  )
}

export default function LoToPage() {
  const [game, setGame] = useState<LoTo | null>(null)
  const [rules, setRules] = useState(false)
  const [code, setCode] = useState('')
  const [note, setNote] = useState('')
  const latest = useRef<LoTo>(emptyGame())

  const update = useCallback((change: (g: LoTo) => LoTo) => {
    const next = change(latest.current)
    if (next === latest.current) return
    latest.current = next
    setGame(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage full */ }
  }, [])

  // Saved game first, then the invitation link (?phong=XXXX&vai=choi). The link is untrusted: only a real code gets in.
  useEffect(() => {
    let g = readGame()
    let changed = false
    try {
      const params = new URLSearchParams(window.location.search)
      const rawRoom = params.get('phong')
      const role = params.get('vai')
      if (rawRoom !== null) {
        const room = normalizeRoom(rawRoom)
        if (room === null) setNote('Link mời có mã phòng không hợp lệ. Hãy quét lại mã QR trên máy người kêu, hoặc nhập mã phòng bên dưới.')
        else if (role === 'keu') { g = setRole(openRoom(g, room), 'caller'); changed = true }
        else { g = enter(g, room); changed = true }
        if (room === null && g.role === 'player') g = setRole(g, null)
      } else if (role === 'choi' && g.player.room !== null) { g = setRole(g, 'player'); changed = true }
      if (rawRoom !== null || role !== null) window.history.replaceState(null, '', window.location.pathname)
    } catch { /* no usable link: carry on with the saved game */ }
    latest.current = g
    setGame(g)
    setCode(g.player.room ?? '')
    if (changed) { try { localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* storage full */ } }
  }, [])

  const typed = normalizeRoom(code)
  const beCaller = () => update((g) => setRole(g.caller.room === null ? openRoom(g, makeRoom(randomInt)) : g, 'caller'))
  const bePlayer = () => { if (typed !== null) { setNote(''); update((g) => enter(g, typed)) } }
  const leave = () => { setCode(latest.current.player.room ?? ''); update((g) => setRole(g, null)) }

  const callerRoom = game?.caller.room ?? null
  const playerRoom = game?.player.room ?? null

  return (
    <ToolShell name="Lô Tô" icon="🎟️" description="Lô tô hội chợ ngày Tết: một máy kêu số, mỗi người một tờ dò trên điện thoại">
      {game === null ? (
        <div className="h-64 rounded-2xl border border-border bg-surface motion-safe:animate-pulse" aria-hidden="true" />
      ) : game.role === 'caller' && callerRoom !== null ? (
        <Caller game={game} room={callerRoom} update={update} onSwitchRole={leave} onRules={() => setRules(true)} />
      ) : game.role === 'player' && playerRoom !== null ? (
        <Player game={game} room={playerRoom} update={update} onSwitchRole={leave} onRules={() => setRules(true)} />
      ) : (
        <div className="mx-auto max-w-2xl space-y-4">
          {note && <p data-note role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300 [[data-theme=light]_&]:text-amber-700">{note}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="flex flex-col rounded-2xl border border-border bg-surface p-5">
              <p className="text-4xl" aria-hidden="true">📣</p>
              <h2 className="mt-2 font-display text-xl font-semibold text-fg">Tôi kêu số</h2>
              <p className="mt-1 flex-1 text-sm text-fg/70">Máy này rút số, đọc thành tiếng và hiện bảng 90 số. Đặt giữa bàn hoặc chiếu lên TV.</p>
              <button type="button" data-be-caller onClick={beCaller} className={`${PRIMARY} mt-4 w-full !min-h-[52px] !text-base`}>
                {callerRoom !== null && game.caller.called.length > 0 ? `Kêu tiếp phòng ${callerRoom}` : 'Mở phòng kêu số'}
              </button>
            </section>
            <form className="flex flex-col rounded-2xl border border-border bg-surface p-5" onSubmit={(e) => { e.preventDefault(); bePlayer() }}>
              <p className="text-4xl" aria-hidden="true">🎟️</p>
              <h2 className="mt-2 font-display text-xl font-semibold text-fg">Tôi chơi</h2>
              <p className="mt-1 flex-1 text-sm text-fg/70">Nhận tờ dò riêng trên máy này. Quét mã QR của người kêu, hoặc nhập mã phòng {ROOM_LENGTH} ký tự.</p>
              <label className="mt-4 block">
                <span className="mb-1.5 block text-xs text-fg/70">Mã phòng</span>
                <input
                  data-code
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_LENGTH))}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="VD: K7M2"
                  className={`${FIELD} font-mono text-lg tracking-[0.3em]`}
                />
              </label>
              {code.length === ROOM_LENGTH && typed === null && <p data-code-bad className="mt-1.5 text-xs text-fg/60">Mã phòng không có chữ I, O và số 0, 1 — xem lại trên máy người kêu.</p>}
              <button type="submit" data-be-player disabled={typed === null} className={`${PRIMARY} mt-3 w-full !min-h-[52px] !text-base`}>
                {typed !== null && typed === playerRoom ? 'Dò tiếp vé của tôi' : 'Nhận vé'}
              </button>
            </form>
          </div>
          <button type="button" onClick={() => setRules(true)} className={`${QUIET} w-full`}>Luật chơi</button>
        </div>
      )}
      {rules && <Rules onClose={() => setRules(false)} />}
    </ToolShell>
  )
}
