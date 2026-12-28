'use client'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { MAX_CUSTOM_EACH, MAX_CUSTOM_LENGTH, MAX_PLAYERS, MIN_PLAYERS, ROUND_CHOICES, type Command, type RoomView, type Settings } from '@/lib/meme-party/types'
import { PACKS, STORIES, storyById } from '@/lib/meme-party/situations'
import { ActionBar, Btn, cx, People, Sheet } from './ui'

export const joinUrl = (code: string) => `${window.location.origin}/tools/meme-party?code=${code}`

export function JoinQr({ code, size = 176 }: { code: string; size?: number }) {
  const [url, setUrl] = useState('')
  useEffect(() => setUrl(joinUrl(code)), [code])
  return (
    <div className="shrink-0 rounded-2xl bg-white p-3" style={{ width: size, height: size }}>
      {url && <QRCodeSVG value={url} className="h-full w-full" bgColor="#FFFFFF" fgColor="#08080E" />}
    </div>
  )
}

export const contentLabel = (s: Settings) => {
  if (s.mode === 'story') {
    const story = storyById(s.storyId)
    return story ? `${story.icon} ${story.name}` : ''
  }
  return s.packs.length === PACKS.length ? 'Trộn cả 5 bộ tình huống' : PACKS.filter((p) => s.packs.includes(p.id)).map((p) => `${p.icon} ${p.name}`).join(', ')
}

const choice = (on: boolean) => cx('rounded-2xl border px-4 py-3 text-left transition', on ? 'border-accent bg-accent/15 text-fg' : 'border-border bg-surface text-fg/80 hover:border-accent/50')

function SettingsPanel({ settings, send }: { settings: Settings; send: (c: Command) => void }) {
  const set = (next: Partial<Settings>) => send({ type: 'SETTINGS', settings: next })
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-sm font-semibold text-fg">Số ván</h3>
        <div className="grid grid-cols-3 gap-2">
          {ROUND_CHOICES.map((n) => (
            <button key={n} type="button" aria-pressed={settings.rounds === n} onClick={() => set({ rounds: n })} className={cx(choice(settings.rounds === n), 'text-center font-mono text-xl font-bold')}>{n}</button>
          ))}
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold text-fg">Tình huống</h3>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={settings.mode === 'packs'} onClick={() => set({ mode: 'packs' })} className={choice(settings.mode === 'packs')}>
            <span className="block font-semibold">🎲 Ngẫu nhiên</span><span className="text-xs text-fg/70">Mỗi ván một chuyện</span>
          </button>
          <button type="button" aria-pressed={settings.mode === 'story'} onClick={() => set({ mode: 'story' })} className={choice(settings.mode === 'story')}>
            <span className="block font-semibold">📖 Kịch bản</span><span className="text-xs text-fg/70">Mỗi ván một chương</span>
          </button>
        </div>
        <div className="mt-2 space-y-2">
          {settings.mode === 'packs'
            ? PACKS.map((p) => {
                const on = settings.packs.includes(p.id)
                const last = on && settings.packs.length === 1
                return (
                  <button key={p.id} type="button" role="checkbox" aria-checked={on} disabled={last} onClick={() => set({ packs: on ? settings.packs.filter((x) => x !== p.id) : [...settings.packs, p.id] })} className={cx(choice(on), 'flex w-full items-center gap-3')}>
                    <span className="text-xl">{p.icon}</span><span className="flex-1 font-medium">{p.name}</span><span aria-hidden className="font-mono">{on ? '✓' : ''}</span>
                  </button>
                )
              })
            : STORIES.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={settings.storyId === s.id} onClick={() => set({ storyId: s.id })} className={cx(choice(settings.storyId === s.id), 'flex w-full items-start gap-3')}>
                  <span className="text-xl">{s.icon}</span><span><span className="block font-medium">{s.name}</span><span className="text-xs text-fg/70">{s.intro}</span></span>
                </button>
              ))}
        </div>
      </div>
    </div>
  )
}

