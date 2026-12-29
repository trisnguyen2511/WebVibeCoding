'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { contentLabel, JoinQr, MatchSize, memeLabel } from '@/components/meme-party/lobby'
import { askerText, Awards, fromText, headline, onlyDuels, Podium, roundText, voteText } from '@/components/meme-party/play-phases'
import { Btn, CardBack, Confetti, Countdown, COUNTDOWN_MS, cx, FlyingReactions, MemeCard, People, RushBar, Scores, SituationBox, TwistCard, useBox, useElapsed, usePreload } from '@/components/meme-party/ui'
import { DareReel, Tally } from '@/components/meme-party/final-extras'
import { Paper } from '@/components/meme-party/paper'
import { useRoom } from '@/components/meme-party/use-room'
import { useSounds } from '@/components/meme-party/use-sounds'
import { deckOf } from '@/lib/meme-party/cards'
import { mcLine, welcome } from '@/lib/meme-party/mc'
import { hush, sounds, unlockSound } from '@/lib/meme-party/sound'
import { ballots, tallyMs } from '@/lib/meme-party/score'
import { TWISTS } from '@/lib/meme-party/twists'
import { BOT_ID, MAX_PLAYERS, type EntryView, type MemberView, type RoomView } from '@/lib/meme-party/types'
import { useWakeLock } from '@/lib/use-wake-lock'

/** Columns that keep every card as large as the screen allows. */
const columns = (n: number) => {
  if (n <= 2) return 'mx-auto w-full max-w-[72vw] md:grid-cols-2'
  // 7 leaves a gap in the second row: half-width columns let it sit in the middle.
  if (n === 5) return 'md:grid-cols-5'
  if (n === 6) return 'md:grid-cols-6'
  if (n === 7) return 'md:grid-cols-8 md:[&>*]:col-span-2 md:[&>*:nth-child(5)]:col-start-2'
  return n === 3 ? 'md:grid-cols-3' : 'md:grid-cols-4'
}
const rowsFor = (n: number) => (n > 6 ? 'md:grid-rows-2' : 'md:grid-rows-1')

/** A card with real card proportions, as big as the space it is given. Measured in JS: browsers built into TVs are often too old for container units. */
function BigCard({ card, plain, text, caption }: { card: string; plain: boolean; text: string | null; caption: string }) {
  const { ref, w, h } = useBox()
  const width = Math.min(w, (h * 5) / 6)
  return (
    <div ref={ref} className="relative h-full w-full">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width, height: (width * 6) / 5 }}><MemeCard card={card} plain={plain} text={text} fill size="md" className={cx('[&_figcaption]:min-h-0 [&_figcaption]:py-[1vh]', caption)} /></div>
    </div>
  )
}

/** In one row the width decides how tall cards get. More height would only push the names away from them. */
const rowHeight = (n: number) => (n === 6 ? 'md:my-auto md:max-h-[24vw]' : n === 5 ? 'md:my-auto md:max-h-[27vw]' : n === 4 ? 'md:my-auto md:max-h-[33vw]' : '')

/** Whose line it is, when it is not the owner's. */
const Words = ({ e }: { e: EntryView }) => (e.words ? <p className="truncate text-center text-[clamp(0.85rem,2vh,1.4rem)] text-fg/70">chữ của {e.words}</p> : null)

function CardGrid({ entries }: { entries: EntryView[] }) {
  return (
    <div className={cx(rowHeight(entries.length), 'grid min-h-0 flex-1 grid-cols-2 gap-3 md:gap-[1.2vw]', columns(entries.length), rowsFor(entries.length))}>
      {entries.map((e, i) => (
        <div key={e.playerId} className="mk-drop flex min-h-[13rem] min-w-0 flex-col md:min-h-0" style={{ animationDelay: `${i * 140}ms` }}>
          <div className="min-h-0 flex-1"><BigCard card={e.card} plain={e.plain} text={e.text} caption={entries.length > 4 ? '[&_figcaption]:text-[clamp(0.9rem,2.3vh,1.7rem)]' : '[&_figcaption]:text-[clamp(1rem,2.8vh,2.2rem)]'} /></div>
          <p className="mt-2 truncate text-center font-display text-[clamp(1rem,2.6vh,1.9rem)] font-semibold text-fg">{e.avatar} {e.name}</p>
          <Words e={e} />
        </div>
      ))}
    </div>
  )
}

