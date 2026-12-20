'use client'
// "Tuỳ chỉnh…" for weather & distractions: a row in the lobby settings that shows
// how many are on, and a sheet with one switch per hazard (grouped, each with what
// it does and how to beat it) plus "Bật hết / Tắt hết".

import { useState } from 'react'
import { MUTATORS } from '@/lib/games/doodle-duel/daily'
import { SEASON_EVENTS } from '@/lib/games/doodle-duel/events'
import { HAZARDS, HAZARD_GROUPS, HAZARD_IDS, type HazardId, type HazardSwitches, enabledHazards, modesRequiring, toggleHazard } from '@/lib/games/doodle-duel/hazards'
import { Sheet } from './sheet'
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS, TAP, TEXT_2, TEXT_3 } from './ui'

// Modes whose identity is one hazard: it stays on in them whatever is switched off here.
const MODES = [
  ...SEASON_EVENTS.map((e) => ({ name: `sự kiện ${e.name}`, pool: e.rules.hazardPool })),
  ...MUTATORS.map((m) => ({ name: `thử thách ${m.name}`, pool: m.rules?.hazardPool })),
]
const REQUIRED: Record<HazardId, string[]> = Object.fromEntries(HAZARD_IDS.map((id) => [id, modesRequiring(id, MODES)])) as Record<HazardId, string[]>

function Switch({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-accent' : 'bg-border'}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${on ? 'left-6' : 'left-1'}`} />
    </span>
  )
}

export function HazardSettingsButton({ master, off, onChange }: { master: boolean; off: HazardId[]; onChange: (next: HazardSwitches) => void }) {
  const [open, setOpen] = useState(false)
  const on = enabledHazards({ hazards: master, hazardsOff: off })
  const count = { on: on.length, total: HAZARD_IDS.length }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        data-testid="hazard-custom"
        className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-border px-3 py-2 text-left transition hover:border-accent/40 ${FOCUS} ${TAP}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-fg">⚙️ Tuỳ chỉnh…</span>
          <span className="block text-[11px] text-muted">Bật / tắt riêng từng loại thời tiết, phân tâm, sự kiện</span>
        </span>
        <span className="shrink-0 font-mono text-[11px] text-accent-soft">
          {count.on}/{count.total} đang bật
        </span>
        <span aria-hidden className="text-muted">›</span>
      </button>
      {open && <HazardSettingsSheet master={master} off={off} onChange={onChange} onClose={() => setOpen(false)} />}
    </>
  )
}

function HazardSettingsSheet({ master, off, onChange, onClose }: { master: boolean; off: HazardId[]; onChange: (next: HazardSwitches) => void; onClose: () => void }) {
  const on = enabledHazards({ hazards: master, hazardsOff: off })
  const count = { on: on.length, total: HAZARD_IDS.length }
  const toggle = (id: HazardId) => onChange(toggleHazard({ hazards: master, hazardsOff: off }, id))
  return (
    <Sheet
      icon="🌦️"
      title="Thời tiết & phân tâm"
      description="Chọn loại nào được xuất hiện trong trận. Đấu online: theo cài đặt của chủ phòng."
      meta={
        <span className="font-mono text-[11px] text-accent-soft" data-testid="hazard-count">
          {count.on}/{count.total} đang bật
        </span>
      }
      onClose={onClose}
      bodyClassName="space-y-4"
      footer={
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => onChange({ hazards: master, hazardsOff: [...HAZARD_IDS] })} className={`${BTN_SECONDARY} ${FOCUS} ${TAP}`}>
            Tắt hết
          </button>
          <button type="button" onClick={() => onChange({ hazards: true, hazardsOff: [] })} className={`${BTN_SECONDARY} ${FOCUS} ${TAP}`}>
            Bật hết
          </button>
          <button type="button" onClick={onClose} className={`${BTN_PRIMARY} ${FOCUS} ${TAP}`}>
            Xong
          </button>
        </div>
      }
    >
      {!master && (
        <p className="rounded-xl border border-border bg-background/60 p-3 text-[11px] leading-relaxed text-fg/70">
          Công tắc chính đang tắt nên trận đấu thường không có thời tiết / phân tâm. Bật một mục bên dưới (hoặc &quot;Bật hết&quot;) để mở lại.
        </p>
      )}
      {HAZARD_GROUPS.map((g) => {
        const ids = HAZARD_IDS.filter((id) => HAZARDS[id].group === g.id)
        const onInGroup = ids.filter((id) => on.includes(id)).length
        return (
          <section key={g.id} aria-labelledby={`dd-hz-${g.id}`}>
            <h3 id={`dd-hz-${g.id}`} className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-fg/50">
              <span>
                {g.emoji} {g.label}
              </span>
              <span className="font-mono normal-case tracking-normal">
                {onInGroup}/{ids.length}
              </span>
            </h3>
            <ul className="space-y-2">
              {ids.map((id) => {
                const h = HAZARDS[id]
                const isOn = on.includes(id)
                const required = REQUIRED[id]
                return (
                  <li key={id}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isOn}
                      data-hazard={id}
                      onClick={() => toggle(id)}
                      className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-border px-3 py-2 text-left transition hover:border-accent/40 ${FOCUS}`}
                    >
                      <span aria-hidden className="w-7 shrink-0 text-center text-xl">
                        {h.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-fg">{h.name}</span>
                        <span className={`block text-[11px] ${TEXT_2}`}>{h.desc}</span>
                        <span className={`block text-[11px] ${TEXT_3}`}>🛡️ {h.counter}</span>
                        {required.length > 0 && <span className="block text-[11px] text-accent-soft">Luôn bật trong {required.join(', ')}</span>}
                      </span>
                      <Switch on={isOn} />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </Sheet>
  )
}
