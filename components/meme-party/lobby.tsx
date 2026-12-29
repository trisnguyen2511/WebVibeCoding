'use client'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { cardImage, CARDS, deckOf, MEME_IDS, MEME_PACKS, packSize } from '@/lib/meme-party/cards'
import { BOT_ID, MAX_CUSTOM_EACH, MAX_HAND, MAX_PLAYERS, MAX_ROUNDS, MIN_HAND, MIN_PLAYERS, MIN_ROUNDS, type Command, type RoomView, type Settings } from '@/lib/meme-party/types'
import { PACKS, STORIES, storyById, totalRounds } from '@/lib/meme-party/situations'
import { LibrarySheet } from './library'
import { ReactBar } from './play-phases'
import { ActionBar, Btn, cx, People, Sheet } from './ui'
import { LineForm } from './write'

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
  return s.packs.length === PACKS.length ? `Trộn cả ${PACKS.length} bộ tình huống` : PACKS.filter((p) => s.packs.includes(p.id)).map((p) => `${p.icon} ${p.name}`).join(', ')
}

export const memeLabel = (s: Settings) =>
  s.memes.length === MEME_PACKS.length ? `Đủ ${MEME_PACKS.length} gói meme` : MEME_PACKS.filter((p) => s.memes.includes(p.id)).map((p) => `${p.icon} ${p.name}`).join(', ')

export const MatchSize = ({ settings }: { settings: Settings }) => (
  <><span className="font-mono">{totalRounds(settings)}</span> ván · mỗi người <span className="font-mono">{settings.handSize}</span> lá</>
)

const choice = (on: boolean) => cx('rounded-2xl border px-4 py-3 text-left transition', on ? 'border-accent bg-accent/15 text-fg' : 'border-border bg-surface text-fg/80 hover:border-accent/50')

/** − number + with the number itself typeable. Reports only values inside the limits. */
function NumberField({ id, label, unit, value, min, max, onChange }: { id: string; label: string; unit: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  const step = (d: number) => { setText(null); onChange(clamp(value + d)) }
  const knob = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl font-bold text-fg transition hover:bg-overlay/[0.06] disabled:opacity-30'
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface py-2 pl-4 pr-2">
      <label htmlFor={id} className="min-w-0 flex-1">
        <span className="block font-semibold text-fg">{label}</span>
        <span className="block text-xs text-fg/70">từ <span className="font-mono">{min}</span> tới <span className="font-mono">{max}</span> {unit}</span>
      </label>
      <div className="flex items-center">
        <button type="button" aria-label={`Bớt ${label.toLowerCase()}`} disabled={value <= min} onClick={() => step(-1)} className={knob}>−</button>
        <input
          id={id} inputMode="numeric" autoComplete="off" value={text ?? String(value)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, 2)
            setText(digits)
            if (digits) onChange(clamp(Number(digits)))
          }}
          onBlur={() => setText(null)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          className="h-12 w-14 rounded-xl border border-border bg-background text-center font-mono text-2xl font-bold text-fg outline-none focus:border-accent"
        />
        <button type="button" aria-label={`Thêm ${label.toLowerCase()}`} disabled={value >= max} onClick={() => step(1)} className={knob}>+</button>
      </div>
    </div>
  )
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

