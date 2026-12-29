'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Portal } from '@/components/portal'
import { cardById } from '@/lib/meme-party/cards'
import { mcLine, NAG_LINES, verdict } from '@/lib/meme-party/mc'
import { loadPlain, savePlain } from '@/lib/meme-party/client'
import { matchPoster } from '@/lib/meme-party/poster'
import { roundPicture } from '@/lib/meme-party/picture'
import { cupsFor, RUSH_MS, TWISTS } from '@/lib/meme-party/twists'
import { MAX_STARS, type Command, type EntryView, type MemberView, type PlayedView, type RoomView } from '@/lib/meme-party/types'
import { saveFile } from '@/lib/save-file'
import { ballots, tallyMs } from '@/lib/meme-party/score'
import { Fan } from './fan'
import { DareBox, Tally } from './final-extras'
import { WriteSheet } from './write'
import { ActionBar, Btn, CardBack, CardViewer, Confetti, Countdown, COUNTDOWN_MS, cx, MemeCard, People, RushBar, Scores, SituationBox, TwistCard, useBox, useElapsed, usePreload } from './ui'
import { REACTIONS } from './use-room'

export interface PhaseProps {
  view: RoomView
  phaseStart: number
  busy: boolean
  send: (c: Command) => Promise<boolean>
  react: (emoji: string) => void
}

const Mc = ({ children }: { children: React.ReactNode }) => <p className="text-center text-sm italic text-fg/70">{children}</p>

/** The owner can stop waiting, but only after a moment, and it says who is left behind. */
function GoOn({ view, phaseStart, busy, send, label }: PhaseProps & { label: string }) {
  const waited = useElapsed(phaseStart, 15_000) >= 15_000
  const absent = view.members.some((m) => m.playing && !m.done && !m.online)
  if (!view.me?.owner || !view.round || (!waited && !absent)) return null
  const round = view.round.index
  return <Btn tone="quiet" disabled={busy} onClick={() => void send({ type: 'NEXT', round, phase: view.phase })}>{label}</Btn>
}

export const ReactBar = ({ react }: { react: (emoji: string) => void }) => (
  <div className="flex justify-center gap-1">{REACTIONS.map((e) => <button key={e} type="button" aria-label={`Thả ${e}`} onClick={() => react(e)} className="h-11 w-12 text-2xl transition active:scale-125">{e}</button>)}</div>
)

/** Everyone who is still busy gets a bell. One tap and their phone buzzes. */
function Waiting({ view, send, nag }: { view: RoomView; send: PhaseProps['send']; nag?: boolean }) {
  const [rung, setRung] = useState<string | null>(null)
  useEffect(() => {
    if (!rung) return
    const t = setTimeout(() => setRung(null), 4000)
    return () => clearTimeout(t)
  }, [rung])
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 4500)
    return () => clearInterval(t)
  }, [])
  const left = view.members.filter((m) => m.playing && !m.done)
  const someone = left.length ? left[tick % left.length] : null
  return (
    <div className="space-y-3">
      <People members={view.members} only="playing" rung={rung} onNudge={view.phase === 'RESULT' ? undefined : (id) => { setRung(id); void send({ type: 'NUDGE', id }) }} />
      {nag && someone && <p className="text-center text-sm text-fg/80"><b className="font-semibold">{someone.name}</b> {NAG_LINES[tick % NAG_LINES.length]}</p>}
    </div>
  )
}