const Title = ({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) => (
  <div className="text-center"><h2 className="font-display text-[clamp(1.5rem,5vh,4rem)] font-bold leading-tight text-fg">{children}</h2>{sub && <p className="mt-1 text-[clamp(1rem,2.4vh,1.7rem)] text-fg/70">{sub}</p>}</div>
)

/** Cards drifting by on both sides while people are still coming in: a taste of the packs that were chosen. */
function Drift({ memes }: { memes: string[] }) {
  const packs = memes.join()
  const [cards, setCards] = useState<string[]>([])
  useEffect(() => setCards(deckOf(packs.split(',')).map((c) => ({ id: c.id, at: Math.random() })).sort((a, b) => a.at - b.at).slice(0, 12).map((c) => c.id)), [packs])
  return (
    <>
      {[cards.slice(0, 6), cards.slice(6)].map((side, i) => (
        <div key={i} aria-hidden className={cx('pointer-events-none fixed bottom-0 top-[3.6rem] hidden w-[13vw] overflow-hidden opacity-80 md:block', i ? 'right-[1.2vw]' : 'left-[1.2vw]')}>
          {/* Twice the same cards: when the first half is gone, the second stands where the first began. */}
          <div className={cx('mk-drift', i > 0 && '[animation-direction:reverse]')}>
            {[...side, ...side].map((id, n) => <div key={n} className={cx('pb-[2.4vh]', n % 2 ? 'rotate-2' : '-rotate-2')}><MemeCard card={id} low className="shadow-lg" /></div>)}
          </div>
        </div>
      ))}
    </>
  )
}

function Lobby({ view }: { view: RoomView }) {
  const newest = view.members[view.members.length - 1]
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-[3.5vh] py-4">
      <Drift memes={view.settings.memes} />
      <h2 className="text-center font-display text-[clamp(2.2rem,9vh,7rem)] font-bold leading-none text-fg">Meme Khó Đỡ 🤣</h2>
      <div className="flex flex-col items-center gap-[4vw] md:flex-row">
        <JoinQr code={view.code} size={280} />
        <div className="text-center md:text-left">
          <p className="text-[clamp(1rem,2.8vh,2rem)] text-fg/70">Quét mã để vào, hoặc nhập mã phòng</p>
          <p className="font-mono text-[clamp(5rem,20vh,14rem)] font-bold leading-none tracking-wider text-fg">{view.code}</p>
          <p className="mt-3 text-[clamp(1rem,2.4vh,1.6rem)] text-fg/80"><MatchSize settings={view.settings} /></p>
          <p className="mt-1 max-w-[34vw] text-[clamp(0.95rem,2.1vh,1.4rem)] text-fg/70">{contentLabel(view.settings)} · {memeLabel(view.settings)}</p>
        </div>
      </div>
      <div className="md:max-w-[66vw]"><People members={view.members.map((m) => ({ ...m, done: false }))} big /></div>
      <p className="max-w-[66vw] text-center text-[clamp(1rem,2.6vh,1.8rem)] text-fg/80"><span className="font-mono text-fg/70">{view.members.length}/{MAX_PLAYERS}</span>{newest && <span key={newest.id} className="mk-twist ml-3 inline-block">{newest.avatar} {welcome(newest.name, view.members.length - 1)}</span>}</p>
    </div>
  )
}