function MemePacks({ memes, handSize, set }: { memes: string[]; handSize: number; set: (next: Partial<Settings>) => void }) {
  const [look, setLook] = useState(false)
  const all = memes.length === MEME_PACKS.length
  const cards = deckOf(memes).length
  // One hand is kept aside for swapping, so the pack feeds one person less than it could.
  const feeds = Math.floor(cards / handSize) - 1
  return (
    <section>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-fg">Gói meme <span className="font-mono font-normal text-fg/70">{cards}/{CARDS.length} lá</span></h3>
        <button type="button" onClick={() => set({ memes: all ? [] : [...MEME_IDS] })} className="min-h-11 px-1 text-sm font-semibold text-accent-soft">{all ? 'Bỏ chọn hết' : 'Chọn hết'}</button>
      </div>
      <div className="space-y-2">
        {MEME_PACKS.map((p) => {
          const on = memes.includes(p.id)
          return (
            <button key={p.id} type="button" role="checkbox" aria-checked={on} onClick={() => set({ memes: toggle(memes, p.id) })} className={cx(choice(on), 'flex w-full items-center gap-3 !px-3 !py-2.5')}>
              <span className="flex shrink-0 -space-x-4" aria-hidden>
                {p.samples.map((id, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={id} src={cardImage(id)} alt="" width={44} height={44} className={cx('h-11 w-11 rounded-lg border-2 border-background bg-white object-cover', i === 1 && 'z-10', !on && 'opacity-50')} />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{p.icon} {p.name}</span>
                <span className="block text-xs text-fg/70"><span className="font-mono">{packSize(p.id)}</span> lá · {p.hint}</span>
              </span>
              <span aria-hidden className="w-4 shrink-0 font-mono">{on ? '✓' : ''}</span>
            </button>
          )
        })}
      </div>
      <Btn className="mt-2 w-full" onClick={() => setLook(true)}>👀 Xem kho meme</Btn>
      {look && <LibrarySheet first={MEME_IDS.find((id) => memes.includes(id))} onClose={() => setLook(false)} />}
      {memes.length > 0 && feeds < MAX_PLAYERS && (
        <p role="status" className="mt-2 rounded-2xl border border-accent bg-accent/10 px-4 py-3 text-sm text-fg">
          Chừng này meme đủ cho <span className="font-mono">{Math.max(1, feeds)}</span> người, mỗi người <span className="font-mono">{handSize}</span> lá. Đông hơn thì mỗi người được ít lá lại, hoặc bạn chọn thêm gói.
        </p>
      )}
    </section>
  )
}

function SettingsPanel({ settings, set }: { settings: Settings; set: (next: Partial<Settings>) => void }) {
  const rounds = totalRounds(settings)
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <NumberField id="mk-hand" label="Số lá mỗi người" unit="lá" value={settings.handSize} min={MIN_HAND} max={MAX_HAND} onChange={(handSize) => set({ handSize })} />
        <NumberField id="mk-rounds" label="Số ván" unit="ván" value={settings.rounds} min={MIN_ROUNDS} max={MAX_ROUNDS} onChange={(n) => set({ rounds: n })} />
        {rounds < settings.rounds && <p role="status" className="px-1 text-sm text-fg/80">Kịch bản chỉ có <span className="font-mono">{rounds}</span> chương nên trận này chơi <span className="font-mono">{rounds}</span> ván.</p>}
        <p className="px-1 text-sm text-fg/70">
          Mỗi ván đánh mất một lá. {rounds > settings.handSize ? 'Hết bài thì cả bàn được phát tay mới.' : rounds === settings.handSize && rounds > 1 ? 'Ván cuối chỉ còn 1 lá, khỏi lựa.' : rounds > 1 && <>Ván cuối còn <span className="font-mono">{settings.handSize - rounds + 1}</span> lá để lựa.</>}
        </p>
      </div>
      <button type="button" role="switch" aria-checked={settings.twists} onClick={() => set({ twists: !settings.twists })} className={cx(choice(settings.twists), 'flex w-full items-center gap-3')}>
        <span className="text-2xl">🎁</span>
        <span className="min-w-0 flex-1"><span className="block font-semibold">Ván bất ngờ</span><span className="block text-xs text-fg/70">Ván đổi luật, ván cuối 2 cúp (từ 3 ván), mỗi người được tất tay một lần</span></span>
        <span aria-hidden className={cx('flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition', settings.twists ? 'bg-accent' : 'bg-fg/25')}><span className={cx('h-5 w-5 rounded-full bg-white transition', settings.twists && 'translate-x-5')} /></span>
      </button>
      <button type="button" role="switch" aria-checked={settings.bot} onClick={() => set({ bot: !settings.bot })} className={cx(choice(settings.bot), 'flex w-full items-center gap-3')}>
        <span className="text-2xl">🤖</span>
        <span className="min-w-0 flex-1"><span className="block font-semibold">Thêm Máy Đánh Đại</span><span className="block text-xs text-fg/70">Mỗi ván máy bốc bừa một lá. Thua nó thì tự hiểu</span></span>
        <span aria-hidden className={cx('flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition', settings.bot ? 'bg-accent' : 'bg-fg/25')}><span className={cx('h-5 w-5 rounded-full bg-white transition', settings.bot && 'translate-x-5')} /></span>
      </button>
      <MemePacks memes={settings.memes} handSize={settings.handSize} set={set} />
      <section>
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
                  <button key={p.id} type="button" role="checkbox" aria-checked={on} disabled={last} onClick={() => set({ packs: toggle(settings.packs, p.id) })} className={cx(choice(on), 'flex w-full items-center gap-3')}>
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
      </section>
    </div>
  )
}

/** Changes stay on this phone until the sheet closes, then go to the room in one go. */
function SettingsSheet({ settings, save, busy, onClose }: { settings: Settings; save: (s: Settings) => Promise<boolean>; busy: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(settings)
  const empty = draft.memes.length === 0
  const same = JSON.stringify(draft) === JSON.stringify(settings)
  const done = async () => {
    if (busy) return
    if (same || (await save(empty ? { ...draft, memes: settings.memes } : draft))) onClose()
  }
  return (
    <Sheet title="Cài đặt trận" onClose={() => void done()}>
      <SettingsPanel settings={draft} set={(next) => setDraft((d) => ({ ...d, ...next }))} />
      {/* Covers the sheet's own bottom padding too, so nothing shows through under the button. */}
      <div className="sticky bottom-[calc(-1*max(1.25rem,env(safe-area-inset-bottom)))] z-20 -mx-5 -mb-[max(1.25rem,env(safe-area-inset-bottom))] mt-5 bg-background px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <Btn tone="primary" className="w-full" disabled={empty || busy} onClick={() => void done()}>{empty ? 'Chọn ít nhất 1 gói meme' : 'Xong'}</Btn>
      </div>
    </Sheet>
  )
}

function OwnLines({ view, send, busy }: { view: RoomView; send: (c: Command) => Promise<boolean>; busy: boolean }) {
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
        <LineForm send={send} busy={busy} />
      )}
    </section>
  )
}

