'use client'
import { useRef, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { formatMoney, type Member, type Transfer } from '@/lib/split-bill'
import { BANKS, bankName, isValidAccount, transferMessage, vietQrPayload } from '@/lib/vietqr'
import { FIELD, PRIMARY, SECONDARY, Sheet } from '@/components/tool-ui'

/** Bank + account of one member. `onSave(undefined)` clears it. */
export function AccountForm({ member, onSave }: { member: Member; onSave: (acc: { bin: string; account: string } | undefined) => void }) {
  const [bin, setBin] = useState(member.bin ?? '')
  const [account, setAccount] = useState(member.account ?? '')
  const clean = account.replace(/[\s.-]/g, '')
  const valid = bin !== '' && isValidAccount(clean)

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (valid) onSave({ bin, account: clean }) }} className="space-y-3">
      <label className="block">
        <span className="mb-1.5 block text-xs text-fg/70">Ngân hàng</span>
        <select value={bin} onChange={(e) => setBin(e.target.value)} className={FIELD}>
          <option value="">Chọn ngân hàng</option>
          {BANKS.map((b) => <option key={b.bin} value={b.bin}>{b.name}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-xs text-fg/70">Số tài khoản</span>
        <input value={account} onChange={(e) => setAccount(e.target.value)} autoComplete="off" autoCapitalize="characters" placeholder="VD: 0123456789" className={`font-mono ${FIELD}`} />
        {account.trim() !== '' && !isValidAccount(clean) && <span className="mt-1.5 block text-xs text-red-500">Số tài khoản gồm 4–19 chữ hoặc số</span>}
      </label>
      <div className="flex gap-2 pt-1">
        {member.account && <button type="button" onClick={() => onSave(undefined)} className={SECONDARY}>Xoá tài khoản</button>}
        <button type="submit" disabled={!valid} className={`flex-1 ${PRIMARY}`}>Lưu tài khoản</button>
      </div>
    </form>
  )
}

function CopyLine({ label, value, copyText }: { label: string; value: string; copyText?: string }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <div className="flex items-center gap-3 py-1">
      <dt className="w-24 shrink-0 text-xs text-fg/60">{label}</dt>
      <dd className="min-w-0 flex-1 break-words font-mono text-sm text-fg">{value}</dd>
      {copyText && (
        <button type="button" onClick={() => copy(copyText)} aria-label={`Copy ${label.toLowerCase()}`} className="min-h-[40px] w-14 shrink-0 text-xs text-fg/70 hover:text-accent-soft">
          {copied ? '✓' : 'Copy'}
        </button>
      )}
    </div>
  )
}

/** One transfer: its VietQR code, or a form to add the receiver's account first. */
export function TransferSheet({ transfer, from, to, title, readOnly, onAccount, onPaid, onClose }: {
  transfer: Transfer
  from: Member
  to: Member
  title: string
  readOnly: boolean
  onAccount: (acc: { bin: string; account: string } | undefined) => void
  onPaid: () => void
  onClose: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const message = transferMessage(`${from.name} tra ${title}`)
  const payload = to.bin && to.account
    ? vietQrPayload({ bin: to.bin, account: to.account, amount: transfer.amount, message })
    : null

  // Paying from the same phone: banking apps can read the QR from a saved image.
  const saveImage = () => {
    if (!canvas.current) return
    const a = document.createElement('a')
    a.href = canvas.current.toDataURL('image/png')
    a.download = `vietqr-${transferMessage(to.name).replace(/ /g, '-').toLowerCase() || 'chuyen-khoan'}-${transfer.amount}.png`
    a.click()
  }

  return (
    <Sheet title={`${from.name} trả ${to.name}`} onClose={onClose}>
      <p className="-mt-2 mb-4 font-mono text-2xl font-bold tabular-nums text-accent-soft">{formatMoney(transfer.amount)}</p>
      {payload && to.bin && to.account ? (
        <>
          <div className="mx-auto w-fit rounded-2xl bg-white p-1">
            <QRCodeCanvas ref={canvas} value={payload} size={720} marginSize={3} level="M" bgColor="#FFFFFF" fgColor="#08080E" style={{ width: 232, height: 232 }} role="img" aria-label={`Mã VietQR chuyển ${formatMoney(transfer.amount)} cho ${to.name}`} />
          </div>
          <p className="mt-3 text-center text-xs text-fg/70">Quét bằng app ngân hàng. Kiểm tra tên người nhận trước khi chuyển.</p>
          <dl className="mt-3 divide-y divide-border border-y border-border">
            <CopyLine label="Ngân hàng" value={bankName(to.bin) ?? ''} />
            <CopyLine label="Số tài khoản" value={to.account} copyText={to.account} />
            <CopyLine label="Nội dung" value={message} copyText={message} />
          </dl>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={saveImage} className={`flex-1 ${SECONDARY}`}>Lưu ảnh QR</button>
            {!readOnly && <button type="button" onClick={onPaid} className={`flex-1 ${PRIMARY}`}>Đã trả</button>}
          </div>
        </>
      ) : readOnly ? (
        <p className="text-sm leading-relaxed text-fg/70">{to.name} chưa có số tài khoản trong bản chia sẻ này, nên chưa tạo được mã QR.</p>
      ) : (
        <>
          <p className="mb-4 text-sm leading-relaxed text-fg/70">Thêm tài khoản của {to.name} để tạo mã VietQR điền sẵn số tiền.</p>
          <AccountForm member={to} onSave={onAccount} />
          <button type="button" onClick={onPaid} className={`mt-2 w-full ${SECONDARY}`}>Trả tiền mặt rồi</button>
        </>
      )}
    </Sheet>
  )
}