/** Swiping through the hand, with or without the lines under the pictures. The phone remembers which. `edits`: own lines that may still be written, 0 = no writing now. */
function useHand(cards: string[], members: MemberView[], edits = 0) {
  const [at, setAt] = useState(Math.floor((cards.length - 1) / 2))
  const [plain, setPlain] = useState(loadPlain)
  const [open, setOpen] = useState(false)
  const [writing, setWriting] = useState(false)
  const [texts, setTexts] = useState<Record<string, string>>({})
  const now = Math.min(at, cards.length - 1)
  const turn = (d: number) => setAt((now + d + cards.length) % cards.length)
  const hand = (
    <div>
      <Fan cards={cards} at={now} onAt={setAt} onOpen={() => setOpen(true)} plain={plain} texts={texts} />
      <div className="relative flex items-center justify-center">
        {edits > 0 && <button type="button" onClick={() => setWriting(true)} className="absolute left-0 min-h-11 px-1 text-sm font-medium text-fg/70">✍️ {texts[cards[now]] ? 'Sửa chữ' : 'Chế chữ'}</button>}
        <Btn tone="quiet" aria-label="Lá trước" onClick={() => turn(-1)}><span className="text-xl">←</span></Btn>
        <span className="min-w-12 text-center font-mono text-sm text-fg/80">{now + 1}/{cards.length}</span>
        <Btn tone="quiet" aria-label="Lá sau" onClick={() => turn(1)}><span className="text-xl">→</span></Btn>
        {/* Quiet on purpose: there for whoever looks for it, out of the way for everybody else. */}
        <button type="button" role="switch" aria-checked={!plain} aria-label="Chữ dưới hình" onClick={() => { setPlain(!plain); savePlain(!plain) }} className="absolute right-0 min-h-11 px-1 text-xs text-fg/45">{plain ? 'Hiện chữ' : 'Ẩn chữ'}</button>
      </div>
      {writing && <WriteSheet card={cards[now]} text={texts[cards[now]] ?? ''} left={edits} names={members.map((m) => m.name)} onSave={(text) => { setTexts({ ...texts, [cards[now]]: text }); setWriting(false) }} onClose={() => setWriting(false)} />}
    </div>
  )
  return { hand, card: cards[now], text: texts[cards[now]] || undefined, plain, open, setOpen, viewer: { cards, index: now, onIndex: setAt, onClose: () => setOpen(false), look: (i: number) => ({ plain, text: texts[cards[i]] }) } }
}

export function Spectating({ view, send, react }: PhaseProps) {
  const r = view.round
  return (
    <div className="mx-auto max-w-xl space-y-4 pt-6 text-center">
      <p className="text-5xl">🍿</p>
      <h2 className="font-display text-xl font-bold text-fg">Bạn vào hơi trễ, ngồi coi ván này đã</h2>
      <p className="text-sm text-fg/70">Ván sau bạn sẽ được phát bài như mọi người.</p>
      {r?.situation && <div className="text-left"><SituationBox situation={r.situation} index={r.index} total={r.total} twist={r.twist} /></div>}
      {r && r.entries.length > 0 && <div className="grid grid-cols-2 gap-3">{r.entries.map((e) => <div key={e.playerId}><MemeCard card={e.card} plain={e.plain} text={e.text} /><p className="mt-1.5 truncate text-sm text-fg/80">{e.avatar} {e.name}</p></div>)}</div>}
      {r && r.entries.length > 0 && <ReactBar react={react} />}
      <Waiting view={view} send={send} />
    </div>
  )
}

export function Deal(p: PhaseProps) {
  const { view, busy, send } = p
  const me = view.me!
  const r = view.round!
  const h = useHand(me.hand, view.members)
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="text-center">
        <p className="font-mono text-sm text-fg/70">Ván {r.index + 1}/{r.total}</p>
        <h2 className="font-display text-2xl font-bold text-fg">{me.done ? 'Xong rồi, đợi cả bàn nha' : r.fresh ? `${me.hand.length} lá bài của bạn` : `Còn ${me.hand.length} lá trên tay`}</h2>
        {!r.twist && <Mc>{mcLine(r.fresh ? 'deal' : 'keep', r.index)}</Mc>}
      </div>
      {r.twist && <TwistCard twist={r.twist} note={me.from ? `Bạn đang cầm bài của ${me.from}.` : undefined} />}
      {h.hand}
      <ActionBar>
        {me.done ? <Waiting view={view} send={send} /> : (
          <div className="flex gap-2">
            {me.canSwap && <Btn disabled={busy} className="shrink-0 px-4" onClick={() => void send({ type: 'SWAP', round: r.index })}>🔄 Đổi bài</Btn>}
            <Btn tone="primary" disabled={busy} className="flex-1 text-lg" onClick={() => void send({ type: 'DONE', round: r.index, phase: 'DEAL' })}>Sẵn sàng!</Btn>
          </div>
        )}
        {!me.done && me.canSwap && <p className="text-center text-xs text-fg/70">Bài dở quá thì đổi cả {me.hand.length} lá, mỗi trận một lần</p>}
        <GoOn {...p} label="Không đợi nữa, vô ván luôn" />
      </ActionBar>
      {h.open && <CardViewer title="Bài của bạn" {...h.viewer} action={<Btn className="w-full" onClick={() => h.setOpen(false)}>Coi lá khác</Btn>} />}
    </div>
  )
}

