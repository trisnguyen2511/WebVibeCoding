'use client'
import dynamic from 'next/dynamic'
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Portal } from '@/components/portal'
import { ToolShell } from '@/components/tool-shell'
import { Field, FIELD, Panel, PRIMARY, QUIET, SECONDARY } from '@/components/tool-ui'
import { Invite } from '@/components/games/ar/invite'
import { Paper, savePaper } from '@/components/games/ar/paper'
import { PersonRow } from '@/components/games/ar/people'
import { useSite } from '@/components/games/ar/use-site'
import { askMotion, loadEngine } from '@/lib/games/ar/engine'
import { enter, loadName, loadSeat, newSeat, saveName, saveSeat, type Seat } from '@/lib/games/ar/seat'
import { difference, MAX_PEOPLE, NAME_MAX, Site, tidyName } from '@/lib/games/ar/site'
import { load, roofless, SIZES, type Size } from '@/lib/games/ar/world'
import { normalizeRoomCode } from '@/lib/games/p2p'
import { useWakeLock } from '@/lib/use-wake-lock'

const Stage = dynamic(() => import('@/components/games/ar/stage').then((m) => m.Stage), { ssr: false })

const SIZE_HINT: Record<Size, string> = {
  0.1: 'Mô hình nhỏ trên sàn hoặc trên bàn',
  0.25: 'Nhà mẫu rộng gần 2 m, vừa phòng nhỏ',
  0.5: 'Nhà mẫu rộng 3,5 m, bước vào trong được. Cần phòng rộng',
  1: 'Cỡ thật, nhà mẫu rộng 7 m. Nên chơi ngoài sân',
}

const STEPS = [
  'In tờ giấy, đặt nằm phẳng giữa sàn, dán mép nếu dễ bay',
  'Bấm Bắt đầu, cho phép camera và cảm biến',
  'Hướng máy vào tờ giấy, đưa máy qua lại vài giây cho đầy thanh quét',
  'Xong thì rời mắt khỏi giấy: ngắm vòng tròn giữa màn hình vào sàn hoặc vào khối, bấm Đặt. Giữ nút để xây liên tục',
  'Đi vòng quanh nhà, nhìn lên xây nóc, rồi quay lại nhìn tờ giấy để xem nhà lệch bao nhiêu',
  'Xây chung: mọi người quét cùng một tờ giấy, đừng dời giấy khi đang chơi. Mỗi người có một màu, tên nổi trên máy của họ. Thấy nhà lệch nhau thì từng người nhìn lại tờ giấy',
]

const setUrl = (code: string | null) => window.history.replaceState(null, '', code ? `?phong=${code}` : window.location.pathname)

