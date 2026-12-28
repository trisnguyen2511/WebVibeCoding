// Re-indents JSON by working on its tokens instead of JSON.parse → stringify.
// Going through JS values silently damages data: 19-digit IDs lose their last
// digits, 1.0 becomes 1 and duplicate keys disappear.

const TOKEN = /"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}[\],:]/g

/** Throws the browser's own SyntaxError when `source` isn't valid JSON. indent 0 = minified. */
export function formatJson(source: string, indent = 2): string {
  JSON.parse(source)
  const tokens = source.match(TOKEN) ?? []
  if (indent === 0) return tokens.join('')
  const nl = (depth: number) => '\n' + ' '.repeat(indent * depth)
  const out: string[] = []
  let depth = 0
  tokens.forEach((t, i) => {
    const prev = tokens[i - 1]
    if (t === '}' || t === ']') {
      depth--
      out.push(prev === '{' || prev === '[' ? t : nl(depth) + t)
      return
    }
    if (prev === '{' || prev === '[') out.push(nl(depth))
    if (t === '{' || t === '[') depth++
    out.push(t === ',' ? ',' + nl(depth) : t === ':' ? ': ' : t)
  })
  return out.join('')
}
