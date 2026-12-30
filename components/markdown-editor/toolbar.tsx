'use client'
import { Bold, Code, Heading1, Heading2, Heading3, Italic, Link, List, ListChecks, ListOrdered, Minus, Quote, SquareCode, Strikethrough, Table, type LucideIcon } from 'lucide-react'
import { FOCUS } from '@/components/tool-ui'

export type ToolbarAction = 'bold' | 'italic' | 'strike' | 'h1' | 'h2' | 'h3' | 'bullet' | 'number' | 'task' | 'quote' | 'code' | 'codeblock' | 'link' | 'table' | 'rule'

/** Buttons in groups; a thin line is drawn between groups. */
const GROUPS: [ToolbarAction, LucideIcon, string, string?][][] = [
  [['bold', Bold, 'Đậm', 'B'], ['italic', Italic, 'Nghiêng', 'I'], ['strike', Strikethrough, 'Gạch ngang']],
  [['h1', Heading1, 'Tiêu đề lớn'], ['h2', Heading2, 'Tiêu đề vừa'], ['h3', Heading3, 'Tiêu đề nhỏ']],
  [['bullet', List, 'Danh sách'], ['number', ListOrdered, 'Danh sách số'], ['task', ListChecks, 'Checklist'], ['quote', Quote, 'Trích dẫn']],
  [['code', Code, 'Code'], ['codeblock', SquareCode, 'Khối code'], ['link', Link, 'Liên kết', 'K'], ['table', Table, 'Bảng'], ['rule', Minus, 'Đường kẻ ngang']],
]

/** Formatting buttons above the editor. One row that scrolls sideways on a phone. */
export function Toolbar({ onAction, mac }: { onAction: (action: ToolbarAction) => void; mac: boolean }) {
  return (
    <div role="toolbar" aria-label="Định dạng" className="-mx-4 flex items-center gap-0.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:rounded-xl sm:border sm:border-border sm:bg-surface sm:px-1.5 sm:py-1 [&::-webkit-scrollbar]:hidden">
      {GROUPS.map((group, g) => (
        <div key={g} className={`flex shrink-0 items-center gap-0.5 ${g > 0 ? 'ml-1 border-l border-border pl-1' : ''}`}>
          {group.map(([id, Icon, label, key]) => {
            const hint = key ? `${label} (${mac ? '⌘' : 'Ctrl+'}${key})` : label
            return (
              <button
                key={id}
                type="button"
                title={hint}
                aria-label={label}
                aria-keyshortcuts={key ? `${mac ? 'Meta' : 'Control'}+${key}` : undefined}
                // Keeps the cursor and the selection in the editor, and the phone keyboard open.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onAction(id)}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg/70 transition-colors hover:bg-overlay/[0.07] hover:text-fg active:bg-accent/20 ${FOCUS}`}
              >
                <Icon size={18} strokeWidth={2} aria-hidden />
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