function Result({ view, start }: { view: RoomView; start: number }) {
  const r = view.round!
  const total = tallyMs(ballots(r.entries).length)
  const elapsed = useElapsed(start, total)
  if (elapsed < total) return <Tally view={view} elapsed={elapsed} big />
  const winners = r.entries.filter((e) => e.winner)
  return (
    <div className="flex min-h-full flex-col gap-[2vh] md:h-full">
      {winners.length > 0 && <Confetti n={44} />}
      <Title sub={r.situation?.text}>{winners.length === 1 ? '👑 ' : ''}{headline(r.entries)}</Title>
      <p className="-mt-[1vh] text-center text-[clamp(1rem,2.6vh,1.8rem)] italic text-fg/80">{roundText(view, r)}</p>
      <div className="grid min-h-0 flex-1 gap-[2vw] md:grid-cols-[1.15fr_1fr]">
        <div className={cx('grid min-h-[20rem] gap-4 md:min-h-0', winners.length > 1 && 'grid-cols-2')}>
          {(winners.length ? winners : r.entries.slice(0, 1)).map((w) => (
            <div key={w.playerId} className="mk-drop flex min-h-0 min-w-0 flex-col">
              <div className="min-h-0 flex-1"><BigCard card={w.card} plain={w.plain} text={w.text} caption="[&_figcaption]:text-[clamp(1.1rem,3.4vh,2.6rem)]" /></div>
              <p className="mt-2 truncate text-center font-display text-[clamp(1.1rem,3vh,2.2rem)] font-bold text-fg">{w.avatar} {w.name} <span className="font-mono text-fg/80">· {voteText(w, r.duel)}</span></p>
              <Words e={w} />
              {!r.duel && w.voters.length > 0 && <p className="text-center text-[clamp(0.9rem,2vh,1.4rem)] text-fg/70">{fromText(w.voters)}</p>}
            </div>
          ))}
        </div>
        <div className="flex min-h-0 flex-col justify-center"><Scores rows={view.scores} duel={onlyDuels(view)} big gained={r.entries} />{view.asker && <p className="mt-[2vh] text-center text-[clamp(1rem,2.4vh,1.7rem)] text-fg/80">{askerText(view.asker)}</p>}</div>
      </div>
    </div>
  )
}

const PAGE_MS = 9000
/** Titles and album take turns, so both stay readable from the couch. */
function FinalPages({ view }: { view: RoomView }) {
  const [page, setPage] = useState(0)
  const spins = view.dare?.n ?? 0
  const [dare, setDare] = useState(false)
  useEffect(() => {
    const t = setInterval(() => setPage((n) => n + 1), PAGE_MS)
    return () => clearInterval(t)
  }, [])
  // A new dare takes the stage for a while.
  useEffect(() => {
    if (!spins) return
    setDare(true)
    const t = setTimeout(() => setDare(false), 20_000)
    return () => clearTimeout(t)
  }, [spins])
  if (dare && view.dare) return <DareReel key={spins} dare={view.dare} big />
  const best = view.history.flatMap((h) => h.entries.slice(0, 1)).filter((e) => e.winner)
  if (!best.length || page % 2 === 0) return <div key="titles" className="mk-drop"><p className="mb-[1.5vh] font-display text-[clamp(1.1rem,3vh,2rem)] font-bold text-fg">Danh hiệu</p><Awards view={view} big /></div>
  const cols = Math.min(best.length, best.length > 10 ? 5 : best.length > 4 ? Math.ceil(best.length / 2) : 3)
  return (
    <div key="album" className="mk-drop">
      <p className="mb-[1.5vh] font-display text-[clamp(1.1rem,3vh,2rem)] font-bold text-fg">Meme thắng từng ván</p>
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>{best.map((e, i) => <div key={i} className="min-w-0"><MemeCard card={e.card} plain={e.plain} text={e.text} low={best.length > 4} className={best.length > 4 ? '[&_figcaption]:min-h-0 [&_figcaption]:text-xs' : ''} /><p className="mt-1 truncate text-center text-[clamp(0.85rem,2vh,1.3rem)] text-fg/80">{e.avatar} {e.name}</p></div>)}</div>
    </div>
  )
}

/** With a full table the cards get small, so after a look at all of them each one gets its moment, once. */
const SPOT_AFTER = COUNTDOWN_MS + 5000
const SPOT_MS = 3500
const spotsFor = (n: number) => (n > 4 ? n : 0)

