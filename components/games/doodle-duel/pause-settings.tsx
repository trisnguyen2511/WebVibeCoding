'use client'

// Cài đặt nhanh inside the ⏸ menu: sound, music, 💬 hints, 📊 FPS panel, Rung, hand sensitivity / left hand,
// hand size, and fullscreen. Every change applies at once; the battle screen persists it.

import { HAND_SCALE_MAX, HAND_SCALE_MIN, HAND_SCALE_STEP, handScaleLabel, parseHandScale } from '@/lib/games/doodle-duel/hand-size'
import { QuickSettings, SENSITIVITY_OPTIONS, percentLabel } from '@/lib/games/doodle-duel/quick-settings'
import { GRAPHICS_OPTIONS } from '@/lib/games/doodle-duel/renderer-choice'

/** Shared with the lobby settings card. */
export const INK_LIVE_LABEL = '👀 Xem đối thủ vẽ (realtime)'

const FOCUS_RING = 'outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F0F1A]'

interface Props {
  value: QuickSettings
  onChange: (patch: Partial<QuickSettings>) => void
  /** The hand comes from the camera (sensitivity matters) — otherwise touch (left hand matters). */
  cameraMode: boolean
  canVibrate: boolean
  /** Short preview sound after moving the volume slider. */
  onPreview: () => void
  fullscreen: { supported: boolean; active: boolean; toggle: () => void }
  /** Camera lens (shown while the hand comes from the camera): switch 1x ↔ 0.5x mid-match. */
  lens?: { value: 'normal' | 'ultra'; busy: boolean; note?: string | null; change: (lens: 'normal' | 'ultra') => void } | null
  /** Online match: show the "👀 Xem đối thủ vẽ (realtime)" switch. */
  online?: boolean
  /** The new renderer could not start on this device: say so under 🎨 Đồ hoạ. */
  graphicsNote?: string | null
}

const LENS_OPTIONS = [
  { id: 'normal', label: 'Thường 1x', hint: 'Ống chính' },
  { id: 'ultra', label: 'Góc rộng 0.5x', hint: 'Thấy tay rộng hơn' },
] as const

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-1 text-left ${FOCUS_RING}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white/90">{label}</span>
        {hint && <span className="block text-[11px] leading-snug text-white/60">{hint}</span>}
      </span>
      <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition motion-reduce:transition-none ${on ? 'bg-accent' : 'bg-white/20'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  )
}

