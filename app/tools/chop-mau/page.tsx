'use client'
import { useCallback, useEffect, useState } from 'react'
import { ToolShell } from '@/components/tool-shell'
import { Field, FIELD, Panel, PRIMARY, SECONDARY } from '@/components/tool-ui'
import { Lobby, STEPS } from '@/components/chop-mau/lobby'
import { Result } from '@/components/chop-mau/result'
import { Table } from '@/components/chop-mau/table'
import { ColorChip, cx, useEngine } from '@/components/chop-mau/ui'
import { loadProfile, loadTab, saveProfile, saveSeat, type Seat } from '@/lib/chop-mau/client'
import { COLORS, isCode, makeCode, NAME_MAX, tidyName } from '@/lib/chop-mau/core'
import type { Gone } from '@/lib/chop-mau/engine'
import { unlockSound } from '@/lib/chop-mau/sound'
import { useWakeLock } from '@/lib/use-wake-lock'

const WHY: Record<Exclude<Gone, 'taken'>, string> = {
  kick: 'Chủ phòng đã mời bạn ra khỏi phòng.',
  full: 'Phòng đã đủ chỗ: 8 người chơi, hoặc 8 máy phụ.',
  closed: 'Chủ phòng đã đóng phòng.',
}

const setUrlCode = (code: string | null) => window.history.replaceState(null, '', code ? `?code=${code}` : window.location.pathname)

