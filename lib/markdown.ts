import { Marked } from 'marked'

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** http(s), mail, phone, relative and #anchor links; images may also be inline data. */
const SAFE_LINK = /^(https?:|mailto:|tel:|[/#.?]|[^:]*$)/i
const SAFE_IMAGE = /^(https?:|data:image\/|[/.]|[^:]*$)/i

// Pasted Markdown can carry scripts (<img onerror>, javascript: links). Raw HTML
// is shown as text and unsafe links lose their target, so previewing is safe.
const md = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens)
      return SAFE_LINK.test(href.trim())
        ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : label
    },
    image: ({ href, text }) => (SAFE_IMAGE.test(href.trim()) ? `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}">` : escapeHtml(text)),
  },
})

export function renderMarkdown(source: string): string {
  return md.parse(source, { async: false })
}