/** The table while people choose: a card lands face down for everyone who has made up their mind. */
function Placed({ members }: { members: MemberView[] }) {
  return (
    <ul className="flex flex-wrap justify-center gap-[1.6vw]">
      {members.map((m) => (
        <li key={m.id} className="w-[9.6vw] min-w-[4.5rem] max-w-[24vh] text-center">
          {m.done
            ? <CardBack className="mk-drop w-full" />
            : <div className={cx('flex aspect-[4/5] items-center justify-center rounded-2xl border-2 border-dashed border-fg/25 text-[clamp(2rem,7vh,5rem)]', !m.online && 'grayscale')}>{m.avatar}</div>}
          <p className={cx('mt-[1vh] truncate text-[clamp(0.9rem,2.3vh,1.6rem)] font-medium', m.done ? 'text-fg' : 'text-fg/70')}>{m.name}{m.done && <span aria-label="xong"> ✓</span>}</p>
          {!m.online && <p className="text-xs text-fg/60">mất mạng</p>}
        </li>
      ))}
    </ul>
  )
}

/** The match ends with tomorrow's front page, long enough to read it out loud. */
const PAPER_MS = 16_000

function Stage({ view, start }: { view: RoomView; start: number }) {
  const r = view.round
  usePreload(r?.entries ?? [])
  const spots = view.phase === 'SHOW' ? spotsFor(r?.entries.length ?? 0) : 0
  const elapsed = useElapsed(start, view.phase === 'SHOW' ? (spots ? SPOT_AFTER + spots * SPOT_MS : COUNTDOWN_MS) : view.phase === 'FINAL' ? PAPER_MS : 0)
  const spot = elapsed >= SPOT_AFTER ? r?.entries[Math.floor((elapsed - SPOT_AFTER) / SPOT_MS)] : undefined
  if (view.phase === 'LOBBY') return <Lobby view={view} />
  if (view.phase === 'FINAL') {
    return (
      <div className="grid min-h-full items-center gap-[3vw] py-4 md:grid-cols-2">
        {elapsed < PAPER_MS && !view.dare && view.history.length > 0 ? <Paper view={view} wide /> : <Confetti n={60} />}
        <div className="space-y-[2vh]"><Podium view={view} big /><Scores rows={view.scores} duel={onlyDuels(view)} big /></div>
        <FinalPages view={view} />
      </div>
    )
  }
  if (!r) return null
  const box = r.situation && <SituationBox situation={r.situation} index={r.index} total={r.total} twist={r.twist} big={view.phase === 'PICK'} />
  const playing = view.members.filter((m) => m.playing)
  // The machine never thinks and never votes, so it is not counted.
  const people = playing.filter((m) => m.id !== BOT_ID)
  if (view.phase === 'DEAL') {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-[5vh]">
        <p className="font-mono text-[clamp(1rem,3vh,2rem)] text-fg/70">Ván {r.index + 1}/{r.total}</p>
        <div className="flex -space-x-[3vw]">{Array.from({ length: r.handSize }, (_, i) => <div key={i} className="mk-drop" style={{ animationDelay: `${i * 90}ms` }}><CardBack className={r.handSize > 8 ? 'w-[clamp(3.5rem,8.5vw,10rem)]' : 'w-[clamp(4rem,11vw,13rem)]'} /></div>)}</div>
        {r.twist ? <TwistCard twist={r.twist} big /> : <Title sub={mcLine(r.fresh ? 'deal' : 'keep', r.index)}>{r.fresh ? 'Coi bài trên điện thoại của bạn' : 'Đánh tiếp bài trên tay'}</Title>}
        <People members={playing} big />
      </div>
    )
  }
  if (view.phase === 'PICK') {
    return (
      <div className="flex min-h-full flex-col justify-center gap-[5vh]">
        {box}
        {r.twist === 'rush' && <RushBar start={start} big />}
        <Title sub={`${people.filter((m) => m.done).length}/${people.length} người đã khoá bài`}>Chọn meme của bạn!</Title>
        <Placed members={playing} />
      </div>
    )
  }
  if (view.phase === 'SHOW' && elapsed < COUNTDOWN_MS) return <div className="fixed inset-0 z-30"><Countdown elapsed={elapsed} masked={r.twist === 'mask'} /></div>
  if (view.phase === 'SHOW' || view.phase === 'VOTE') {
    const show = view.phase === 'SHOW'
    return (
      <div className="flex min-h-full flex-col gap-[2vh] md:h-full">
        <p className="text-center font-display text-[clamp(1.15rem,3.4vh,2.6rem)] font-bold leading-snug text-fg">{r.twist && <span className="text-accent-soft">{TWISTS[r.twist].icon} {TWISTS[r.twist].name} · </span>}{r.situation?.text}</p>
        {spots > 0 && spot ? (
          <div key={spot.playerId} className="mk-drop flex min-h-[24rem] flex-1 flex-col md:min-h-0">
            <div className="min-h-0 flex-1"><BigCard card={spot.card} plain={spot.plain} text={spot.text} caption="[&_figcaption]:text-[clamp(1.1rem,3.6vh,2.8rem)]" /></div>
            <p className="mt-2 truncate text-center font-display text-[clamp(1.1rem,3.2vh,2.4rem)] font-bold text-fg">{spot.avatar} {spot.name}</p>
            <Words e={spot} />
          </div>
        ) : <CardGrid entries={r.entries} />}
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
          <p className="text-[clamp(1rem,2.6vh,1.8rem)] font-medium text-fg/80">{show ? (r.twist === 'mask' ? '🎭 Lá nào của ai đây? Không ai được khai nha' : `📱 Giơ bài lên! ${mcLine('show', r.index)}`) : `🗳️ ${people.filter((m) => m.done).length}/${people.length} người đã ${r.duel ? 'chấm' : 'vote'}`}</p>
        </div>
      </div>
    )
  }
  return <Result view={view} start={start} />
}

