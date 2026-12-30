'use client'
import { Chip, QUIET } from '@/components/tool-ui'
import { AMBIENT_KINDS, type ChimeKind, type SoundKind, type SoundSettings } from '@/lib/pomodoro-sound'

export const SOUND_NAME: Record<SoundKind, string> = { off: 'Tắt', rain: 'Tiếng mưa', brown: 'Nhiễu nâu', white: 'Nhiễu trắng', tick: 'Tích tắc' }
const SOUND_NOTE: Record<SoundKind, string> = {
  off: 'Không phát gì trong lúc tập trung.',
  rain: 'Mưa rào đều đều, có tiếng giọt rơi.',
  brown: 'Tiếng ù trầm và êm, như thác nước ở xa.',
  white: 'Tiếng xì đều, che tiếng ồn xung quanh.',
  tick: 'Đồng hồ gõ nhịp mỗi giây.',
}

/** Picks the background sound, its volume and the end-of-session chime. */
export function SoundPanel({ sound, running, onChange, onTry, onChime }: {
  sound: SoundSettings
  running: boolean
  onChange: (next: SoundSettings) => void
  /** A sound or the volume was touched: let it be heard for a moment. */
  onTry: (next: SoundSettings) => void
  onChime: (kind: ChimeKind) => void
}) {
  const set = (patch: Partial<SoundSettings>, hear = false) => {
    const next = { ...sound, ...patch }
    onChange(next)
    if (hear) onTry(next)
  }
  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div>
        <h3 className="font-display text-sm font-semibold text-fg">Âm thanh nền</h3>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Âm thanh nền">
          {(['off', ...AMBIENT_KINDS] as const).map((k) => (
            <Chip key={k} on={sound.kind === k} onClick={() => set({ kind: k }, true)}>{SOUND_NAME[k]}</Chip>
          ))}
        </div>
        <p className="mt-2.5 text-xs text-fg/70">
          {SOUND_NOTE[sound.kind]}
          {sound.kind !== 'off' && (running ? ' Đang phát cùng đồng hồ.' : ' Bấm Bắt đầu là phát, tạm dừng là ngưng.')}
        </p>
      </div>

      <label className={`block ${sound.kind === 'off' ? 'opacity-50' : ''}`}>
        <span className="flex items-baseline justify-between text-sm text-fg/80">Âm lượng<span className="font-mono text-base font-semibold tabular-nums text-fg">{sound.volume}</span></span>
        <input
          type="range" min={0} max={100} step={5} value={sound.volume} disabled={sound.kind === 'off'} aria-label="Âm lượng"
          onChange={(e) => set({ volume: Number(e.target.value) }, true)}
          className="mt-1 h-10 w-full cursor-pointer accent-accent [color-scheme:dark] disabled:cursor-not-allowed [[data-theme=light]_&]:[color-scheme:light]"
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <Chip on={sound.onBreak} onClick={() => set({ onBreak: !sound.onBreak })}>Phát cả lúc nghỉ</Chip>
        <Chip on={sound.chime} onClick={() => set({ chime: !sound.chime })}>Chuông khi hết giờ</Chip>
      </div>

      {sound.chime && (
        <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 border-t border-border pt-3">
          <span className="mr-1 text-xs text-fg/70">Nghe thử chuông</span>
          <button type="button" onClick={() => onChime('focus')} className={QUIET}>Hết tập trung</button>
          <button type="button" onClick={() => onChime('break')} className={QUIET}>Hết nghỉ</button>
        </div>
      )}

      <p className="text-xs text-fg/60">Âm thanh được tạo ngay trên máy bạn, không tải gì về nên không cần mạng.</p>
    </div>
  )
}
