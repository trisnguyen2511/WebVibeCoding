'use client'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { FOCUS, Panel, PRIMARY, QUIET, SECONDARY } from '@/components/tool-ui'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { COLORS, DURATIONS, extraLabel, MAX_EXTRAS, MAX_PLAYERS, MIN_PLAYERS, type Seconds } from '@/lib/chop-mau/core'
import type { Engine, View } from '@/lib/chop-mau/engine'
import { hasRealtime } from '@/lib/chop-mau/net'
import { ColorChip, ColorIcon, colorLabel, cx } from './ui'

export const STEPS: readonly (readonly [string, string])[] = [
  ['🎨', 'Mỗi người một màu và một hình riêng. Nhớ kỹ màu của mình'],
  ['📱', 'Chủ phòng bấm Bắt đầu, cả nhóm đặt hết điện thoại ngửa lên bàn'],
  ['👆', 'Màu của bạn hiện trên một máy bất kỳ. Chạm trúng là được 1 điểm'],
  ['🔀', 'Chạm xong màu nhảy ngay sang máy khác. Để lâu quá nó cũng tự nhảy'],
  ['✨', 'Ô có chữ ×2 được 2 điểm. Ô nhiễu xám chỉ để gây rối, chạm không được gì'],
  ['🏆', 'Hết giờ, ai nhiều điểm nhất thì thắng. Chạm nhầm màu người khác là tặng điểm cho họ'],
  ['➕', 'Ai có máy dư thì cho vào làm máy phụ: không có màu, chỉ thêm chỗ cho màu nhảy tới'],
]

/** One of a few exclusive choices, as one full-width switch. */
function Switch({ label, value, options, onChange }: { label: string; value: Seconds; options: readonly Seconds[]; onChange: (v: Seconds) => void }) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label={label}>
      {options.map((d) => (
        <button key={d} type="button" aria-pressed={value === d} onClick={() => onChange(d)} className={cx('min-h-[44px] rounded-lg px-1 text-sm font-medium transition-colors', FOCUS, value === d ? 'bg-accent text-white' : 'text-fg/70 hover:text-fg')}>
          <span className="font-mono">{d}</span> giây
        </button>
      ))}
    </div>
  )
}

function Toggle({ label, hint, on, onChange, disabled }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void; disabled: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-border bg-background px-3.5 py-2 text-left disabled:opacity-70"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{label}</span>
        <span className="block text-xs text-fg/60">{hint}</span>
      </span>
      <span className={cx('flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors', on ? 'bg-accent' : 'bg-overlay/20')}>
        <span className={cx('h-5 w-5 rounded-full bg-white transition-transform', on && 'translate-x-5')} />
      </span>
    </button>
  )
}

function Invite({ code }: { code: string }) {
  const [url, setUrl] = useState('')
  const { copied, copy } = useCopyToClipboard()
  useEffect(() => setUrl(`${window.location.origin}/tools/chop-mau?code=${code}`), [code])
  const share = () => {
    if (navigator.share) void navigator.share({ title: 'Chộp Màu', text: `Vào phòng ${code} chơi Chộp Màu`, url }).catch(() => undefined)
    else copy(url)
  }
  return (
    <div className="flex items-center gap-4">
      <div className="h-28 w-28 shrink-0 rounded-xl bg-white p-2">{url && <QRCodeSVG value={url} className="h-full w-full" bgColor="#FFFFFF" fgColor="#08080E" />}</div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-fg/60">Mã phòng</p>
        <p className="font-mono text-4xl font-bold tracking-widest text-fg" data-testid="room-code">{code}</p>
        <button type="button" onClick={share} className={cx(QUIET, '-ml-3 mt-1')}>
          {copied ? 'Đã chép link ✓' : 'Gửi link mời'}
        </button>
      </div>
    </div>
  )
}

