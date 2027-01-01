'use client'
import { useEffect } from 'react'
import { PRIMARY, SECONDARY } from '@/components/tool-ui'
import { COLORS, MIN_PLAYERS, ranking } from '@/lib/chop-mau/core'
import type { Engine, View } from '@/lib/chop-mau/engine'
import { sounds } from '@/lib/chop-mau/sound'
import { ColorChip, ColorIcon, colorLabel, cx } from './ui'

const MEDALS = ['🥇', '🥈', '🥉']

/** The score of the round. `final` is false while the host's count has not arrived (it may still move by a tap). */
export function Result({ engine, view, final, sound, onLeave }: { engine: Engine; view: View; final: boolean; sound: boolean; onLeave: () => void }) {
  const room = view.room
  const rows = room ? ranking(view.board, room.players) : []
  const top = rows.filter((r) => r.rank === 1 && r.score > 0)
  const mine = rows.find((r) => r.id === engine.me)
  const won = !!mine && top.some((r) => r.id === mine.id)
  useEffect(() => {
    if (final && sound && won) sounds.win()
  }, [final, sound, won])
  if (!room) return null
  const here = room.players.filter((p) => view.online.includes(p.id)).length
  const hostName = room.players.find((p) => p.id === room.host)?.name ?? 'chủ phòng'
  const lead = top[0]

  return (
    <div className="space-y-4">
      <section
        className="cm-pop rounded-2xl p-5 text-center"
        style={lead ? { backgroundColor: COLORS[lead.color].hex, color: COLORS[lead.color].ink } : undefined}
        aria-live="polite"
      >
        {lead ? (
          <>
            <ColorIcon color={lead.color} className="mx-auto h-16 w-16" />
            <p className="mt-2 text-sm font-medium opacity-80">{top.length > 1 ? 'Đồng hạng nhất' : 'Người thắng'}</p>
            <p className="font-display text-3xl font-bold [overflow-wrap:anywhere]" data-testid="winner">{top.map((r) => r.name).join(' & ')}</p>
            <p className="mt-1 font-mono text-lg font-bold">{lead.score} điểm</p>
          </>
        ) : (
          <p className="font-display text-xl font-bold text-fg">Chưa ai chạm trúng lần nào 😅</p>
        )}
      </section>

      {mine && (
        <p className="text-center text-sm text-fg/80" role="status">
          {won ? 'Bạn thắng ván này! 🎉' : <>Bạn về hạng <span className="font-mono font-semibold text-fg">{mine.rank}</span> với <span className="font-mono font-semibold text-fg">{mine.score}</span> điểm</>}
          {!final && ' · đang chờ chủ phòng chốt điểm'}
        </p>
      )}

      {!mine && room.extras.some((x) => x.id === engine.me) && (
        <p className="text-center text-sm text-fg/70" role="status">Máy này là máy phụ nên không có điểm riêng.</p>
      )}

      <ol className="space-y-2" aria-label="Bảng xếp hạng">
        {rows.map((r) => (
          <li key={r.id} className={cx('flex min-h-[56px] items-center gap-3 rounded-xl border bg-surface px-3 py-2', r.id === engine.me ? 'border-accent' : 'border-border')}>
            <span className="w-8 shrink-0 text-center font-mono text-lg font-bold text-fg">{MEDALS[r.rank - 1] ?? r.rank}</span>
            <ColorChip color={r.color} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-fg">{r.name}{r.id === engine.me && ' (bạn)'}</span>
              <span className="block text-xs text-fg/60">{colorLabel(r.color)}{r.wins > 0 && <> · <span className="font-mono">🏆 {r.wins}</span></>}</span>
            </span>
            <span className="font-mono text-2xl font-bold text-fg" data-testid={`score-${r.color}`}>{r.score}</span>
          </li>
        ))}
      </ol>

      <div className="sticky bottom-0 -mx-4 space-y-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {engine.host ? (
          <>
            <button type="button" onClick={() => engine.start()} disabled={!final || here < MIN_PLAYERS} className={cx(PRIMARY, 'w-full min-h-[52px] text-base')}>Chơi ván nữa</button>
            <button type="button" onClick={() => engine.toLobby()} className={cx(SECONDARY, 'w-full')}>Về phòng chờ (đổi màu, đổi luật)</button>
          </>
        ) : (
          <>
            <p className="rounded-xl border border-border bg-surface px-4 py-3 text-center text-sm text-fg/80" role="status">
              {view.hostLost ? `Mất kết nối với ${hostName}…` : `Chờ ${hostName} bắt đầu ván nữa`}
            </p>
            <button type="button" onClick={onLeave} className={cx(SECONDARY, 'w-full')}>Rời phòng</button>
          </>
        )}
      </div>
    </div>
  )
}