export function Pick(p: PhaseProps) {
  const { view, busy, send, phaseStart } = p
  const me = view.me!
  const r = view.round!
  const h = useHand(me.hand, view.members, me.edits)
  const lockIt = async () => { if (await send({ type: 'LOCK', round: r.index, card: h.card, plain: h.plain, text: h.text })) h.setOpen(false) }
  const lock = <Btn tone="primary" disabled={busy} className="w-full py-4 text-lg" onClick={() => void lockIt()}>🔒 Khoá lá này</Btn>
  // Time is up: this phone plays the card that is in front, and tries again until the server has it.
  const rush = r.twist === 'rush'
  const timeUp = useElapsed(phaseStart, rush ? RUSH_MS : 0) >= RUSH_MS && rush && !me.locked
  const lockRef = useRef(lockIt)
  lockRef.current = lockIt
  useEffect(() => {
    if (!timeUp) return
    void lockRef.current()
    const t = setInterval(() => void lockRef.current(), 1500)
    return () => clearInterval(t)
  }, [timeUp])
  return (
    <div className="mx-auto max-w-xl space-y-3">
      <div className="sticky top-[57px] z-10 -mx-4 bg-background/95 px-4 pb-2 pt-1 backdrop-blur">
        {r.situation && <SituationBox situation={r.situation} index={r.index} total={r.total} twist={r.twist} compact />}
        {rush && <div className="mt-2"><RushBar start={phaseStart} /></div>}
      </div>
      {me.locked ? (
        <div className="space-y-4 text-center">
          <h2 className="font-display text-xl font-bold text-fg">🔒 Đã khoá! Úp máy lại nha</h2>
          <div className="mx-auto w-44 -rotate-2"><MemeCard card={me.locked} plain={me.plain} text={me.text} /></div>
          {!rush && <Btn tone="quiet" disabled={busy} onClick={() => void send({ type: 'UNLOCK', round: r.index })}>Khoan, cho đổi lá khác</Btn>}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-x-3 text-sm">
            <p className="font-medium text-fg/80">{r.twist === 'reverse' ? 'Lá nào trật lất nhất với chuyện này?' : 'Lá nào nói thay lòng bạn lúc này?'}</p>
            {me.canReroll && <button type="button" disabled={busy} onClick={() => void send({ type: 'REROLL', round: r.index })} className="-my-3 min-h-11 font-medium text-accent-soft">🎲 Đổi câu</button>}
          </div>
          {h.hand}
        </>
      )}
      <ActionBar>
        {me.locked ? <Waiting view={view} send={send} nag /> : lock}
        <GoOn {...p} label="Bỏ qua người chưa chọn" />
      </ActionBar>
      {h.open && !me.locked && <CardViewer title="Chọn lá này?" {...h.viewer} action={lock} />}
    </div>
  )
}