export default function XayNhaPage() {
  const [site, setSite] = useState<Site | null>(null)
  const [seat, setSeat] = useState<Seat | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [invited, setInvited] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [showPaper, setShowPaper] = useState(false)
  const [phone, setPhone] = useState(true)
  const [here, setHere] = useState('')
  const current = useRef<Site | null>(null)
  useSite(site)
  // A host's phone that falls asleep takes the room with it.
  useWakeLock(!!seat)

  const move = useCallback((next: Site, to: Seat | null) => {
    current.current?.close()
    current.current = next
    setSite(next)
    setSeat(to)
    saveSeat(to)
    setUrl(to?.code ?? null)
  }, [])

  useEffect(() => {
    const known = loadName()
    setName(known)
    setPhone(window.matchMedia('(pointer: coarse)').matches)
    const link = normalizeRoomCode(new URLSearchParams(window.location.search).get('phong') ?? '')
    const before = loadSeat()
    // A reload goes back to the same seat; a link to another room wins over it.
    if (before && known && (!link || link === before.code)) move(enter(before, known, load()), before)
    else {
      const solo = new Site(load())
      current.current = solo
      setSite(solo)
      if (link) {
        setCode(link)
        setInvited(true)
      }
    }
    setHere(window.location.href)
    return () => current.current?.close()
  }, [move])

  const join = (to: string | null) => {
    const me = tidyName(name)
    if (!me) return
    saveName(me)
    setName(me)
    const next = newSeat(to)
    move(enter(next, me, load()), next)
    setInvited(false)
    // The code to pass on is at the top, the button was at the bottom.
    window.scrollTo({ top: 0 })
  }
  const leave = () => {
    move(new Site(load()), null)
    setCode('')
  }
  const decline = () => {
    setInvited(false)
    setCode('')
    setUrl(null)
  }

  const start = async (withHouse: boolean) => {
    // First of all, while still inside the tap: iPhones refuse to ask later. The engine explains what is missing.
    const asked = askMotion()
    loadEngine().catch(() => undefined)
    await asked
    if (withHouse && site) site.edit(difference(site.world, roofless()))
    setPlaying(true)
  }

  const count = site?.world.size ?? 0
  const size: Size = site?.size ?? 0.5
  const guest = !!seat && !seat.host
  const inside = site?.line === 'live' || site?.line === 'lost'
  const typed = normalizeRoomCode(code)
  const together = !seat && (
    <Panel title={invited ? `Bạn được mời vào phòng ${code}` : 'Xây chung với bạn bè'}>
      <div className="space-y-3">
        <p className="text-sm text-fg/80">Tối đa {MAX_PEOPLE} người, mỗi người một điện thoại, cùng quét một tờ giấy rồi xây chung một căn nhà.</p>
        <Field label="Tên của bạn">
          <input className={FIELD} value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Tí" autoComplete="nickname" enterKeyHint="done" />
        </Field>
        {!invited && <button type="button" disabled={!tidyName(name)} onClick={() => join(null)} className={`${SECONDARY} min-h-[52px] w-full text-base`}>Tạo phòng xây chung</button>}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed) join(typed) }}>
          <input className={`${FIELD} font-mono text-lg uppercase tracking-widest`} value={code} maxLength={8} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Mã phòng" aria-label="Mã phòng" autoCapitalize="characters" autoComplete="off" />
          <button type="submit" disabled={!typed || !tidyName(name)} className={`${invited ? PRIMARY : SECONDARY} shrink-0`}>Vào phòng</button>
        </form>
        {invited && <button type="button" onClick={decline} className={QUIET}>Không, tôi muốn xây một mình</button>}
        {!tidyName(name) && <p className="text-sm text-fg/70">Nhập tên trước để bạn bè biết ai đang đứng đâu.</p>}
      </div>
    </Panel>
  )

  return (
    <ToolShell name="Xây Nhà Quanh Mình" icon="🏠" description="Xây nhà khối ngay trên sàn phòng bạn, một mình hoặc cùng bạn bè">
      {!site ? (
        <div className="h-60 animate-pulse rounded-2xl border border-border bg-surface" />
      ) : (
        <div className="space-y-4">
          {!phone && (
            <Panel title="Mở trên điện thoại để chơi">
              <div className="flex items-center gap-4">
                <div className="h-28 w-28 shrink-0 rounded-xl bg-white p-2">{here && <QRCodeSVG value={here} className="h-full w-full" bgColor="#FFFFFF" fgColor="#08080E" />}</div>
                <p className="text-sm text-fg/80">Game cần camera sau và cảm biến chuyển động. Quét mã bằng iPhone (Safari) hoặc Android (Chrome). Ở máy này bạn in tờ giấy được.</p>
              </div>
            </Panel>
          )}

          {invited && together}
          {seat && (
            <Panel title="Phòng xây chung" aside={<button type="button" onClick={leave} className={QUIET}>{site.line === 'over' || site.line === 'full' ? 'Quay lại' : seat.host ? 'Đóng phòng' : 'Rời phòng'}</button>}>
              {site.line === 'over' || site.line === 'full' ? (
                <p className="text-sm text-fg" role="alert">{site.line === 'over' ? 'Chủ phòng đã đóng phòng. Nhà chung nằm trên máy chủ phòng.' : `Phòng ${seat.code} đã đủ ${MAX_PEOPLE} người.`}</p>
              ) : !inside ? (
                <p className="text-sm text-fg" role="status">
                  {site.silent ? <>Chưa thấy phòng <span className="font-mono">{seat.code}</span>. Kiểm tra lại mã, và nhớ là máy chủ phòng phải đang mở game. Vẫn đang thử tiếp…</> : <>Đang vào phòng <span className="font-mono">{seat.code}</span>…</>}
                </p>
              ) : (
                <>
                  <Invite code={seat.code} />
                  {site.line === 'lost' && <p className="mt-3 text-sm text-fg" role="status">Mất kết nối với phòng, đang nối lại…</p>}
                  <ul className="mt-4 border-t border-border pt-2" aria-label="Người trong phòng">
                    {site.people.map((p) => <PersonRow key={p.id} person={p} me={p.id === seat.id} />)}
                  </ul>
                  {seat.host && <p className="mt-2 text-sm text-fg/70">Giữ máy này mở trong lúc chơi: căn nhà nằm trên máy của bạn.</p>}
                </>
              )}
            </Panel>
          )}

          <Panel title="1. Tờ giấy định vị">
            <div className="flex items-start gap-4">
              <Paper className="w-24 shrink-0 rounded-md border border-border" />
              <div className="min-w-0 flex-1 space-y-3">
                <p className="text-sm text-fg/80">{seat ? 'Cả phòng dùng chung một tờ đang nằm trên sàn. Chưa có thì một người in khổ A4, tỉ lệ 100%.' : 'In khổ A4, tỉ lệ 100%, đặt giữa sàn. Chỉ cần nhìn kỹ một lần lúc đầu.'}</p>
                <button type="button" onClick={() => void savePaper()} className={SECONDARY}>Tải PDF để in</button>
                <button type="button" onClick={() => setShowPaper(true)} className="block min-h-[44px] text-left text-sm text-accent-soft underline underline-offset-4">Không có máy in? Hiện trên máy khác</button>
              </div>
            </div>
          </Panel>

          {!guest && !invited && (
            <Panel title="2. Cỡ khối">
              <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-background p-1" role="group" aria-label="Cạnh một khối">
                {SIZES.map((s) => (
                  <button key={s} type="button" aria-pressed={size === s} onClick={() => site.setSize(s)} className={`min-h-[44px] rounded-lg font-mono text-sm transition-colors ${size === s ? 'bg-accent text-white' : 'text-fg/80 hover:text-fg'}`}>{s === 1 ? '1 m' : `${s * 100} cm`}</button>
                ))}
              </div>
              <p className="mt-2.5 text-sm text-fg/80">{SIZE_HINT[size]}</p>
            </Panel>
          )}

          {!invited && <Panel title={guest ? '2. Xây' : '3. Xây'}>
            <div className="space-y-2.5">
              {guest ? (
                <button type="button" disabled={!inside} onClick={() => void start(false)} className={`${PRIMARY} min-h-[52px] w-full text-base`}>{count ? `Vào xây cùng (${count} khối)` : 'Vào xây cùng'}</button>
              ) : (
                <>
                  {count > 0 && <button type="button" onClick={() => void start(false)} className={`${PRIMARY} min-h-[52px] w-full text-base`}>Xây tiếp ({count} khối)</button>}
                  <button type="button" onClick={() => void start(true)} className={`${count ? SECONDARY : PRIMARY} min-h-[52px] w-full text-base`}>{count ? 'Thay bằng nhà mẫu chưa nóc' : 'Bắt đầu với nhà mẫu chưa nóc'}</button>
                  {!count && <button type="button" onClick={() => void start(false)} className={`${SECONDARY} min-h-[52px] w-full text-base`}>Bắt đầu từ sàn trống</button>}
                </>
              )}
              <p className="text-sm text-fg/80">Dọn chỗ trống và để ý xung quanh khi đi, vì khối ảo che mất đồ vật{seat ? ' và người' : ''} thật trên màn hình.</p>
            </div>
          </Panel>}

          {!invited && together}

          <Panel title="Cách chơi">
            <ol className="list-decimal space-y-2 pl-5 text-sm text-fg/80 marker:font-mono marker:text-fg/60">
              {STEPS.map((s) => <li key={s}>{s}</li>)}
            </ol>
          </Panel>

          <p className="text-xs leading-relaxed text-fg/60">
            Hình camera chỉ xử lý trên máy bạn, không gửi đi đâu. Khi xây chung, các máy chỉ gửi nhau tên, khối và chỗ đứng. Game dùng XR Engine do Niantic Spatial, Inc. phát triển. Copyright © 2026 Niantic Spatial, Inc. All rights reserved. Phần mềm này được dùng theo{' '}
            <a href="/noprecache/xr8/LICENSE" target="_blank" rel="noreferrer" className="underline underline-offset-2">XR Engine License Agreement</a>, cung cấp nguyên trạng, không kèm bảo đảm nào (mục 4 của thoả thuận).
          </p>
        </div>
      )}

      {playing && site && <Stage site={site} me={seat?.id ?? null} onExit={() => setPlaying(false)} />}
      {showPaper && (
        <Portal>
          <div className="fixed inset-0 z-50 flex flex-col items-center bg-white p-3" data-testid="paper">
            <Paper className="min-h-0 w-full flex-1" />
            <div className="flex w-full max-w-md items-center justify-between gap-3 pt-2 text-black">
              <p className="text-sm">Đặt màn hình nằm ngửa trên sàn, chỉnh sáng vừa. Khối sẽ to nhỏ theo cỡ hình này.</p>
              <button type="button" onClick={() => setShowPaper(false)} className={`${PRIMARY} shrink-0`}>Đóng</button>
            </div>
          </div>
        </Portal>
      )}
    </ToolShell>
  )
}