function OwnLines({ view, send, busy }: { view: RoomView; send: (c: Command) => Promise<boolean>; busy: boolean }) {
  const [text, setText] = useState('')
  const mine = view.me?.lines ?? []
  return (
    <section className="rounded-3xl border border-border bg-surface p-4">
      <h3 className="font-display text-base font-bold text-fg">✍️ Tự viết tình huống</h3>
      <p className="mt-1 text-sm text-fg/70">Bóc phốt nhau cho vui. Câu của nhóm được chơi trước, không ai thấy cho tới lúc đó.</p>
      {mine.map((l) => (
        <div key={l.id} className="mt-2 flex items-center gap-2 rounded-xl bg-background py-1 pl-3 text-sm text-fg">
          <span className="min-w-0 flex-1 break-words py-1.5">{l.text}</span>
          <button type="button" aria-label="Xoá câu này" className="h-11 w-11 shrink-0 text-fg/70 hover:text-fg" onClick={() => void send({ type: 'REMOVE_LINE', id: l.id })}>✕</button>
        </div>
      ))}
      {mine.length < MAX_CUSTOM_EACH && (
        <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await send({ type: 'ADD_LINE', text })) setText('') }}>
          <input value={text} maxLength={MAX_CUSTOM_LENGTH} onChange={(e) => setText(e.target.value)} aria-label="Tình huống của bạn" placeholder="VD: Tèo hứa trả nợ lần thứ 9" className="min-w-0 flex-1 rounded-2xl border border-border bg-background px-4 py-3 text-fg outline-none placeholder:text-fg/50 focus:border-accent" />
          <Btn type="submit" disabled={busy || text.trim().length < 5}>Thêm</Btn>
        </form>
      )}
    </section>
  )
}

export function Lobby({ view, send, busy }: { view: RoomView; send: (c: Command) => Promise<boolean>; busy: boolean }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const owner = !!view.me?.owner
  const enough = view.members.length >= MIN_PLAYERS
  const host = view.members.find((m) => m.owner)

  async function invite() {
    const url = joinUrl(view.code)
    const text = `Vô chơi Meme Khó Đỡ, phòng ${view.code}`
    try {
      if (window.matchMedia('(pointer: coarse)').matches && navigator.share) await navigator.share({ title: 'Meme Khó Đỡ', text, url })
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch {
      // closed the share sheet
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <section className="flex items-center gap-4 rounded-3xl border border-border bg-surface p-4">
        <JoinQr code={view.code} size={132} />
        <div className="min-w-0">
          <p className="text-sm text-fg/70">Mã phòng</p>
          <p className="font-mono text-5xl font-bold tracking-wider text-fg">{view.code}</p>
          <Btn className="mt-2 min-h-11 px-4 py-2 text-sm" onClick={invite}>{copied ? 'Đã chép link ✓' : '🔗 Mời bạn bè'}</Btn>
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-center text-sm font-semibold text-fg/80">Đã vào phòng <span className="font-mono">{view.members.length}/{MAX_PLAYERS}</span></h3>
        <People members={view.members} />
      </section>

      <button type="button" disabled={!owner} onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-3xl border border-border bg-surface p-4 text-left enabled:hover:border-accent/50">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg"><span className="font-mono">{view.settings.rounds}</span> ván</span>
          <span className="block text-sm text-fg/70">{contentLabel(view.settings)}{view.customCount > 0 && `, thêm ${view.customCount} câu nhóm tự viết`}</span>
        </span>
        {owner && <span className="shrink-0 text-sm font-semibold text-accent-soft">Đổi</span>}
      </button>

      {view.settings.mode === 'packs' && <OwnLines view={view} send={send} busy={busy} />}

      <a href={`/tools/meme-party/screen?code=${view.code}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-3xl border border-dashed border-border p-4 text-sm text-fg/80 hover:border-accent/50">
        <span className="text-2xl">📺</span>
        <span>Có TV hay laptop? Mở app ở máy đó, nhập mã phòng rồi chọn <b className="font-semibold text-fg">màn hình khán giả</b>.</span>
      </a>

      <ActionBar>
        {owner ? (
          <Btn tone="primary" disabled={!enough || busy} className="w-full py-4 text-lg" onClick={() => void send({ type: 'START' })}>{enough ? 'Phát bài, vô ván!' : 'Đợi thêm ít nhất 1 người nữa'}</Btn>
        ) : (
          <p className="py-3 text-center text-sm font-medium text-fg/80">Đợi {host?.avatar} {host?.name} phát bài...</p>
        )}
      </ActionBar>

      {open && (
        <Sheet title="Cài đặt trận" onClose={() => setOpen(false)}>
          <SettingsPanel settings={view.settings} send={(c) => void send(c)} />
          <Btn tone="primary" className="mt-5 w-full" onClick={() => setOpen(false)}>Xong</Btn>
        </Sheet>
      )}
    </div>
  )
}