/** The phone becomes the card. Everything else gets out of the way. */
export function Show(p: PhaseProps) {
  const { view, phaseStart, busy, send, react } = p
  const elapsed = useElapsed(phaseStart, COUNTDOWN_MS)
  const [turned, setTurned] = useState(false)
  const [table, setTable] = useState(false)
  const me = view.me!
  const r = view.round!
  const counting = elapsed < COUNTDOWN_MS && !!me.locked
  const wide = me.locked ? (cardById(me.locked)?.ar ?? 1) > 1.25 : false
  usePreload(r.entries)
  useEffect(() => { if (!counting) navigator.vibrate?.([80, 60, 160]) }, [counting])

  if (!me.locked || table) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        {r.situation && <SituationBox situation={r.situation} index={r.index} total={r.total} twist={r.twist} compact />}
        <div className="grid grid-cols-2 gap-3">{r.entries.map((e) => <div key={e.playerId} className="mk-drop"><MemeCard card={e.card} plain={e.plain} text={e.text} /><p className="mt-1.5 truncate text-center text-sm font-medium text-fg">{e.avatar} {e.name}</p></div>)}</div>
        <ActionBar>
          <ReactBar react={react} />
          {me.done ? <Waiting view={view} send={send} /> : <Btn tone="primary" disabled={busy} className="w-full text-lg" onClick={() => void send({ type: 'DONE', round: r.index, phase: 'SHOW' })}>Cười xong rồi, vote thôi!</Btn>}
          {me.locked && <Btn tone="quiet" onClick={() => setTable(false)}>Giơ lại bài của mình</Btn>}
          <GoOn {...p} label="Không đợi nữa, vote luôn" />
        </ActionBar>
      </div>
    )
  }

  return (
    <Portal>
      <div className="fixed inset-0 z-50 overflow-hidden bg-white">
        {counting ? <Countdown elapsed={elapsed} /> : (
          <div className="flex h-full flex-col">
            <div className="relative min-h-0 flex-1 overflow-hidden">
              <TurnedCard card={me.locked} plain={me.plain} text={me.text} turned={turned} />
            </div>
            <div className="shrink-0 space-y-2 bg-[#08080E] px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2.5 text-white">
              <div className="flex items-center justify-between gap-1">
                <button type="button" onClick={() => setTurned((t) => !t)} className={cx('min-h-11 whitespace-nowrap rounded-xl px-2 text-sm font-medium', wide && !turned ? 'bg-accent' : 'text-white/80')}>⟳ Xoay</button>
                <div className="flex">{REACTIONS.map((e) => <button key={e} type="button" aria-label={`Thả ${e}`} onClick={() => react(e)} className="h-11 w-9 text-2xl transition active:scale-125 min-[380px]:w-10">{e}</button>)}</div>
                <button type="button" onClick={() => setTable(true)} className="min-h-11 whitespace-nowrap rounded-xl px-2 text-sm font-medium text-white/80">Cả bàn</button>
              </div>
              {me.done
                ? <p className="py-3 text-center text-sm font-medium">Đợi {view.members.filter((m) => m.playing && !m.done).map((m) => m.name).join(', ')} cười xong...</p>
                : <Btn tone="primary" disabled={busy} className="w-full" onClick={() => void send({ type: 'DONE', round: r.index, phase: 'SHOW' })}>Cười xong rồi, vote thôi!</Btn>}
              {me.owner && <div className="text-center [&_button]:text-white/80"><GoOn {...p} label="Không đợi nữa, vote luôn" /></div>}
            </div>
          </div>
        )}
      </div>
    </Portal>
  )
}

/** Phones usually have rotation locked, so the card turns itself. */
function TurnedCard({ card, plain, text, turned }: { card: string; plain: boolean; text: string | null; turned: boolean }) {
  const { ref, ...size } = useBox()
  return (
    <div ref={ref} className="absolute inset-0">
      <div className="absolute left-1/2 top-1/2 transition-transform duration-300" style={{ width: turned ? size.h : size.w, height: turned ? size.w : size.h, transform: `translate(-50%, -50%) rotate(${turned ? 90 : 0}deg)` }}>
        <MemeCard card={card} plain={plain} text={text} fill size="lg" className="rounded-none shadow-none" />
      </div>
    </div>
  )
}

const LAUGHS = [
  ['🙂', 'Nhếch mép'],
  ['😄', 'Cười mỉm'],
  ['😆', 'Cười to'],
  ['😂', 'Đau bụng'],
  ['💀', 'Cười xỉu'],
]

