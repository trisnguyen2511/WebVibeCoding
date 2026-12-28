/** Bấm vào 1 người: bỏ chọn nếu đã chọn, thêm nếu còn chỗ, đủ số lượng rồi thì thay cho người chọn sau cùng. */
export function pickTarget(selected: string[], id: string, count: number): string[] {
  if (count <= 0) return selected
  if (selected.includes(id)) return selected.filter((x) => x !== id)
  return [...selected.slice(0, count - 1), id]
}