export default function ChopMauPage() {
  const [ready, setReady] = useState(false)
  const [me, setMe] = useState('')
  const [name, setName] = useState('')
  const [sound, setSound] = useState(true)
  const [seat, setSeat] = useState<Seat | null>(null)
  const [code, setCode] = useState('')
  const [invited, setInvited] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  /** The round ended on this phone's clock a while ago and the host is silent: show what this phone counted. */
  const [stale, setStale] = useState(false)
  const { engine, view } = useEngine(seat, me, name)

  useEffect(() => {
    const profile = loadProfile()
    const tab = loadTab()
    setMe(tab.id)
    setName(profile.name)
    setSound(profile.sound)
    const fromLink = new URLSearchParams(window.location.search).get('code') ?? ''
    // A reload lands back in the same seat; a link to another room wins over the old seat.
    if (tab.seat && (profile.name || tab.seat.extra) && (!isCode(fromLink) || fromLink === tab.seat.code)) {
      setSeat(tab.seat)
      setUrlCode(tab.seat.code)
    } else if (isCode(fromLink)) {
      setCode(fromLink)
      setInvited(true)
    }
    setReady(true)
    // Sound stays locked until the page is touched; any touch will do.
    const unlock = () => unlockSound()
    const touches = ['pointerdown', 'touchend', 'click', 'keydown'] as const
    touches.forEach((type) => document.addEventListener(type, unlock))
    return () => touches.forEach((type) => document.removeEventListener(type, unlock))
  }, [])

  const enter = useCallback((next: Seat) => {
    // A spare phone may come in without a name.
    if (tidyName(name)) saveProfile({ name: tidyName(name) })
    setName(tidyName(name))
    saveSeat(next)
    setSeat(next)
    setUrlCode(next.code)
    setNotice(null)
  }, [name])

  const exit = useCallback((why: string | null) => {
    saveSeat(null)
    setSeat(null)
    setUrlCode(null)
    setInvited(false)
    setNotice(why)
  }, [])

  const gone = view?.gone ?? null
  useEffect(() => {
    if (!gone) return
    // Someone already runs a room on this code: quietly take another one.
    if (gone === 'taken') enter({ code: makeCode(), host: true })
    else exit(WHY[gone])
  }, [enter, exit, gone])

  const phase = view?.phase ?? 'lobby'
  useEffect(() => {
    setStale(false)
    if (phase !== 'over') return
    const timer = setTimeout(() => setStale(true), 3000)
    return () => clearTimeout(timer)
  }, [phase])

  const changeSound = (on: boolean) => {
    setSound(on)
    saveProfile({ sound: on })
  }
  const leave = () => {
    engine?.leave()
    exit(null)
  }
  /** This phone switches between playing and being a spare phone. The host moves it on the next heartbeat. */
  const changeRole = (extra: boolean) => {
    if (!seat || seat.host) return
    if (!extra && !tidyName(name)) {
      // A player needs a name: back to the door of the same room to type one.
      const room = seat.code
      leave()
      setCode(room)
      setInvited(true)
      setUrlCode(room)
      return
    }
    const next = { ...seat, extra }
    saveSeat(next)
    setSeat(next)
  }

  const onTable = !!engine && !!view?.room && (phase === 'countdown' || phase === 'play' || (phase === 'over' && !stale))
  // Phones lie on the table for minutes with nobody touching the glass in the right place: keep them awake.
  useWakeLock(!!seat)

  const named = name.trim().length > 0
  return (
    <ToolShell name="Chộp Màu" icon="🖐️" description="Đặt hết điện thoại lên bàn, chạm trúng màu của mình trước khi nó nhảy sang máy khác">
      {!ready ? (
        <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface" />
      ) : !seat ? (
        <div className="space-y-4">
          {notice && <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-fg" role="alert">{notice}</p>}
          <div className="flex justify-center gap-1.5" aria-hidden>
            {COLORS.map((c, i) => <ColorChip key={c.name} color={i} size={36} />)}
          </div>
          <Panel title={invited ? `Bạn được mời vào phòng ${code}` : 'Chơi cùng bạn bè, mỗi người một máy'}>
            <div className="space-y-3">
              <Field label="Tên của bạn">
                <input className={FIELD} value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Tí" autoComplete="nickname" enterKeyHint="done" />
              </Field>
              {!invited && (
                <button type="button" disabled={!named} onClick={() => enter({ code: makeCode(), host: true })} className={cx(PRIMARY, 'w-full min-h-[52px] text-base')}>
                  Tạo phòng mới
                </button>
              )}
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (named && isCode(code)) enter({ code, host: false })
                }}
              >
                <input
                  className={cx(FIELD, 'font-mono text-lg tracking-widest')}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  inputMode="numeric"
                  placeholder="Mã phòng 4 số"
                  aria-label="Mã phòng 4 số"
                />
                <button type="submit" disabled={!named || !isCode(code)} className={cx(invited ? PRIMARY : SECONDARY, 'shrink-0')}>Vào phòng</button>
              </form>
              <button type="button" disabled={!isCode(code)} onClick={() => enter({ code, host: false, extra: true })} className={cx(SECONDARY, 'w-full')}>
                📱 Làm máy phụ, không cần tên
              </button>
              <p className="text-xs text-fg/60">Máy phụ là máy dư đặt thêm lên bàn: không ai chơi bằng nó, nó chỉ thêm chỗ cho màu nhảy tới.</p>
              {invited && (
                <button type="button" onClick={() => { setInvited(false); setCode(''); setUrlCode(null) }} className="min-h-[40px] text-xs text-fg/70 hover:text-fg">
                  Không, tôi muốn tạo phòng riêng
                </button>
              )}
              {!named && <p className="text-xs text-fg/60">Nhập tên trước để cả bàn biết màu nào là của ai.</p>}
            </div>
          </Panel>
          <Panel title="Cách chơi">
            <ol className="space-y-2.5">
              {STEPS.map(([icon, text]) => (
                <li key={text} className="flex gap-3 text-sm text-fg/80"><span aria-hidden>{icon}</span><span>{text}</span></li>
              ))}
            </ol>
          </Panel>
        </div>
      ) : !engine || !view?.room ? (
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5 text-center" role="status">
          <p className="font-display text-lg font-semibold text-fg">
            {view?.notFound ? <>Không thấy phòng <span className="font-mono">{seat.code}</span></> : <>Đang vào phòng <span className="font-mono">{seat.code}</span>…</>}
          </p>
          {view?.notFound && <p className="text-sm text-fg/70">Kiểm tra lại mã, và nhớ là máy của chủ phòng phải đang mở game. Vẫn đang thử nối tiếp…</p>}
          <button type="button" onClick={leave} className={SECONDARY}>Quay lại</button>
        </div>
      ) : phase === 'lobby' ? (
        <Lobby engine={engine} view={view} sound={sound} onSound={changeSound} onLeave={leave} onRole={changeRole} />
      ) : onTable ? null : (
        <Result engine={engine} view={view} final={phase === 'result'} sound={sound} onLeave={leave} />
      )}
      {onTable && engine && view && <Table engine={engine} view={view} sound={sound} />}
    </ToolShell>
  )
}