export function Voting(p: PhaseProps) {
  const { view, busy, send } = p
  const me = view.me!
  const r = view.round!
  const others = r.entries.filter((e) => e.playerId !== me.id)
  const [open, setOpen] = useState<number | null>(null)
  const mine = me.vote ? others.find((e) => e.playerId === me.vote?.target) : null
  const vote = async (e: EntryView, weight?: number) => { if (await send({ type: 'VOTE', round: r.index, target: e.playerId, weight })) setOpen(null) }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {r.situation && <SituationBox situation={r.situation} index={r.index} total={r.total} twist={r.twist} compact />}
      {me.done ? (
        <div className="space-y-4 text-center">
          <h2 className="font-display text-xl font-bold text-fg">{mine ? `Đã vote cho ${mine.name}` : 'Ván này bạn chỉ ngồi coi'}</h2>
          {mine ? <div className="mx-auto w-48 rotate-2"><MemeCard card={mine.card} plain={mine.plain} text={mine.text} /></div> : <CardBack className="mx-auto w-40" />}
        </div>
      ) : r.duel && others[0] ? (
        <div className="space-y-4">
          <h2 className="text-center font-display text-xl font-bold text-fg">Meme của {others[0].name} làm bạn...</h2>
          <div className="mx-auto w-64"><MemeCard card={others[0].card} plain={others[0].plain} text={others[0].text} size="md" /></div>
          <div className="grid grid-cols-5 gap-1.5">
            {LAUGHS.slice(0, MAX_STARS).map(([icon, label], i) => (
              <button key={label} type="button" disabled={busy} onClick={() => void vote(others[0], i + 1)} className="flex flex-col items-center gap-1 rounded-2xl border border-border bg-surface px-1 py-3 text-xs font-medium leading-tight text-fg transition active:scale-95 disabled:opacity-40"><span className="text-3xl">{icon}</span>{label}</button>
            ))}
          </div>
          <p className="text-center text-sm text-fg/70">Hai người chơi thì chấm điểm cười cho nhau, từ 1 tới 5.</p>
        </div>
      ) : (
        <>
          <div className="text-center"><h2 className="font-display text-2xl font-bold text-fg">{r.twist === 'reverse' ? 'Lá nào trật lất nhất?' : 'Lá nào khó đỡ nhất?'}</h2><Mc>{mcLine('vote', r.index)}</Mc></div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {others.map((e, i) => (
              <button key={e.playerId} type="button" onClick={() => setOpen(i)} className="min-w-0 rounded-2xl transition active:scale-[0.97]"><MemeCard card={e.card} plain={e.plain} text={e.text} /><span className="mt-1.5 block truncate text-center text-sm font-medium text-fg">{e.avatar} {e.name}</span></button>
            ))}
          </div>
        </>
      )}
      <ActionBar>
        {me.done ? <Waiting view={view} send={send} /> : <p className="py-2 text-center text-sm font-medium text-fg/80">{r.duel ? 'Chấm thật lòng nha' : 'Bấm vào một lá để vote'}</p>}
        <GoOn {...p} label="Chốt phiếu luôn, không đợi nữa" />
      </ActionBar>
      {open !== null && !me.done && others[open] && (
        <CardViewer title={`Bài của ${others[open].name}`} cards={others.map((e) => e.card)} look={(i) => others[i]} index={open} onIndex={setOpen} onClose={() => setOpen(null)}
          action={<Btn tone="primary" disabled={busy} className="w-full py-4 text-lg" onClick={() => void vote(others[open])}>Vote cho {others[open].name}</Btn>} />
      )}
    </div>
  )
}

export const headline = (entries: EntryView[]) => {
  const winners = entries.filter((e) => e.winner)
  if (!winners.length) return 'Không ai được phiếu nào. Tệ thiệt.'
  if (winners.length > 1) return `${winners.slice(0, -1).map((w) => w.name).join(', ')} và ${winners[winners.length - 1].name} đồng thắng!`
  return `${winners[0].name} thắng ván này!`
}

/** With two players the score is laughter points, not votes. */
export const onlyDuels = (view: RoomView) => (view.history.length ? view.history.every((h) => h.duel) : !!view.round?.duel)
export const streakText = (s: { name: string; n: number }) => `🔥 ${s.name} thắng ${s.n} ván liên tiếp. Ai cản lại đi!`
export const voteText = (e: EntryView, duel: boolean) => (duel ? `${e.votes}/${MAX_STARS} điểm cười` : `${e.votes} phiếu`)

function SaveButton({ make, label, className, tone = 'quiet' }: { make: () => Promise<File>; label: string; className?: string; tone?: 'quiet' | 'plain' }) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  return (
    <Btn tone={tone} className={className} disabled={state === 'busy'} onClick={async () => {
      setState('busy')
      try {
        await saveFile(await make())
        setState('idle')
      } catch {
        setState('failed')
      }
    }}>{state === 'failed' ? 'Không tạo được ảnh, bấm thử lại' : label}</Btn>
  )
}

function SavePicture({ round }: { round: PlayedView }) {
  const top = round.entries.find((e) => e.winner) ?? round.entries[0]
  if (!top) return null
  return <SaveButton label="🖼️ Lưu thành ảnh" make={() => roundPicture({ situation: round.situation.text, card: top.card, plain: top.plain, text: top.text, name: `${top.name} · ${voteText(top, round.duel)}`, note: 'Meme Khó Đỡ' })} />
}

