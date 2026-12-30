'use client'
import { Check, Copy, FileCode, FileText, Printer, type LucideIcon } from 'lucide-react'
import { FOCUS, Sheet } from '@/components/tool-ui'

function Row({ icon: Icon, title, note, onClick }: { icon: LucideIcon; title: string; note: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5 text-left transition-colors hover:border-accent/50 ${FOCUS}`}>
        <Icon size={20} className="shrink-0 text-accent-soft" aria-hidden />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-fg">{title}</span>
          <span className="block text-xs text-fg/70">{note}</span>
        </span>
      </button>
    </li>
  )
}

/** The ways a note leaves the editor: two files, the clipboard, paper. */
export function ExportSheet({ fileName, copied, onMarkdown, onHtml, onCopy, onPrint, onClose }: {
  fileName: string
  copied: boolean
  onMarkdown: () => void
  onHtml: () => void
  onCopy: () => void
  onPrint: () => void
  onClose: () => void
}) {
  return (
    <Sheet title="Xuất ghi chú" onClose={onClose}>
      <p className="mb-3 truncate font-mono text-xs text-fg/70">{fileName}</p>
      <ul className="space-y-2">
        <Row icon={FileText} title="Tải file .md" note="Bản Markdown gốc, mở lại được ở đây hay bất kỳ đâu." onClick={onMarkdown} />
        <Row icon={FileCode} title="Tải file .html" note="Một trang web gọn trong một file, gửi cho ai cũng mở được." onClick={onHtml} />
        <Row icon={copied ? Check : Copy} title={copied ? 'Đã copy' : 'Copy dạng HTML'} note="Dán vào email, Google Docs hay Word vẫn giữ định dạng." onClick={onCopy} />
        <Row icon={Printer} title="In / lưu PDF" note="Chỉ in nội dung ghi chú. Chọn “Lưu dưới dạng PDF” trong hộp thoại in." onClick={onPrint} />
      </ul>
    </Sheet>
  )
}
