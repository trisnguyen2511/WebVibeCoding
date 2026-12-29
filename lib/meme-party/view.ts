// What each screen may see. Everything else is left out here, on the server, not hidden in the page.
import { activeMembers, askerOf, canBet, canDare, canReroll, editsLeft, finished, fullSettings, isMasked, isOnline, maskId, wroteOwn } from './engine'
import { totalRounds } from './situations'
import { ledger, scoreboard } from './score'
import { BOT_ID, type Award, EntryView, PlayedRound, PlayedView, Round, RoomState, RoomView } from './types'

/** Cards on the table while people laugh and vote. Bets stay secret, and in a masked round so do the owners. */
function tableView(s: RoomState, r: Round): EntryView[] {
  const list = r.players.filter((id) => r.locks[id]).map((id): EntryView => ({
    playerId: id, name: s.members[id].name, avatar: s.members[id].avatar, card: r.locks[id].card, plain: !!r.locks[id].plain, text: r.locks[id].text ?? null, words: r.locks[id].words ? s.members[r.locks[id].words ?? '']?.name ?? null : null, votes: 0, voters: [], winner: false, bet: false, cups: 0,
  }))
  if (!isMasked(s)) return list
  // Sorted by card, because the order of the seats would tell.
  return list.sort((a, b) => (a.card < b.card ? -1 : 1)).map((e, i) => ({ ...e, playerId: maskId(e.card), name: `Lá số ${i + 1}`, avatar: '🎭' }))
}

function playedView(s: RoomState, h: PlayedRound): PlayedView {
  const cups = ledger(s.history)[s.history.indexOf(h)] ?? {}
  return {
    index: h.index,
    situation: h.situation,
    duel: h.duel,
    twist: h.twist ?? null,
    entries: h.entries
      .map((e): EntryView => ({
        playerId: e.playerId,
        name: s.members[e.playerId]?.name ?? '?',
        avatar: s.members[e.playerId]?.avatar ?? '👻',
        card: e.card,
        plain: !!e.plain,
        text: e.text ?? null,
        words: e.words ? s.members[e.words]?.name ?? null : null,
        votes: e.votes,
        voters: Object.entries(h.votes).filter(([, v]) => v.target === e.playerId).map(([id]) => s.members[id]?.name ?? '?'),
        winner: h.winners.includes(e.playerId),
        bet: !!e.bet,
        cups: cups[e.playerId] ?? 0,
      }))
      .sort((a, b) => b.votes - a.votes),
  }
}

/** Rounds in a row the latest winner has won, when that is worth talking about. */
export function streakOf(s: RoomState): { name: string; n: number } | null {
  const last = s.history[s.history.length - 1]
  if (last?.winners.length !== 1) return null
  const id = last.winners[0]
  let n = 0
  for (let i = s.history.length - 1; i >= 0 && s.history[i].winners.includes(id); i--) n++
  return n >= 2 ? { name: s.members[id]?.name ?? '?', n } : null
}

const CONSOLATION: [string, string, string][] = [
  ['🫡', 'Chiến binh tinh thần', 'Số liệu không nói lên điều gì, nhưng thiếu là buồn'],
  ['🪑', 'Linh hồn của cái ghế', 'Ngồi đúng chỗ, cười đúng lúc'],
  ['🍵', 'Người giữ nhịp uống nước', 'Không thắng nhưng không hề khát'],
  ['🧊', 'Bình tĩnh tới lạ', 'Cả bàn gào, riêng người này gật gù'],
  ['🎭', 'Nghệ thuật vị nghệ thuật', 'Đánh bài vì đam mê, không vì cúp'],
  ['🛋️', 'Khán giả hạng thương gia', 'Coi miễn phí, lâu lâu góp một lá'],
  ['🌵', 'Hài kiểu sa mạc', 'Khô lắm, mà ngẫm lại vẫn cười'],
  ['🐌', 'Từ từ rồi khoai cũng nhừ', 'Trận sau mới là trận của người này'],
]