export function ResultPhase({ view, phaseStart, busy, send, react }: PhaseProps) {
  const total = tallyMs(ballots(view.round!.entries).length)
  const elapsed = useElapsed(phaseStart, total)
  const r = view.round!
  const me = view.me!
  const [settled, setSettled] = useState(false)
  useEffect(() => { if (elapsed >= total) setSettled(true) }, [elapsed, total])
  const winners = r.entries.filter((e) => e.winner)
  const rest = r.entries.filter((e) => !e.winner)
  const iWon = winners.some((w) => w.playerId === me.id)
  if (!settled) {
    return <button type="button" aria-label="Xem kết quả luôn" onClick={() => setSettled(true)} className="mx-auto block w-full max-w-xl"><Tally view={view} elapsed={elapsed} /><span className="mt-6 block text-center text-sm text-fg/60">Bấm để xem kết quả luôn</span></button>
  }
  const last = r.index + 1 >= r.total
  const owner = view.members.find((m) => m.owner)
  return (
    <div className="mx-auto max-w-xl space-y-5">
      {iWon && <Confetti />}
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold text-fg">{iWon && winners.length === 1 ? '👑 Bạn thắng ván này!' : headline(r.entries)}</h2>
        <Mc>{view.streak ? streakText(view.streak) : verdict(r.entries.map((e) => e.votes), r.duel, r.index)}</Mc>
      </div>
      <div className={cx('mx-auto grid gap-4', winners.length > 1 ? 'grid-cols-2' : 'max-w-[17rem]')}>
        {winners.map((w) => <div key={w.playerId} className="mk-drop"><MemeCard card={w.card} plain={w.plain} text={w.text} size={winners.length > 1 ? 'sm' : 'md'} /><Voters e={w} duel={r.duel} /></div>)}
      </div>
      {r.situation && <p className="rounded-2xl bg-surface px-4 py-3 text-sm leading-snug text-fg/80">{r.situation.text}</p>}
      {rest.length > 0 && <div className="grid grid-cols-3 gap-2.5">{rest.map((e) => <div key={e.playerId} className="min-w-0"><MemeCard card={e.card} plain={e.plain} text={e.text} className="[&_figcaption]:text-xs" /><Voters e={e} duel={r.duel} small /></div>)}</div>}
      <section><h3 className="mb-2 font-display text-lg font-bold text-fg">Bảng điểm</h3><Scores rows={view.scores} duel={onlyDuels(view)} meId={me.id} gained={winners.map((w) => w.playerId)} cups={cupsFor(r.twist)} /></section>
      {r.situation && <div className="text-center"><SavePicture round={{ index: r.index, situation: r.situation, entries: r.entries, duel: r.duel, twist: r.twist }} /></div>}
      <ActionBar>
        <ReactBar react={react} />
        {me.owner
          ? <Btn tone="primary" disabled={busy} className="w-full py-4 text-lg" onClick={() => void send({ type: 'NEXT', round: r.index, phase: 'RESULT' })}>{last ? '🏆 Xem tổng kết' : 'Qua ván tiếp →'}</Btn>
          : <p className="py-3 text-center text-sm font-medium text-fg/80">Đợi {owner?.avatar} {owner?.name} {last ? 'mở tổng kết' : 'mở ván tiếp'}...</p>}
      </ActionBar>
    </div>
  )
}

/** With a full table the list of names would be longer than the card. */
export const fromText = (voters: string[]) => `từ ${voters.length > 4 ? `${voters.slice(0, 2).join(', ')} và ${voters.length - 2} người nữa` : voters.join(', ')}`

function Voters({ e, duel, small }: { e: EntryView; duel: boolean; small?: boolean }) {
  return (
    <div className="mt-2 text-center">
      <p className={cx('truncate font-semibold text-fg', small ? 'text-xs' : 'text-base')}>{e.avatar} {e.name}</p>
      <p className={cx('text-fg/80', small ? 'text-xs' : 'text-sm')}><b className="font-mono">{voteText(e, duel)}</b></p>
      {!duel && e.voters.length > 0 && <p className="text-xs leading-snug text-fg/70">{fromText(e.voters)}</p>}
    </div>
  )
}

