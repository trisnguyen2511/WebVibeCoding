'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { LibrarySheet } from '@/components/meme-party/library'
import { RankCard } from '@/components/meme-party/rank-card'
import { Btn, cx, MemeCard } from '@/components/meme-party/ui'
import { createRoom, joinRoom, lastRoom, loadCharm, loadProfile, loadSeat, saveProfile, saveSeat, type Answer, type Charm, type Seat } from '@/lib/meme-party/client'
import { CARDS } from '@/lib/meme-party/cards'
import { lineOfDay } from '@/lib/meme-party/situations'
import { AVATARS, FUNNY_NAMES } from '@/lib/meme-party/mc'
import { MAX_NAME } from '@/lib/meme-party/types'

const FAN = ['-rotate-12 translate-y-3', 'z-10 -translate-y-1', 'rotate-12 translate-y-3']
const FIRST = ['meo-chuoi-khoc', 'con-cai-nit', 'loopy-cuoi']

const threeOthers = (now: string[]) => {
  const left = CARDS.map((c) => c.id).filter((id) => !now.includes(id))
  return FAN.map(() => left.splice(Math.floor(Math.random() * left.length), 1)[0])
}

const STEPS = [
  ['🃏', 'Mỗi người được phát một tay bài meme trên điện thoại'],
  ['🎤', 'Cả bàn cùng đọc một tình huống khó đỡ'],
  ['🔒', 'Chọn lá hợp nhất rồi khoá lại. Bí quá thì tự chế chữ, 2 lần mỗi trận'],
  ['📱', 'Ai cũng khoá xong thì đếm 3-2-1, cùng giơ máy lên'],
  ['🗳️', 'Cười xong thì vote. Nhiều phiếu nhất được cúp'],
  ['🫳', 'Lá đã đánh thì mất, ván sau đánh tiếp bài còn lại trên tay'],
  ['🎁', 'Lâu lâu có ván đổi luật. Ván cuối ăn 2 cúp'],
  ['🎲', 'Tự tin thì tất tay, mỗi trận một lần. Thắng ăn đôi, không thắng mất 1 cúp'],
]

const field = 'w-full rounded-2xl border border-border bg-background px-4 py-3 text-fg outline-none placeholder:text-fg/50 focus:border-accent'

