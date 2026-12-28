'use client'
import { useEffect, useState } from 'react'
import { ChevronDown, Dices, History, LayoutGrid, Maximize2, Minimize2, SlidersHorizontal, Table2, Timer, Undo2, UserPlus } from 'lucide-react'
import { Counter } from '@/components/score-board/counter'
import { Dice } from '@/components/score-board/dice'
import { Rounds } from '@/components/score-board/rounds'
import { RoundSheet } from '@/components/score-board/round-sheet'
import { BoardSettings } from '@/components/score-board/settings'
import { ShareResult, SharedView } from '@/components/score-board/share'
import { AddPlayersSheet, AmountSheet, BoardsSheet, HistorySheet, PlayerSheet } from '@/components/score-board/sheets'
import { TurnTimer } from '@/components/score-board/turn-timer'
import { FIELD, FOCUS, PRIMARY, Panel, SECONDARY } from '@/components/tool-ui'
import { ToolShell } from '@/components/tool-shell'
import { MAX_BOARDS, MAX_PLAYERS, MIN_PLAYERS, SCORES_KEY, addEntry, addPlayers, emptyStore, knownGroups, newGame, newId, nextStep, press, removePlayer, roundNumbers, sanitizeStore, sumOf, swapPlayers, totalOf, winners, type ScoreBoard, type ScorePlayer, type ScoreStore } from '@/lib/score-board'
import { SHARE_PARAM, decodeResult, keepResult, type SharedResult } from '@/lib/score-share'
import { boardOf, canUndo, changeBoard, changeStore, fresh, moved, redo, undo, type ScoreState } from '@/lib/score-undo'
import { useWakeLock } from '@/lib/use-wake-lock'

type Tab = 'counter' | 'rounds' | 'dice' | 'timer' | 'settings'
type Open = { kind: 'boards' | 'history' | 'add' } | { kind: 'round' | 'amount' | 'player'; id: string }

const TABS: { id: Tab; label: string; Icon: typeof Timer }[] = [
  { id: 'counter', label: 'Bộ đếm', Icon: LayoutGrid },
  { id: 'rounds', label: 'Bảng ván', Icon: Table2 },
  { id: 'dice', label: 'Xúc xắc', Icon: Dices },
  { id: 'timer', label: 'Hẹn giờ', Icon: Timer },
  { id: 'settings', label: 'Cài đặt', Icon: SlidersHorizontal },
]
const ICON = `flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-fg/80 transition-colors hover:bg-overlay/[0.06] hover:text-fg disabled:opacity-35 ${FOCUS}`

function Start({ board, groups, onChange }: { board: ScoreBoard; groups: ScorePlayer[][]; onChange: (b: ScoreBoard) => void }) {
  const [names, setNames] = useState('')
  return (
    <Panel title="Ai đang chơi?">
      <form onSubmit={(e) => { e.preventDefault(); if (names.trim()) { onChange(addPlayers(board, names)); setNames('') } }} className="flex gap-2">
        <input
          value={names}
          onChange={(e) => setNames(e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text')
            if (!text.trim().includes('\n')) return
            e.preventDefault()
            onChange(addPlayers(board, text))
          }}
          placeholder="An, Bình, Chi, Dũng"
          aria-label="Tên người chơi, cách nhau bằng dấu phẩy"
          className={FIELD}
        />
        <button type="submit" disabled={!names.trim()} className={PRIMARY}>Thêm</button>
      </form>
      {board.players.length > 0
        ? <p className="mt-3 text-sm text-fg/80">Đã có {board.players.map((p) => p.name).join(', ')}. Thêm ít nhất một người nữa.</p>
        : (
          <div className="mt-4">
            {groups.length > 0 && (
              <div className="mb-4">
                <p className="mb-2 text-xs text-fg/70">Nhóm đã chơi</p>
                <ul className="space-y-2">
                  {groups.map((g) => {
                    const names = g.map((p) => p.name).join(', ')
                    return <li key={names}><button type="button" onClick={() => onChange({ ...board, players: g.map((p) => ({ id: newId(), name: p.name, color: p.color })) })} className={`w-full !justify-start text-left ${SECONDARY}`}><span className="block truncate">{names}</span></button></li>
                  })}
                </ul>
              </div>
            )}
            <p className="mb-2 text-xs text-fg/70">Hoặc chơi ngay, đặt tên sau</p>
            <div className="grid grid-cols-5 gap-2">
              {[2, 3, 4, 5, 6].map((n) => <button key={n} type="button" aria-label={`${n} người`} onClick={() => onChange(addPlayers(board, Array.from({ length: n }, (_, i) => `Người ${i + 1}`).join(',')))} className={`!px-0 font-mono ${SECONDARY}`}>{n}</button>)}
            </div>
          </div>
        )}
    </Panel>
  )
}