export default function ScreenPage() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [sound, setSound] = useState(false)
  const [full, setFull] = useState(false)
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('code') ?? ''
    if (/^\d{4}$/.test(c)) setCode(c)
    else router.replace('/tools/meme-party')
  }, [router])
  const room = useRoom(code, null, !!code)
  const { view, lost, offline } = room
  useWakeLock(!!view)

  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const moment = view ? `${view.phase}:${view.round?.index ?? 0}` : ''
  useSounds(room, sound)

  return (
    <ToolShell name="Màn hình khán giả" icon="📺" fullBleed hideHeader>
      <div className="mk-screen flex flex-col bg-[radial-gradient(ellipse_at_top,rgb(124_58_237/0.28),transparent_65%)]">
        <div className="relative z-40 flex shrink-0 items-center justify-between gap-2 px-4 pt-2 md:px-[3vw]">
          <p className="font-display text-sm font-semibold text-fg/80 md:text-lg">🤣 Phòng <span className="font-mono text-fg">{code}</span>{offline && <span className="ml-3 text-fg/70">📡 đang nối lại...</span>}</p>
          <div className="flex">
            <Btn tone="quiet" aria-pressed={sound} onClick={() => { if (sound) { hush(); setSound(false) } else if (unlockSound()) { setSound(true); setTimeout(() => sounds.locked(), 80) } }}>{sound ? '🔊 Có tiếng' : '🔇 Bật tiếng'}</Btn>
            <Btn tone="quiet" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}) }}>{full ? '🗗 Thu nhỏ' : '⛶ Toàn màn hình'}</Btn>
            {!full && <Btn tone="quiet" onClick={() => router.push('/tools/meme-party')}>Thoát</Btn>}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[2.5vh] pt-1 md:px-[3vw]">
          {lost ? <div className="flex h-full flex-col items-center justify-center gap-5"><Title>{lost.message}</Title><Btn tone="primary" onClick={() => router.push('/tools/meme-party')}>Nhập mã khác</Btn></div>
            : !view ? <p className="pt-24 text-center text-fg/70">Đang mở phòng {code}...</p>
            : <Stage key={moment} view={view} start={room.phaseStart} />}
        </div>
      </div>
      <FlyingReactions list={room.reactions} big />
    </ToolShell>
  )
}