/** The big awards first, then something for everyone who got nothing yet: nobody goes home without a title. */
export function awardsFor(s: RoomState): Award[] {
  const awards: Award[] = []
  const name = (id: string) => s.members[id]?.name ?? '?'
  const give = (icon: string, title: string, ids: string[], text: string, card?: string) => awards.push({ icon, title, ids, name: ids.map(name).join(' & '), text, ...(card && { card }) })
  const has = (id: string) => awards.some((a) => a.ids.includes(id))
  const all = s.history.flatMap((h) => h.entries.map((e) => ({ ...e, share: e.votes / Math.max(1, Object.keys(h.votes).length), round: h.index })))
  if (!all.length) return awards

  const bestCard = [...all].sort((a, b) => b.share - a.share || b.votes - a.votes || a.round - b.round)[0]
  if (bestCard.votes > 0) give('🖼️', 'Meme của trận', [bestCard.playerId], `Ván ${bestCard.round + 1}, không ai cãi được`, bestCard.card)

  const byPlayer = new Map<string, { ms: number; n: number; votes: number }>()
  for (const e of all) {
    const p = byPlayer.get(e.playerId) ?? { ms: 0, n: 0, votes: 0 }
    byPlayer.set(e.playerId, { ms: p.ms + e.ms, n: p.n + 1, votes: p.votes + e.votes })
  }
  const machine = s.history.filter((h) => h.winners.includes(BOT_ID)).length
  if (machine) give('🤖', 'Bốc đại mà trúng', [BOT_ID], `Thắng ${machine} ván mà không hiểu gì hết`)
  const speed = Array.from(byPlayer.entries()).filter(([id]) => id !== BOT_ID).map(([id, p]) => ({ id, avg: p.ms / p.n })).sort((a, b) => a.avg - b.avg)
  if (speed.length >= 2 && speed[0].avg < speed[speed.length - 1].avg) {
    const slow = speed[speed.length - 1]
    give('⚡', 'Tay nhanh hơn não', [speed[0].id], `Chốt bài trung bình ${Math.max(1, Math.round(speed[0].avg / 1000))} giây`)
    give('🐢', 'Rùa chọn bài', [slow.id], `Trung bình ${Math.max(1, Math.round(slow.avg / 1000))} giây, cả bàn đợi`)
  }

  const given = new Map<string, number>()
  if (byPlayer.size >= 3) {
    // Two people who kept voting for each other.
    for (const h of s.history) if (!h.duel) for (const [from, v] of Object.entries(h.votes)) given.set(`${from}>${v.target}`, (given.get(`${from}>${v.target}`) ?? 0) + 1)
    let pair: { a: string; b: string; n: number } | null = null
    const ids = Array.from(byPlayer.keys())
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
      const n = Math.min(given.get(`${a}>${b}`) ?? 0, given.get(`${b}>${a}`) ?? 0)
      if (n > 0 && (!pair || n > pair.n)) pair = { a, b, n }
    }))
    const found = pair as { a: string; b: string; n: number } | null
    if (found) give('🤝', 'Có ăn chia', [found.a, found.b], 'Vote qua vote lại, nghi lắm à nha')
    const zero = Array.from(byPlayer.entries()).filter(([, p]) => p.votes === 0)
    if (zero.length === 1) give('🥀', 'Thiên tài bị lãng quên', [zero[0][0]], 'Không một phiếu, đời không hiểu mình')
  }

  const taken = new Set<string>()
  for (const { id } of scoreboard(s)) {
    if (has(id) || !byPlayer.has(id) || id === BOT_ID) continue
    const mine = all.filter((e) => e.playerId === id)
    const wrote = mine.filter(wroteOwn).length
    const eye = s.history.filter((h) => !h.duel && h.votes[id] && h.winners.includes(h.votes[id].target)).length
    const [idol, times] = Array.from(byPlayer.keys()).map((to): [string, number] => [to, given.get(`${id}>${to}`) ?? 0]).sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
    const bet = s.history.find((h) => h.entries.some((e) => e.playerId === id && e.bet))
    const second = s.history.filter((h) => {
      const votes = h.entries.find((e) => e.playerId === id)?.votes ?? 0
      return votes > 0 && !h.winners.includes(id) && h.entries.every((e) => h.winners.includes(e.playerId) || e.votes <= votes)
    }).length
    const options: [string, string, string, boolean][] = [
      ['🎲', 'Liều ăn nhiều', 'Tất tay một phát ăn luôn', !!bet?.winners.includes(id)],
      ['💸', 'Con nghiện đỏ đen', 'Tất tay xong trắng tay', !!bet && !bet.winners.includes(id)],
      ['✍️', 'Nhà biên kịch', `Tự chế chữ ${wrote} lần, giải văn học đang gọi tên`, wrote > 0],
      ['🥈', 'Vua về nhì', `${second} lần suýt thắng. Suýt thôi`, second >= 2],
      ['🎯', 'Mắt thần', `${eye} lần vote trúng lá thắng`, eye >= 2],
      ['💘', 'Fan cứng', `Vote cho ${name(idol)} tới ${times} lần`, times >= 2],
      ['🙊', 'Hình là đủ', 'Đánh bài không cần chữ', mine.filter((e) => e.plain).length >= 2],
      ...CONSOLATION.map(([icon, title, text]): [string, string, string, boolean] => [icon, title, text, true]),
    ]
    const pick = options.find(([, title, , fits]) => fits && !taken.has(title))
    if (!pick) continue
    taken.add(pick[1])
    give(pick[0], pick[1], [id], pick[2])
  }
  return awards
}