export function Lobby({ view, send, busy, react, fresh, onSettled }: { view: RoomView; react: (emoji: string) => void; send: (c: Command) => Promise<boolean>; busy: boolean; fresh?: boolean; onSettled?: () => void }) {
  const [open, setOpen] = useState(!!fresh)
  const [copied, setCopied] = useState(false)
  const owner = !!view.me?.owner
  const enough = view.members.filter((m) => m.id !== BOT_ID).length >= MIN_PLAYERS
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
        {owner && view.members.length === MIN_PLAYERS && !view.settings.bot && <button type="button" disabled={busy} onClick={() => void send({ type: 'SETTINGS', settings: { bot: true } })} className="mx-auto mt-1 block min-h-11 text-sm font-medium text-accent-soft">🤖 Có 2 người thôi hả? Rủ thêm Máy Đánh Đại</button>}
      </section>

      <button type="button" disabled={!owner} onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-3xl border border-border bg-surface p-4 text-left enabled:hover:border-accent/50">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg"><MatchSize settings={view.settings} /></span>
          <span className="block text-sm text-fg/70">{memeLabel(view.settings)}</span>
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
          <><ReactBar react={react} /><p className="py-1 text-center text-sm font-medium text-fg/80">Đợi {host?.avatar} {host?.name} phát bài...</p></>
        )}
      </ActionBar>

      {open && owner && <SettingsSheet settings={view.settings} busy={busy} save={(settings) => send({ type: 'SETTINGS', settings })} onClose={() => { setOpen(false); onSettled?.() }} />}
    </div>
  )
}
