'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ToolShell } from '@/components/tool-shell'
import { GlyphPreview } from '@/components/games/doodle-duel/glyph-preview'
import type { BattleMode, BattleSettings } from '@/components/games/doodle-duel/battle'
import { DIFFICULTIES, DIFFICULTY_ORDER } from '@/lib/games/doodle-duel/bot'
import { HAZARDS, HAZARD_IDS } from '@/lib/games/doodle-duel/hazards'
import { sfx } from '@/lib/games/doodle-duel/sfx'
import { CATEGORY_LABEL, WEAPONS, WeaponCategory } from '@/lib/games/doodle-duel/weapons'

// Canvas + camera + MediaPipe only exist client-side.
const Battle = dynamic(() => import('@/components/games/doodle-duel/battle').then((m) => m.Battle), { ssr: false })

const SETTINGS_KEY = 'doodle-duel-settings'

type InputMode = 'camera' | 'touch'

interface LobbySettings {
  mode: BattleMode
  input: InputMode
  hazards: boolean
  gyro: boolean
  sound: boolean
}

const DEFAULTS: LobbySettings = { mode: 'normal', input: 'camera', hazards: true, gyro: true, sound: true }

interface Session {
  key: number
  settings: BattleSettings
  stream: MediaStream | null
  mirrored: boolean
}