export function Lobby({ engine, view, sound, onSound, onLeave, onRole }: { engine: Engine; view: View; sound: boolean; onSound: (on: boolean) => void; onLeave: () => void; onRole: (extra: boolean) => void }) {
  const room = view.room
  if (!room) return null
  const me = room.players.find((p) => p.id === engine.me)
  const here = room.players.filter((p) => view.online.includes(p.id)).length
  const spare = room.extras.filter((x) => view.online.includes(x.id)).length
  const amExtra = room.extras.some((x) => x.id === engine.me)
  const host = engine.host
  const canStart = here >= MIN_PLAYERS
  const hostName = room.players.find((p) => p.id === room.host)?.name ?? 'chủ phòng'

  return (
    <div className="space-y-4">
      <Panel title="Mời bạn bè" aside={<span className="font-mono text-xs text-fg/60">{room.players.length}/{MAX_PLAYERS}</span>}>
        <Invite code={engine.code} />
        <p className="mt-3 text-xs text-fg/60">Có máy dư? Mở link này trên máy đó rồi chọn <span className="font-medium text-fg/80">Làm máy phụ</span>: thêm máy trên bàn thì màu có thêm chỗ để nhảy.</p>
        {!hasRealtime && <p className="mt-3 rounded-lg border border-border bg-background px-3 py-2 text-xs text-fg/70">Bản chạy thử chưa nối mạng: chỉ các tab trong cùng trình duyệt này thấy nhau.</p>}
      </Panel>

      {me && (
        <section className="overflow-hidden rounded-2xl border border-border" aria-label="Màu của bạn">
          <div className="flex items-center gap-4 p-4" style={{ backgroundColor: COLORS[me.color].hex, color: COLORS[me.color].ink }}>
            <ColorIcon color={me.color} className="h-16 w-16 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium opacity-80">{me.name}, bạn là</p>
              <p className="font-display text-2xl font-bold" data-testid="my-color">{colorLabel(me.color)}</p>
            </div>
          </div>
          <div className="bg-surface p-4">
            <p className="mb-2 text-xs text-fg/60">Đổi màu khác (màu mờ là đã có người chọn)</p>
            <div className="grid grid-cols-8 gap-1.5">
              {COLORS.map((c, i) => {
                const owner = room.players.find((p) => p.color === i)
                const mine = owner?.id === engine.me
                return (
                  <button
                    key={c.name}
                    type="button"
                    aria-label={`${colorLabel(i)}${mine ? ' (đang chọn)' : owner ? ` (của ${owner.name})` : ''}`}
                    aria-pressed={mine}
                    disabled={!!owner}
                    onClick={() => engine.pickColor(i)}
                    className={cx('flex aspect-square min-h-[36px] items-center justify-center rounded-lg transition', mine && 'ring-2 ring-fg ring-offset-2 ring-offset-surface', owner && !mine && 'opacity-25')}
                    style={{ backgroundColor: c.hex }}
                  >
                    <ColorIcon color={i} className="h-[55%] w-[55%]" />
                  </button>
                )
              })}
            </div>
            {!host && room.extras.length < MAX_EXTRAS && (
              <button type="button" onClick={() => onRole(true)} className={cx(QUIET, '-ml-3 mt-2')}>Chuyển máy này thành máy phụ (không có màu)</button>
            )}
          </div>
        </section>
      )}

      {amExtra && (
        <section className="rounded-2xl border border-border bg-surface p-4" aria-label="Máy phụ">
          <div className="flex items-center gap-4">
            <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-fg/40 text-3xl">📱</span>
            <div className="min-w-0">
              <p className="text-xs text-fg/60">Máy này là</p>
              <p className="font-display text-2xl font-bold text-fg" data-testid="my-role">{extraLabel(room, engine.me)}</p>
            </div>
          </div>
          <p className="mt-3 text-sm text-fg/70">Không có màu riêng và không tính điểm. Cứ đặt lên bàn cùng các máy khác, màu của mọi người sẽ nhảy tới đây.</p>
          {room.players.length < MAX_PLAYERS && (
            <button type="button" onClick={() => onRole(false)} className={cx(QUIET, '-ml-3 mt-1')}>Đổi ý: vào chơi với một màu</button>
          )}
        </section>
      )}

      <Panel title="Người chơi" aside={<span className="text-xs text-fg/60">{view.live ? 'Đã kết nối' : 'Đang nối…'}</span>}>
        <ul className="space-y-2">
          {room.players.map((p) => {
            const away = !view.online.includes(p.id)
            return (
              <li key={p.id} className={cx('flex min-h-[48px] items-center gap-3', away && 'opacity-50')}>
                <ColorChip color={p.color} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{p.name}{p.id === engine.me && ' (bạn)'}</span>
                  <span className="block text-xs text-fg/60">
                    {colorLabel(p.color)}
                    {p.id === room.host && ' · chủ phòng'}
                    {away && ' · mất kết nối'}
                  </span>
                </span>
                {p.wins > 0 && <span className="font-mono text-xs text-fg/70">🏆 {p.wins}</span>}
                {host && p.id !== engine.me && (
                  <button type="button" onClick={() => engine.kick(p.id)} aria-label={`Mời ${p.name} ra khỏi phòng`} className="flex h-10 w-10 items-center justify-center rounded-lg text-fg/60 hover:bg-overlay/[0.06] hover:text-fg">
                    ✕
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        {room.extras.length > 0 && (
          <>
            <p className="mb-1 mt-4 text-xs text-fg/60">Máy phụ trên bàn <span className="font-mono">{room.extras.length}/{MAX_EXTRAS}</span></p>
            <ul className="space-y-2" aria-label="Máy phụ">
              {room.extras.map((x) => {
                const away = !view.online.includes(x.id)
                return (
                  <li key={x.id} className={cx('flex min-h-[48px] items-center gap-3', away && 'opacity-50')}>
                    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-fg/40 text-lg">📱</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{extraLabel(room, x.id)}{x.id === engine.me && ' (máy này)'}</span>
                      <span className="block text-xs text-fg/60">Không có màu{away && ' · mất kết nối'}</span>
                    </span>
                    {host && (
                      <button type="button" onClick={() => engine.kick(x.id)} aria-label={`Bỏ ${extraLabel(room, x.id)} khỏi phòng`} className="flex h-10 w-10 items-center justify-center rounded-lg text-fg/60 hover:bg-overlay/[0.06] hover:text-fg">
                        ✕
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Panel>

      <Panel title="Luật ván này">
        <div className="space-y-3">
          {host ? (
            <div>
              <p className="mb-1.5 text-xs text-fg/70">Thời gian một ván</p>
              <Switch label="Thời gian một ván" value={room.settings.seconds} options={DURATIONS} onChange={(seconds) => engine.settings({ seconds })} />
            </div>
          ) : (
            <p className="text-sm text-fg/80">Mỗi ván <span className="font-mono">{room.settings.seconds}</span> giây. {hostName} là người chỉnh luật.</p>
          )}
          <Toggle label="Ô nhân đôi ×2" hint="Thỉnh thoảng màu hiện kèm ×2, chạm được 2 điểm" on={room.settings.x2} onChange={(x2) => engine.settings({ x2 })} disabled={!host} />
          <Toggle label="Ô nhiễu gây rối" hint="Ô xám nhấp nháy hiện ra đánh lừa mắt, chạm không được gì" on={room.settings.noise} onChange={(noise) => engine.settings({ noise })} disabled={!host} />
        </div>
      </Panel>

      <details className="rounded-2xl border border-border bg-surface p-4">
        <summary className="cursor-pointer font-display text-base font-semibold text-fg">Cách chơi</summary>
        <ol className="mt-3 space-y-2">
          {STEPS.map(([icon, text]) => (
            <li key={text} className="flex gap-3 text-sm text-fg/80"><span aria-hidden>{icon}</span><span>{text}</span></li>
          ))}
        </ol>
      </details>

      <div className="flex gap-2">
        <button type="button" onClick={() => onSound(!sound)} aria-pressed={sound} className={cx(SECONDARY, 'flex-1')}>{sound ? '🔊 Có tiếng' : '🔇 Tắt tiếng'}</button>
        <button type="button" onClick={onLeave} className={cx(SECONDARY, 'flex-1')}>{host ? 'Đóng phòng' : 'Rời phòng'}</button>
      </div>

      <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {host ? (
          <button type="button" onClick={() => engine.start()} disabled={!canStart} className={cx(PRIMARY, 'w-full min-h-[52px] text-base')}>
            {canStart ? `Bắt đầu · ${here} người${spare ? ` + ${spare} máy phụ` : ''}` : `Cần ít nhất ${MIN_PLAYERS} người`}
          </button>
        ) : (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-center text-sm text-fg/80" role="status">
            {view.hostLost ? `Mất kết nối với ${hostName}…` : `Chờ ${hostName} bấm Bắt đầu`}
          </p>
        )}
      </div>
    </div>
  )
}
