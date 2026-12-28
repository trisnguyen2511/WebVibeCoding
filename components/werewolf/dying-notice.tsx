/** Phù thủy phải được biết ai sắp chết trước khi quyết định dùng thuốc giải. */
export function DyingNotice({ name }: { name: string | undefined }) {
  return (
    <div className={`rounded-xl border px-4 py-3 text-center ${name ? 'border-red-500/40 bg-red-500/10' : 'border-border bg-surface'}`}>
      <p className="text-xs text-fg/70">{name ? 'Đang sắp chết đêm nay, chỉ cho Phù thủy biết' : 'Đêm nay chưa ai sắp chết, thuốc giải được giữ lại'}</p>
      {name && <p className="mt-1 font-display text-lg font-semibold text-fg">{name}</p>}
    </div>
  )
}