interface DeviceOrientationEventiOS {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

const CATEGORY_ORDER: WeaponCategory[] = ['attack', 'defense', 'support', 'chaos']

export default function DoodleDuelPage() {
  const [s, setS] = useState<LobbySettings>(DEFAULTS)
  const [session, setSession] = useState<Session | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      if (raw) setS({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<LobbySettings>) })
      else if (!window.matchMedia('(pointer: coarse)').matches) setS({ ...DEFAULTS, input: 'touch', gyro: false })
    } catch {
      /* ignore bad saved settings */
    }
  }, [])

  const update = (patch: Partial<LobbySettings>) => {
    setS((prev) => {
      const next = { ...prev, ...patch }
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
      return next
    })
  }

  const stopStream = (stream: MediaStream | null) => stream?.getTracks().forEach((t) => t.stop())

  const start = async () => {
    sfx.unlock()
    setError(null)
    setStarting(true)
    // iOS only grants motion sensors from inside a tap — ask before any other await.
    let gyro = s.gyro
    if (gyro) {
      const DOE = typeof DeviceOrientationEvent !== 'undefined' ? (DeviceOrientationEvent as unknown as DeviceOrientationEventiOS) : null
      if (DOE && typeof DOE.requestPermission === 'function') {
        const res = await DOE.requestPermission().catch(() => 'denied' as const)
        if (res !== 'granted') gyro = false
      }
    }
    let stream: MediaStream | null = null
    let mirrored = false
    if (s.input === 'camera') {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        const facing = stream.getVideoTracks()[0]?.getSettings().facingMode
        mirrored = facing === 'user' || (!facing && !window.matchMedia('(pointer: coarse)').matches)
      } catch {
        setError('Không mở được camera (chưa cấp quyền hoặc máy không có camera) — vào trận với chế độ vẽ cảm ứng.')
        stream = null
      }
    }
    setStarting(false)
    setSession({
      key: Date.now(),
      stream,
      mirrored,
      settings: { mode: s.mode, hazards: s.hazards, useHand: !!stream, useGyro: gyro, sound: s.sound },
    })
  }

  const exit = useCallback(() => {
    setSession((cur) => {
      stopStream(cur?.stream ?? null)
      return null
    })
  }, [])

  const rematch = useCallback(() => {
    setSession((cur) => (cur ? { ...cur, key: Date.now(), settings: { ...cur.settings } } : cur))
  }, [])

  // Release the camera if the user navigates away mid-battle.
  const streamRef = useRef<MediaStream | null>(null)
  streamRef.current = session?.stream ?? null
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), [])

  if (session) {
    return (
      <ToolShell name="Doodle Duel AR" icon="🪄" hideHeader fullBleed>
        <Battle
          key={session.key}
          settings={session.settings}
          stream={session.stream}
          mirrored={session.mirrored}
          onExit={exit}
          onRematch={rematch}
        />
      </ToolShell>
    )
  }

  const modes: { id: BattleMode; avatar: string; name: string; label: string }[] = [
    ...DIFFICULTY_ORDER.map((d) => ({ id: d, avatar: DIFFICULTIES[d].avatar, name: DIFFICULTIES[d].botName, label: DIFFICULTIES[d].label })),
    { id: 'practice', avatar: '🎃', name: 'Bù Nhìn Tập Đánh', label: 'Luyện tập' },
  ]

  return (
    <ToolShell name="Doodle Duel AR" icon="🪄" description="Vẽ Là Chiến — vẽ bùa trong không khí để đánh nhau">
      <div className="space-y-6 pb-24">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-accent/40 bg-surface p-6">
          <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-accent/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 left-10 h-40 w-40 rounded-full bg-accent-soft/20 blur-3xl" />
          <div className="relative">
            <div className="flex gap-1 text-4xl">
              <span className="animate-bounce [animation-delay:-0.2s]">✍️</span>
              <span className="animate-bounce">⚔️</span>
              <span className="animate-bounce [animation-delay:-0.4s]">🐔</span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight text-fg">
              Doodle Duel <span className="text-accent-soft">AR</span>
            </h2>
            <p className="font-display text-sm font-semibold text-accent-soft">VẼ LÀ CHIẾN</p>
            <p className="mt-2 text-sm text-muted">
              Một tay cầm điện thoại, tay kia giơ ngón trỏ trước camera sau và <b className="text-fg">vẽ trong không khí</b> để
              triệu hồi phi tiêu, dép tổ ong, búa thần sấm hay… một con gà. Đỡ đòn đang bay thẳng vào mặt, giữa mưa gió,
              cúp điện và mẹ gọi về ăn cơm.
            </p>
          </div>
        </section>

        {/* Opponent */}
        <section>
          <h3 className="mb-2 font-display text-sm font-semibold text-fg">Chọn đối thủ</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {modes.map((m) => {
              const active = s.mode === m.id
              return (
                <button
                  key={m.id}
                  onClick={() => update({ mode: m.id })}
                  className={`rounded-2xl border p-3 text-left transition-all ${
                    active ? 'border-accent bg-accent/15 shadow-[0_0_24px_rgba(124,58,237,0.3)]' : 'border-border bg-surface hover:border-accent/40'
                  } ${m.id === 'practice' ? 'col-span-2 sm:col-span-1' : ''}`}
                >
                  <div className="text-3xl">{m.avatar}</div>
                  <div className="mt-1 text-xs font-semibold text-fg">{m.name}</div>
                  <div className={`text-[11px] ${active ? 'text-accent-soft' : 'text-muted'}`}>{m.label}</div>
                </button>
              )
            })}
          </div>
          <div className="mt-2 rounded-2xl border border-dashed border-border p-3 text-xs text-muted">
            👥 <b className="text-fg">Nhiều người chơi</b> (mỗi người một điện thoại, vào phòng bằng QR) — sắp ra mắt ở giai đoạn 2.
          </div>
        </section>

        {/* Settings */}
        <section className="rounded-2xl border border-border bg-surface p-4">
          <h3 className="mb-3 font-display text-sm font-semibold text-fg">Cách điều khiển</h3>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'camera', icon: '📷', title: 'Camera + tay', desc: 'Vẽ trong không khí trước camera sau' },
                { id: 'touch', icon: '👆', title: 'Vẽ cảm ứng', desc: 'Vẽ thẳng lên màn hình / chuột' },
              ] as const
            ).map((o) => (
              <button
                key={o.id}
                onClick={() => update({ input: o.id })}
                className={`rounded-xl border p-3 text-left transition ${
                  s.input === o.id ? 'border-accent bg-accent/15' : 'border-border hover:border-accent/40'
                }`}
              >
                <div className="text-xl">{o.icon}</div>
                <div className="text-xs font-semibold text-fg">{o.title}</div>
                <div className="text-[11px] text-muted">{o.desc}</div>
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-2">
            <Toggle on={s.hazards} onChange={(v) => update({ hazards: v })} label="🌧️ Thời tiết & phân tâm" hint="Mưa, gió, cúp điện, muỗi, quảng cáo, mẹ gọi…" />
            <Toggle on={s.gyro} onChange={(v) => update({ gyro: v })} label="🧭 AR con quay" hint="Đối thủ ghim vào một hướng trong phòng — xoay máy để nhắm" />
            <Toggle on={s.sound} onChange={(v) => update({ sound: v })} label="🔊 Âm thanh" hint="Hiệu ứng âm thanh tổng hợp" />
          </div>
          <p className="mt-3 text-[11px] text-muted">
            🔒 Hình ảnh camera chỉ xử lý ngay trên máy bạn, không gửi đi đâu. Lần đầu cần tải mô hình nhận diện tay (~8MB).
          </p>
        </section>

        {/* How to play */}
        <section>
          <h3 className="mb-2 font-display text-sm font-semibold text-fg">Cách chơi</h3>
          <ol className="grid gap-2 sm:grid-cols-3">
            {[
              ['🃏', 'Có 4 lá bài', 'Mỗi lá là một món đồ + một hình cần vẽ. Chấm trắng là điểm bắt đầu.'],
              ['☝️', 'Vẽ hình', 'Giơ ngón trỏ để vẽ, xòe tay để nhấc bút. Vẽ càng đẹp, món đồ càng mạnh.'],
              ['🛡️', 'Đỡ đòn', 'Đối thủ lộ món nó đang vẽ. Thấy đòn đỏ bay tới → vẽ khiên, chảo, ô kịp lúc!'],
            ].map(([icon, title, desc], i) => (
              <li key={title} className="rounded-2xl border border-border bg-surface p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/20 font-mono text-[11px] text-accent-soft">{i + 1}</span>
                  <span className="text-lg">{icon}</span>
                  <span className="text-xs font-semibold text-fg">{title}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted">{desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Arsenal */}
        <section>
          <h3 className="mb-2 font-display text-sm font-semibold text-fg">Kho vũ khí · {WEAPONS.length} món</h3>
          {CATEGORY_ORDER.map((cat) => (
            <div key={cat} className="mb-3">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{CATEGORY_LABEL[cat]}</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {WEAPONS.filter((w) => w.category === cat).map((w) => (
                  <div key={w.id} className="flex items-center gap-2 rounded-xl border border-border bg-surface p-2">
                    <div className="relative shrink-0 rounded-lg bg-background p-0.5">
                      <GlyphPreview glyph={w.glyph} className="h-10 w-10" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-fg">
                        {w.emoji} {w.name}
                      </div>
                      <div className="text-[10px] leading-tight text-muted">{w.blurb}</div>
                      {w.attack && (
                        <div className="mt-0.5 font-mono text-[10px] text-accent-soft">
                          {w.attack.damage} dmg · {(w.attack.travelMs / 1000).toFixed(1)}s
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        {/* Hazards */}
        <section>
          <h3 className="mb-2 font-display text-sm font-semibold text-fg">Thời tiết & phân tâm</h3>
          <div className="flex flex-wrap gap-1.5">
            {HAZARD_IDS.map((id) => (
              <span key={id} className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-fg" title={HAZARDS[id].warning}>
                {HAZARDS[id].emoji} {HAZARDS[id].name}
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* Start */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/85 p-3 backdrop-blur-md" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto max-w-4xl">
          {error && <p className="mb-2 text-center text-xs text-accent-soft">{error}</p>}
          <button
            onClick={start}
            disabled={starting}
            className="w-full rounded-2xl bg-accent py-3.5 font-display text-base font-bold text-white shadow-[0_0_30px_rgba(124,58,237,0.55)] transition active:scale-[0.98] disabled:opacity-60"
          >
            {starting ? 'Đang mở camera…' : `⚔️ VÀO TRẬN — ${modes.find((m) => m.id === s.mode)?.name ?? ''}`}
          </button>
        </div>
      </div>
    </ToolShell>
  )
}

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button onClick={() => onChange(!on)} className="flex w-full items-center gap-3 rounded-xl border border-border px-3 py-2 text-left transition hover:border-accent/40">
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-fg">{label}</div>
        <div className="text-[11px] text-muted">{hint}</div>
      </div>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-accent' : 'bg-border'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  )
}