export default function MemePartyHome() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(AVATARS[0])
  const [code, setCode] = useState('')
  const [invited, setInvited] = useState(false)
  const [back, setBack] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [today, setToday] = useState('')
  const [charm, setCharm] = useState<Charm | null>(null)
  const [library, setLibrary] = useState(false)
  const [hero, setHero] = useState(FIRST)

  useEffect(() => {
    setToday(lineOfDay(new Date()).text)
    setCharm(loadCharm())
    const p = loadProfile()
    setAvatar(p?.avatar && AVATARS.includes(p.avatar) ? p.avatar : AVATARS[Math.floor(Math.random() * AVATARS.length)])
    if (p?.name) setName(p.name)
    const fromLink = new URLSearchParams(window.location.search).get('code') ?? ''
    if (/^\d{4}$/.test(fromLink)) {
      setCode(fromLink)
      setInvited(true)
    }
    const last = lastRoom()
    if (last && loadSeat(last)) setBack(last)
  }, [])

  async function enter(ask: () => Promise<Answer<Seat>>, isNew = false) {
    if (!name.trim()) return setError('Nhập tên của bạn đã nha')
    setBusy(true)
    setError(null)
    saveProfile({ name: name.trim(), avatar })
    const res = await ask()
    if (!res.ok) {
      setBusy(false)
      return setError(res.error)
    }
    saveSeat(res.result)
    router.push(`/tools/meme-party/play?code=${res.result.code}${isNew ? '&new=1' : ''}`)
  }
  const me = { name: name.trim(), avatar }
  const codeOk = /^\d{4}$/.test(code)

  const joinBox = (
    <form
      key="join"
      className="rounded-3xl border border-border bg-surface p-4"
      onSubmit={(e) => { e.preventDefault(); if (codeOk) void enter(() => joinRoom(code, me)) }}
    >
      <label htmlFor="mk-code" className="text-sm font-semibold text-fg">{invited ? 'Bạn được mời vào phòng' : 'Vào phòng có sẵn'}</label>
      <div className="mt-2 flex gap-2">
        <input
          id="mk-code" value={code} inputMode="numeric" autoComplete="off" placeholder="Mã 4 số"
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          className={cx(field, 'min-w-0 flex-1 text-center font-mono text-xl tracking-[0.3em] placeholder:font-sans placeholder:text-base placeholder:tracking-normal')}
        />
        <Btn type="submit" tone={invited || codeOk ? 'primary' : 'plain'} disabled={busy || !codeOk}>Vào chơi</Btn>
      </div>
      {codeOk && <button type="button" onClick={() => router.push(`/tools/meme-party/screen?code=${code}`)} className="mt-1 min-h-11 text-sm font-medium text-accent-soft underline-offset-4 hover:underline">📺 Mở máy này làm màn hình khán giả</button>}
    </form>
  )
  const createBox = (
    <Btn key="create" tone={invited ? 'plain' : 'primary'} disabled={busy} className="w-full py-4 text-lg" onClick={() => void enter(() => createRoom(me), true)}>
      Tạo phòng mới
    </Btn>
  )

  return (
    <ToolShell name="Meme Khó Đỡ" icon="🤣" description="Board game meme cho 2–8 người">
      <div className="mx-auto max-w-md space-y-5">
        <button type="button" aria-label="Coi thử ba lá khác" onClick={() => setHero(threeOthers)} className="relative mx-auto flex h-48 w-full max-w-xs items-center justify-center rounded-3xl transition active:scale-[0.97]">
          {FAN.map((style, i) => (
            <span key={i} className={cx('block w-28 shrink-0 [&:not(:first-child)]:-ml-5', style)}><span key={hero[i]} className={cx('block', hero !== FIRST && 'mk-drop')} style={{ animationDelay: `${i * 80}ms` }}><MemeCard card={hero[i]} /></span></span>
          ))}
        </button>

        {back && !invited && (
          <Btn className="w-full border-accent" onClick={() => router.push(`/tools/meme-party/play?code=${back}`)}>↩️ Quay lại phòng <span className="font-mono">{back}</span></Btn>
        )}

        <div className="rounded-3xl border border-border bg-surface p-4">
          <label htmlFor="mk-name" className="text-sm font-semibold text-fg">Tên của bạn</label>
          <div className="mt-2 flex gap-2">
            <input id="mk-name" value={name} maxLength={MAX_NAME} autoComplete="off" placeholder="VD: Tư Hết Tiền" onChange={(e) => setName(e.target.value)} className={cx(field, 'min-w-0 flex-1')} />
            <Btn aria-label="Gợi ý tên vui" title="Gợi ý tên vui" className="shrink-0 px-4 text-xl" onClick={() => setName(FUNNY_NAMES[Math.floor(Math.random() * FUNNY_NAMES.length)])}>🎲</Btn>
          </div>
          <div className="mt-3 grid grid-cols-8 gap-1" role="radiogroup" aria-label="Hình đại diện">
            {AVATARS.map((a) => (
              <button
                key={a} type="button" role="radio" aria-checked={a === avatar} aria-label={a} onClick={() => setAvatar(a)}
                className={cx('flex aspect-square items-center justify-center rounded-xl text-2xl transition', a === avatar ? 'bg-accent' : 'hover:bg-overlay/[0.06]')}
              >{a}</button>
            ))}
          </div>
        </div>

        {error && <p role="alert" className="rounded-2xl border border-accent bg-accent/10 px-4 py-3 text-sm font-medium text-fg">{error}</p>}
        {invited ? [joinBox, createBox] : [createBox, joinBox]}

        <div className="grid grid-cols-2 gap-2">
          <Btn className="px-2" onClick={() => setLibrary(true)}><span>👀 Xem kho meme<span className="block text-xs font-normal text-fg/70"><span className="font-mono">{CARDS.length}</span> lá</span></span></Btn>
          <Btn className="px-2" onClick={() => router.push('/tools/meme-party/solo')}><span>🙃 Chế meme<span className="block text-xs font-normal text-fg/70">một mình cũng vui</span></span></Btn>
        </div>
        {library && <LibrarySheet onClose={() => setLibrary(false)} />}

        {today && (
          <button type="button" onClick={() => router.push('/tools/meme-party/solo?today=1')} className="block w-full rounded-3xl border border-accent/40 bg-accent/10 p-4 text-left transition hover:border-accent active:scale-[0.99]">
            <span className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold text-fg">📅 Đề hôm nay</span><span className="font-semibold text-accent-soft">Chế liền →</span></span>
            <span className="mt-1.5 block font-display font-bold leading-snug text-fg">{today}</span>
            <span className="mt-1.5 block text-xs text-fg/70">Ai cũng gặp cùng đề này. Chế xong gửi vô nhóm coi ai khó đỡ hơn.</span>
          </button>
        )}
        {charm && charm.points > 0 && <RankCard points={charm.points} />}

        <section className="rounded-3xl border border-border p-4">
          <h2 className="font-display text-base font-bold text-fg">Cách chơi</h2>
          <ol className="mt-3 space-y-2.5">
            {STEPS.map(([icon, text]) => (
              <li key={text} className="flex gap-3 text-sm leading-snug text-fg/80"><span className="text-lg leading-none">{icon}</span>{text}</li>
            ))}
          </ol>
          <p className="mt-3 text-sm leading-snug text-fg/70">Có TV hoặc laptop thì mở thêm màn hình khán giả để cả bàn cùng coi bài và điểm. Không có vẫn chơi bình thường.</p>
        </section>
      </div>
    </ToolShell>
  )
}