export function PauseSettings({ value, onChange, cameraMode, canVibrate, onPreview, fullscreen, lens = null, online = false, graphicsNote = null }: Props) {
  const vol = value.sound ? percentLabel(value.sfxVolume) : 'tắt'
  return (
    <section aria-labelledby="dd-quick-title" className="mt-4 rounded-2xl border border-border bg-black/25 px-3 pb-2 pt-3 [@media(max-height:500px)]:mt-0">
      <h3 id="dd-quick-title" className="text-[11px] font-semibold uppercase tracking-wide text-white/60">
        Cài đặt nhanh
      </h3>

      {/* Âm lượng hiệu ứng + nút tắt/bật âm thanh */}
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange({ sound: !value.sound })}
          aria-pressed={!value.sound}
          aria-label={value.sound ? 'Tắt âm thanh' : 'Bật âm thanh'}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-lg transition ${
            value.sound ? 'border-white/15 bg-white/5' : 'border-accent-soft/60 bg-accent/20'
          } ${FOCUS_RING}`}
        >
          <span aria-hidden>{value.sound ? '🔊' : '🔇'}</span>
        </button>
        <label className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-white/90">Hiệu ứng</span>
            <span className="font-mono text-xs tabular-nums text-accent-soft">{vol}</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(value.sfxVolume * 100)}
            disabled={!value.sound}
            onChange={(e) => onChange({ sfxVolume: Number(e.target.value) / 100 })}
            onPointerUp={onPreview}
            onKeyUp={onPreview}
            aria-label="Âm lượng hiệu ứng"
            aria-valuetext={vol}
            className="h-8 w-full cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-40"
          />
        </label>
      </div>

      <div className="mt-1 divide-y divide-white/5">
        {online && (
          <Switch
            on={value.inkLive}
            onChange={(v) => onChange({ inkLive: v })}
            label={INK_LIVE_LABEL}
            hint={value.inkLive ? 'Thấy từng nét đối thủ đang vẽ, ngay trên đầu họ' : 'Chỉ báo “đang vẽ…” như cũ'}
          />
        )}
        <Switch on={value.sound && value.music} onChange={(v) => onChange({ music: v })} label="🎵 Nhạc nền" />
        <Switch
          on={value.hints}
          onChange={(v) => onChange({ hints: v })}
          label="💬 Hướng dẫn"
          hint={value.hints ? 'Mẹo chơi hiện trong làn khói phép, góc trên bên phải' : 'Đã tắt — không hiện mẹo chơi'}
        />
        <Switch
          on={value.showFps}
          onChange={(v) => onChange({ showFps: v })}
          label="📊 Bảng FPS"
          hint="Số khung hình mỗi giây, ở góc trên bên phải"
        />
        <Switch
          on={value.haptics && canVibrate}
          onChange={(v) => canVibrate && onChange({ haptics: v })}
          label="📳 Rung"
          hint={canVibrate ? 'Khi trúng đòn, đỡ đòn, thắng / thua / hòa' : 'Máy / trình duyệt này không hỗ trợ rung'}
        />
        {cameraMode && lens && (
          <div role="group" aria-labelledby="dd-quick-lens" aria-busy={lens.busy} className="py-2">
            <div id="dd-quick-lens" className="mb-1.5 flex items-baseline justify-between gap-2 px-1">
              <span className="text-sm font-semibold text-white/90">📷 Ống kính</span>
              {lens.busy && <span className="text-[11px] text-accent-soft">Đang đổi camera…</span>}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {LENS_OPTIONS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={lens.value === o.id}
                  disabled={lens.busy}
                  onClick={() => lens.change(o.id)}
                  className={`min-h-[44px] rounded-lg border px-2 py-1 text-left transition disabled:opacity-60 ${FOCUS_RING} ${
                    lens.value === o.id ? 'border-accent bg-accent/20 text-white' : 'border-white/10 text-white/70 hover:border-accent-soft/50'
                  }`}
                >
                  <span className="block text-xs font-semibold">{o.label}</span>
                  <span className="block text-[10px] text-white/60">{o.hint}</span>
                </button>
              ))}
            </div>
            {lens.note && <p className="mt-1 px-1 text-[11px] leading-snug text-accent-soft">{lens.note}</p>}
          </div>
        )}
        {cameraMode ? (
          <div role="group" aria-labelledby="dd-quick-sens" className="py-2">
            <div id="dd-quick-sens" className="mb-1.5 px-1 text-sm font-semibold text-white/90">
              ✋ Độ nhạy tay
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {SENSITIVITY_OPTIONS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={value.sensitivity === o.id}
                  onClick={() => onChange({ sensitivity: o.id })}
                  className={`min-h-[44px] rounded-lg border text-xs font-semibold transition ${FOCUS_RING} ${
                    value.sensitivity === o.id ? 'border-accent bg-accent/20 text-white' : 'border-white/10 text-white/70 hover:border-accent-soft/50'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Switch on={value.leftHanded} onChange={(v) => onChange({ leftHanded: v })} label="🫲 Tay trái" hint="Bàn tay nghỉ ở góc trái màn hình" />
        )}
        <div role="group" aria-labelledby="dd-quick-gfx" className="py-2">
          <div id="dd-quick-gfx" className="mb-1.5 px-1 text-sm font-semibold text-white/90">
            🎨 Đồ hoạ
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {GRAPHICS_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={value.graphics === o.id}
                onClick={() => onChange({ graphics: o.id })}
                className={`min-h-[44px] rounded-lg border px-2 py-1 text-left transition ${FOCUS_RING} ${
                  value.graphics === o.id ? 'border-accent bg-accent/20 text-white' : 'border-white/10 text-white/70 hover:border-accent-soft/50'
                }`}
              >
                <span className="block text-xs font-semibold">{o.label}</span>
                <span className="block text-[11px] text-white/60">{o.hint}</span>
              </button>
            ))}
          </div>
          {graphicsNote && <p className="mt-1 px-1 text-[11px] leading-snug text-accent-soft">{graphicsNote}</p>}
        </div>
        <label className="block px-1 py-2">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-white/90">✋ Cỡ bàn tay</span>
            <span className="font-mono text-xs tabular-nums text-accent-soft">{handScaleLabel(value.handScale)}</span>
          </span>
          <input
            type="range"
            min={Math.round(HAND_SCALE_MIN * 100)}
            max={Math.round(HAND_SCALE_MAX * 100)}
            step={Math.round(HAND_SCALE_STEP * 100)}
            value={Math.round(value.handScale * 100)}
            onChange={(e) => onChange({ handScale: parseHandScale(Number(e.target.value) / 100) })}
            aria-label="Cỡ bàn tay"
            aria-valuetext={handScaleLabel(value.handScale)}
            className="h-8 w-full cursor-pointer accent-accent"
          />
        </label>
      </div>

      {fullscreen.supported && (
        <button
          type="button"
          onClick={fullscreen.toggle}
          className={`mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white/90 hover:border-accent-soft/60 ${FOCUS_RING}`}
        >
          <svg viewBox="0 0 16 16" className="h-4 w-4 fill-none stroke-current" strokeWidth={1.6} aria-hidden>
            {fullscreen.active ? (
              <path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" />
            ) : (
              <path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" />
            )}
          </svg>
          {fullscreen.active ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
        </button>
      )}
    </section>
  )
}