export function Podium({ view, big }: { view: RoomView; big?: boolean }) {
  const champs = view.scores.filter((s) => s.rank === 1)
  const crowns = champs.length === 1 ? view.members.find((m) => m.id === champs[0].id)?.crowns ?? 0 : 0
  // A long table of scores needs the room on the TV, and it shows the faces anyway.
  const tight = big && view.scores.length > 5
  return (
    <div className="text-center">
      <p className={tight ? 'hidden' : big ? 'text-[14vh] leading-none' : 'text-7xl'}>{champs.map((c) => c.avatar).join(' ')}</p>
      <p className={cx('mt-2 font-medium text-fg/70', big ? 'text-[2.6vh]' : 'text-sm')}>{champs.length > 1 ? 'Đồng vô địch' : 'Vua Khó Đỡ'}{crowns > 1 && `, lần thứ ${crowns} trong phòng này`}</p>
      <h2 className={cx('font-display font-bold text-fg', tight ? 'text-[5.5vh] leading-tight' : big ? 'text-[7vh] leading-tight' : 'text-3xl')}>👑 {champs.map((c) => c.name).join(' & ')}</h2>
      {champs[0] && <p className={cx('text-fg/80', big ? 'text-[2.6vh]' : 'text-base')}>Ẵm <b className="font-mono">{champs[0].wins}</b> cúp và <b className="font-mono">{champs[0].votes}</b> {onlyDuels(view) ? 'điểm cười' : 'phiếu'}</p>}
    </div>
  )
}

export function Awards({ view, big, meId }: { view: RoomView; big?: boolean; meId?: string }) {
  if (!view.awards.length) return null
  // On a phone your own titles come first.
  const list = [...view.awards].sort((a, b) => Number(b.ids.includes(meId ?? '')) - Number(a.ids.includes(meId ?? '')))
  return (
    <ul className={cx('grid gap-2.5', big ? 'grid-cols-2' : '')}>
      {list.map((a) => (
        <li key={a.title} className={cx('flex items-center gap-3 rounded-2xl border bg-surface', big && list.length > 6 ? 'px-3 py-1.5' : 'px-4 py-3', a.ids.includes(meId ?? '') ? 'border-accent' : 'border-border')}>
          <span className="text-3xl">{a.icon}</span>
          <span className="min-w-0"><span className="block text-xs text-fg/70">{a.title}</span><span className="block truncate font-display text-base font-bold text-fg">{a.name}</span><span className="block text-sm leading-snug text-fg/80">{a.text}</span></span>
        </li>
      ))}
    </ul>
  )
}

export function Final({ view, busy, send }: PhaseProps) {
  const me = view.me!
  const champion = useMemo(() => view.scores.some((s) => s.rank === 1 && s.id === me.id), [view.scores, me.id])
  const owner = view.members.find((m) => m.owner)
  return (
    <div className="mx-auto max-w-xl space-y-6">
      {champion && <Confetti n={40} />}
      <Podium view={view} />
      {(view.canDare || view.dare) && <DareBox view={view} busy={busy} spin={me.owner ? () => void send({ type: 'DARE' }) : undefined} />}
      {view.history.length > 0 && <SaveButton tone="plain" className="w-full" label="📸 Lưu ảnh tổng kết, gửi vô nhóm" make={() => matchPoster(view)} />}
      <Scores rows={view.scores} duel={onlyDuels(view)} meId={me.id} />
      <Awards view={view} meId={me.id} />
      <section className="space-y-4">
        <h3 className="font-display text-lg font-bold text-fg">Album của trận</h3>
        {view.history.map((h) => (
          <article key={h.index} className="rounded-3xl border border-border bg-surface p-4">
            <p className="font-mono text-xs text-fg/70">Ván {h.index + 1}{h.twist && ` · ${TWISTS[h.twist].icon} ${TWISTS[h.twist].name}`}</p>
            <p className="mt-1 font-display text-base font-semibold leading-snug text-fg">{h.situation.text}</p>
            <div className="mt-3 grid grid-cols-3 gap-2.5">{h.entries.map((e) => <div key={e.playerId} className="min-w-0"><MemeCard card={e.card} plain={e.plain} text={e.text} className={cx('[&_figcaption]:text-xs', e.winner && 'ring-4 ring-accent')} /><Voters e={e} duel={h.duel} small /></div>)}</div>
            <div className="mt-1 text-center"><SavePicture round={h} /></div>
          </article>
        ))}
      </section>
      <ActionBar>
        {me.owner
          ? <Btn tone="primary" disabled={busy} className="w-full py-4 text-lg" onClick={() => void send({ type: 'AGAIN' })}>Chơi trận nữa</Btn>
          : <p className="py-3 text-center text-sm font-medium text-fg/80">Đợi {owner?.avatar} {owner?.name} mở trận mới...</p>}
      </ActionBar>
    </div>
  )
}
