import { signed, totalOf, type ScoreBoard, type ScoreStore } from '@/lib/score-board'

/** What undo brings back: scores and people. Rules and names of tables stay as they are now. */
type Snap = Pick<ScoreBoard, 'players' | 'rounds'>
export interface ScoreState { store: ScoreStore; board: string; past: Snap[]; future: Snap[] }

const KEEP = 100
const snap = ({ players, rounds }: ScoreBoard): Snap => ({ players, rounds })
export const fresh = (store: ScoreStore): ScoreState => ({ store, board: store.current, past: [], future: [] })
export const boardOf = (store: ScoreStore): ScoreBoard => store.boards.find((b) => b.id === store.current) ?? store.boards[0]
const put = (store: ScoreStore, board: ScoreBoard): ScoreStore => ({ ...store, boards: store.boards.map((b) => (b.id === board.id ? board : b)) })

/** The entry that quick presses were added to, when that is all that happened: they are one step together. */
function joined(a: ScoreBoard, b: ScoreBoard): ScoreBoard['rounds'][number] | null {
  if (a.players !== b.players || a.rounds.length !== b.rounds.length) return null
  const changed = b.rounds.filter((r, i) => r !== a.rounds[i])
  const was = changed.length === 1 && a.rounds[b.rounds.indexOf(changed[0])]
  return was && was.tap && was.id === changed[0].id && was.at !== changed[0].at ? changed[0] : null
}

export function changeBoard(state: ScoreState, change: (b: ScoreBoard) => ScoreBoard): ScoreState {
  const before = boardOf(state.store)
  const after = change(before)
  if (after === before) return state
  const store = put(state.store, after)
  if (after.rounds === before.rounds && after.players === before.players) return { ...state, store }
  const entry = joined(before, after)
  // Steps after this entry began know it too, so taking those back leaves this one whole
  const past = entry && state.past.length
    ? state.past.map((p) => (p.rounds.some((r) => r.id === entry.id) ? { ...p, rounds: p.rounds.map((r) => (r.id === entry.id ? entry : r)) } : p))
    : [...state.past, snap(before)].slice(-KEEP)
  return { ...state, store, past, future: [] }
}

/** Another table, or the list of tables changed: steps belong to one table. */
export const changeStore = (state: ScoreState, store: ScoreStore): ScoreState => (store.current === state.board ? { ...state, store } : fresh(store))

export const canUndo = (state: ScoreState) => state.past.length > 0 || boardOf(state.store).rounds.length > 0

export function undo(state: ScoreState): ScoreState {
  const now = boardOf(state.store)
  // Nothing kept, as after opening the page again: the last entry is what there is to take back
  const back = state.past[state.past.length - 1] ?? (now.rounds.length ? { players: now.players, rounds: now.rounds.slice(0, -1) } : null)
  return back ? { ...state, store: put(state.store, { ...now, ...back }), past: state.past.slice(0, -1), future: [...state.future, snap(now)] } : state
}

export function redo(state: ScoreState): ScoreState {
  const next = state.future[state.future.length - 1]
  const now = boardOf(state.store)
  return next ? { ...state, store: put(state.store, { ...now, ...next }), past: [...state.past, snap(now)], future: state.future.slice(0, -1) } : state
}

/** "Trí −5, Linh +5": how the scores moved between two moments of a table. Empty when they didn't. */
export function moved(from: ScoreBoard, to: ScoreBoard): string {
  const changes = to.players.flatMap((p) => { const d = totalOf(to, p.id) - totalOf(from, p.id); return d ? [`${p.name} ${signed(d)}`] : [] })
  return changes.length > 2 ? `${changes.slice(0, 2).join(', ')} và ${changes.length - 2} người khác` : changes.join(', ')
}