export function viewFor(s: RoomState, meId: string | null, now: number): RoomView {
  const r = s.round
  const me = meId ? s.members[meId] : undefined
  const members = activeMembers(s)
  const vote = me && r?.votes[me.id]
  const onTable = r && (s.phase === 'SHOW' || s.phase === 'VOTE' || s.phase === 'RESULT')
  const last = s.history[s.history.length - 1]
  const result = s.phase === 'RESULT' && last ? playedView(s, last) : null

  return {
    code: s.code,
    version: s.version,
    phase: s.phase,
    phaseMs: Math.max(0, now - s.phaseAt),
    settings: fullSettings(s.settings),
    customCount: s.custom.filter((c) => !s.usedLines.includes(c.id)).length,
    members: members.map((m) => ({
      id: m.id, name: m.name, avatar: m.avatar, online: isOnline(m, now), owner: m.id === s.ownerId, crowns: s.crowns?.[m.id] ?? 0,
      playing: !!r?.players.includes(m.id), done: finished(s, m.id),
    })),
    me: me && !me.left ? {
      id: me.id,
      owner: me.id === s.ownerId,
      playing: !!r?.players.includes(me.id),
      hand: r?.hands[me.id] ?? [],
      from: r?.twist === 'pass' ? s.members[r.players[(r.players.indexOf(me.id) + r.players.length - 1) % r.players.length]]?.name ?? null : null,
      locked: r?.locks[me.id]?.card ?? null,
      plain: !!r?.locks[me.id]?.plain,
      text: r?.locks[me.id]?.text ?? null,
      edits: editsLeft(s, me.id),
      nudge: s.nudges?.[me.id] ? { name: s.members[s.nudges[me.id].by]?.name ?? 'Ai đó', at: s.nudges[me.id].at } : null,
      done: finished(s, me.id),
      canSwap: s.phase === 'DEAL' && !s.swapped[me.id],
      canReroll: me.id === s.ownerId && canReroll(s),
      canBet: canBet(s, me.id),
      bet: !!r?.locks[me.id]?.bet,
      vote: vote ? { ...vote, target: r && isMasked(s) ? maskId(r.locks[vote.target]?.card ?? '') : vote.target } : null,
      rated: r?.duel ? [...(vote ? [vote.target] : []), ...(r.machine?.[me.id] ? [BOT_ID] : [])].map((id) => (isMasked(s) ? maskId(r.locks[id]?.card ?? '') : id)) : [],
      lines: s.custom.filter((c) => c.by === me.id && !s.usedLines.includes(c.id)),
    } : null,
    round: r ? {
      index: r.index,
      total: totalRounds(s.settings),
      handSize: Math.max(0, ...Object.values(r.hands).map((h) => h.length)),
      fresh: !!r.fresh,
      twist: r.twist ?? null,
      rerolls: r.rerolls ?? 0,
      situation: s.phase === 'DEAL' ? null : r.situation,
      duel: r.duel,
      entries: result ? result.entries : onTable ? tableView(s, r) : [],
    } : null,
    scores: scoreboard(s),
    canDare: canDare(s),
    asker: askerOf(s),
    dare: s.phase === 'FINAL' && s.dare ? { name: s.members[s.dare.id]?.name ?? '?', avatar: s.members[s.dare.id]?.avatar ?? '👻', text: s.dare.text, n: s.dare.n } : null,
    streak: s.phase === 'RESULT' ? streakOf(s) : null,
    match: s.match ?? 0,
    history: s.phase === 'FINAL' ? s.history.map((h) => playedView(s, h)) : [],
    awards: s.phase === 'FINAL' ? awardsFor(s) : [],
  }
}