export default function ScoreBoardPage() {
  const [state, setState] = useState<ScoreState | null>(null)
  const store = state?.store ?? null
  /** What the last undo did, shown for a few seconds with a way back. */
  const [undone, setUndone] = useState<{ text: string } | null>(null)
  /** Opened from a shared link: that result, or 'broken' when the link can't be read. */
  const [shared, setShared] = useState<SharedResult | 'broken' | null>(null)
  const [tab, setTab] = useState<Tab>('counter')
  const [open, setOpen] = useState<Open | null>(null)
  const [timerLabel, setTimerLabel] = useState<string | null>(null)
  /** The last step that isn't 1, 5 or 10, so the quick button can come back to it. */
  const [customStep, setCustomStep] = useState(1)

  useEffect(() => {
    const read = (json: string | null) => { try { setState(fresh(sanitizeStore(JSON.parse(json ?? 'null')))) } catch { setState(fresh(emptyStore())) } }
    read(localStorage.getItem(SCORES_KEY))
    const code = new URLSearchParams(window.location.search).get(SHARE_PARAM)
    if (code !== null) setShared(decodeResult(code) ?? 'broken')
    // The same table open in another tab: follow it instead of overwriting it
    const follow = (e: StorageEvent) => { if (e.key === SCORES_KEY) read(e.newValue) }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [])
  useEffect(() => {
    if (!undone) return
    const id = setTimeout(() => setUndone(null), 5000)
    return () => clearTimeout(id)
  }, [undone])
  useEffect(() => {
    if (store) try { localStorage.setItem(SCORES_KEY, JSON.stringify(store)) } catch { /* storage full or blocked */ }
  }, [store])

  const board = store ? boardOf(store) : undefined
  const playing = !!board && board.players.length >= MIN_PLAYERS
  useWakeLock(playing && board.rounds.length > 0)

  if (!state || !store || !board) return <ToolShell name="Ghi Điểm" icon="🏆" fullBleed><div className="m-4 h-64 rounded-2xl border border-border bg-surface motion-safe:animate-pulse" aria-label="Đang tải" /></ToolShell>

  const leaveShared = () => { window.history.replaceState(null, '', window.location.pathname); setShared(null) }
  if (shared) return (
    <ToolShell name="Ghi Điểm" icon="🏆" description="Kết quả được chia sẻ" fullBleed>
      <div className="h-full overflow-y-auto overscroll-contain">
        {shared === 'broken' ? (
          <div className="mx-auto max-w-2xl px-4 py-5">
            <Panel title="Không đọc được kết quả">
              <p className="mb-4 text-sm leading-relaxed text-fg/70">Link bị cắt mất một phần khi gửi. Nhờ người gửi bấm Chia sẻ rồi gửi lại.</p>
              <button type="button" onClick={leaveShared} className={PRIMARY}>Về bàn của tôi</button>
            </Panel>
          </div>
        ) : (
          <SharedView
            result={shared}
            link={window.location.href}
            onKeep={() => {
              const next = keepResult(store, shared.board)
              if (next.boards.length > MAX_BOARDS) return false
              setState(fresh(next))
              setTab('counter')
              leaveShared()
              return true
            }}
            onClose={leaveShared}
          />
        )}
      </div>
    </ToolShell>
  )

  const full = store.full && tab === 'counter' && playing
  const setStore = (next: ScoreStore) => { setUndone(null); setState((s) => s && changeStore(s, next)) }
  const update = (change: (b: ScoreBoard) => ScoreBoard) => { setUndone(null); setState((s) => s && changeBoard(s, change)) }
  const takeBack = () => {
    const back = undo(state)
    if (back === state) return
    setState(back)
    setUndone({ text: moved(board, boardOf(back.store)) })
  }
  const close = () => setOpen(null)
  const player = open && 'id' in open ? board.players.find((p) => p.id === open.id) : undefined
  const round = open?.kind === 'round' ? board.rounds.find((r) => r.id === open.id) ?? null : null
  const numbers = roundNumbers(board)
  const sum = sumOf(board)
  const won = winners(board)
  const reset = (id: string) => { const total = totalOf(board, id); if (total) { const now = Date.now(); update((b) => addEntry(b, { [id]: -total }, now, true)) } }

  return (
    <ToolShell name="Ghi Điểm" icon="🏆" description="Bộ đếm, bảng ván, xúc xắc, hẹn giờ" fullBleed hideHeader={full}>
      <div className="flex h-full flex-col">
        <div className={`flex shrink-0 items-center px-1.5 py-1.5 sm:gap-1 ${full ? 'pt-[max(0.375rem,env(safe-area-inset-top))]' : ''}`}>
          <button type="button" onClick={() => setOpen({ kind: 'boards' })} aria-label={`${board.name}, đổi bàn`} className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-1 rounded-xl px-1.5 text-left text-base font-medium text-fg hover:bg-overlay/[0.06] ${FOCUS}`}>
            <span className="truncate">{board.name}</span><ChevronDown size={18} className="shrink-0 text-fg/60" aria-hidden="true" />
          </button>
          {playing && (
            <>
              <p className={`shrink-0 rounded-lg px-1.5 text-center ${board.zeroSum && sum !== 0 ? 'bg-amber-500/20' : ''}`}>
                <span className="block font-mono text-base font-semibold leading-5 tabular-nums text-fg">{sum < 0 ? `−${-sum}` : sum}</span>
                <span className="block text-xs leading-4 text-fg/70">Tổng</span>
              </p>
              {tab === 'counter' && (
                <button
                  type="button"
                  onClick={() => { const custom = [1, 5, 10].includes(board.step) ? customStep : board.step; setCustomStep(custom); update((b) => ({ ...b, step: nextStep(b.step, custom) })) }}
                  aria-label={`±${board.step}, đổi số điểm mỗi lần bấm`}
                  className={`${ICON} font-mono text-sm font-semibold`}
                >
                  ±{board.step}
                </button>
              )}
              {/* On very narrow phones adding people is in Cài đặt */}
              <button type="button" onClick={() => setOpen({ kind: 'add' })} disabled={board.players.length >= MAX_PLAYERS} aria-label="Thêm người" className={`${ICON} max-[359px]:hidden`}><UserPlus size={20} aria-hidden="true" /></button>
              <button type="button" onClick={takeBack} disabled={!canUndo(state)} aria-label="Hoàn tác" className={ICON}><Undo2 size={20} aria-hidden="true" /></button>
              <button type="button" onClick={() => setOpen({ kind: 'history' })} aria-label="Lịch sử" className={ICON}><History size={20} aria-hidden="true" /></button>
              {tab === 'counter' && <button type="button" onClick={() => setStore({ ...store, full: !store.full })} aria-label={full ? 'Thu nhỏ' : 'Toàn màn hình'} className={ICON}>{full ? <Minimize2 size={19} aria-hidden="true" /> : <Maximize2 size={19} aria-hidden="true" />}</button>}
            </>
          )}
        </div>
        {won.length > 0 && (
          <div className="mx-1.5 mb-1.5 flex shrink-0 items-center gap-2 rounded-xl border border-accent/50 bg-accent/15 py-1 pl-4 pr-1 text-fg">
            <p role="status" className="min-w-0 flex-1 truncate text-base font-semibold">🏆 {won.map((p) => p.name).join(', ')} thắng!</p>
            <ShareResult board={board} className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium hover:bg-overlay/[0.08] ${FOCUS}`} />
            <button type="button" onClick={() => { if (window.confirm(`Ghi cho ${won.map((p) => p.name).join(', ')} một trận thắng, rồi về 0 điểm để chơi trận mới?`)) update(newGame) }} className={`min-h-[40px] shrink-0 rounded-lg px-3 text-sm font-medium hover:bg-overlay/[0.08] ${FOCUS}`}>Trận mới</button>
          </div>
        )}

        <div className={`min-h-0 flex-1 ${tab === 'counter' && playing ? '' : 'overflow-y-auto overscroll-contain'}`}>
          {tab === 'counter' && playing && (
            <Counter
              board={board}
              onPress={(id, delta) => { const now = Date.now(); navigator.vibrate?.(8); update((b) => press(b, id, delta, now)) }}
              onAmount={(id) => setOpen({ kind: 'amount', id })}
              onReset={reset}
              onSwap={(a, b) => update((x) => swapPlayers(x, a, b))}
              onEdit={(id) => setOpen({ kind: 'player', id })}
            />
          )}
          <div className={`mx-auto max-w-2xl px-4 py-3 ${tab === 'dice' || tab === 'timer' ? 'h-full' : ''} ${tab === 'counter' && playing ? 'hidden' : ''}`}>
            {!playing && (tab === 'counter' || tab === 'rounds') && <Start key={board.id} board={board} groups={knownGroups(store)} onChange={(b) => update(() => b)} />}
            {tab === 'rounds' && playing && <Rounds board={board} onWrite={(id) => setOpen({ kind: 'round', id })} onHistory={() => setOpen({ kind: 'history' })} />}
            {tab === 'dice' && <Dice players={board.players} />}
            {/* Stays mounted: the countdown goes on while another tab is open. */}
            <div className={tab === 'timer' ? 'h-full' : 'hidden'}><TurnTimer players={board.players} onTick={setTimerLabel} /></div>
            {tab === 'settings' && <BoardSettings key={board.id} board={board} onChange={(b) => update(() => b)} onAdd={() => setOpen({ kind: 'add' })} onEdit={(id) => setOpen({ kind: 'player', id })} />}
          </div>
        </div>

        <nav aria-label="Ghi Điểm" className="relative shrink-0 px-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1">
          {undone && (
            <div className="absolute inset-x-0 bottom-full z-10 mx-auto mb-1 flex w-[calc(100%-1rem)] max-w-md items-center gap-2 rounded-xl border border-border bg-surface py-0.5 pl-4 pr-1 text-fg shadow-lg">
              <p role="status" className="min-w-0 flex-1 truncate text-sm">Đã hoàn tác{undone.text && `: ${undone.text}`}</p>
              <button type="button" onClick={() => { setUndone(null); setState((s) => s && redo(s)) }} className={`min-h-[40px] shrink-0 rounded-lg px-3 text-sm font-medium hover:bg-overlay/[0.08] ${FOCUS}`}>Làm lại</button>
            </div>
          )}
          <ul className="mx-auto grid max-w-2xl grid-cols-5">
            {TABS.map(({ id, label, Icon }) => (
              <li key={id}>
                <button type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined} className={`flex w-full flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-colors ${FOCUS} ${tab === id ? 'text-accent-soft' : 'text-fg/65 hover:text-fg'}`}>
                  <span className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors ${tab === id ? 'bg-accent/20' : ''}`}><Icon size={20} aria-hidden="true" /></span>
                  {id === 'timer' && timerLabel && tab !== 'timer' ? <span className="font-mono text-fg">{timerLabel}</span> : label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {open?.kind === 'boards' && <BoardsSheet store={store} onChange={setStore} onClose={close} />}
      {open?.kind === 'history' && <HistorySheet board={board} onRemove={(id) => update((b) => ({ ...b, rounds: b.rounds.filter((r) => r.id !== id) }))} onClose={close} />}
      {open?.kind === 'add' && <AddPlayersSheet board={board} onAdd={(names) => { update((b) => addPlayers(b, names)); close() }} onClose={close} />}
      {open?.kind === 'amount' && player && <AmountSheet board={board} player={player} onSave={(scores, tap) => { const now = Date.now(); update((b) => addEntry(b, scores, now, tap)); close() }} onClose={close} />}
      {open?.kind === 'player' && player && (
        <PlayerSheet
          player={player}
          onSave={(p) => { update((b) => ({ ...b, players: b.players.map((x) => (x.id === p.id ? p : x)) })); close() }}
          onReset={() => { reset(player.id); close() }}
          onRemove={() => { if (!totalOf(board, player.id) || window.confirm(`Bỏ ${player.name} và toàn bộ điểm của người này?`)) { update((b) => removePlayer(b, player.id)); close() } }}
          onClose={close}
        />
      )}
      {open?.kind === 'round' && (
        <RoundSheet
          key={open.id}
          board={board}
          round={round}
          number={round ? numbers.get(round.id) ?? 0 : numbers.size + 1}
          onSave={(scores) => { const now = Date.now(); update((b) => (round ? { ...b, rounds: b.rounds.map((r) => (r.id === round.id ? { ...r, scores } : r)) } : addEntry(b, scores, now))); close() }}
          onMode={(byRank) => update((b) => ({ ...b, byRank }))}
          onDelete={() => { update((b) => ({ ...b, rounds: b.rounds.filter((r) => r.id !== open.id) })); close() }}
          onClose={close}
        />
      )}
    </ToolShell>
  )
}
