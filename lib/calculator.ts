export function calculate(a: number, b: number, op: string): number | null {
  switch (op) {
    case '+': return a + b
    case '-': return a - b
    case '*': return a * b
    case '/': return b === 0 ? null : a / b
    default:  return null
  }
}

/** Number for the display: hides binary float noise (0.1 + 0.2 → 0.3). */
export function formatResult(n: number): string {
  return String(Number(n.toPrecision(12)))
}
