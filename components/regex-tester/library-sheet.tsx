'use client'
import { useMemo, useState } from 'react'
import { Chip, FIELD, FOCUS, Sheet } from '@/components/tool-ui'
import { LIBRARY_GROUPS, REGEX_LIBRARY, searchLibrary, type LibraryGroup, type LibraryPattern } from '@/lib/regex-library'

/** Searchable list of ready patterns. Picking one hands it to the page and closes. */
export function LibrarySheet({ onPick, onClose }: { onPick: (p: LibraryPattern) => void; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<LibraryGroup | null>(null)
  const found = useMemo(() => searchLibrary(query, group), [query, group])

  return (
    <Sheet title="Thư viện mẫu" onClose={onClose}>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Tìm trong ${REGEX_LIBRARY.length} mẫu: số điện thoại, email, ngày…`}
        aria-label="Tìm mẫu"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className={FIELD}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Chip on={group === null} onClick={() => setGroup(null)}>Tất cả</Chip>
        {LIBRARY_GROUPS.map(([id, name]) => <Chip key={id} on={group === id} onClick={() => setGroup(group === id ? null : id)}>{name}</Chip>)}
      </div>
      <p className="mt-3 text-xs text-fg/60" role="status">{found.length ? `${found.length} mẫu · chạm để dùng` : 'Không có mẫu nào khớp. Thử từ khác, ví dụ “thuế” hoặc “ip”.'}</p>
      <ul className="mt-2 space-y-2">
        {found.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p)} className={`block w-full rounded-xl border border-border bg-background p-3 text-left transition-colors hover:border-accent/50 ${FOCUS}`}>
              <span className="block text-sm font-medium text-fg">{p.name}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-fg/60">{p.note}</span>
              <span className="mt-1.5 block truncate font-mono text-xs text-accent-soft [font-variant-ligatures:none]">/{p.pattern}/{p.flags}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
