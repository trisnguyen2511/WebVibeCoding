import { render } from '@testing-library/react'
import { GlyphPreview } from '@/components/games/doodle-duel/glyph-preview'
import { GhostGlyph } from '@/components/games/doodle-duel/ghost-glyph'
import { GLYPHS, GlyphId } from '@/lib/games/doodle-duel/glyphs'

// iPhone Safari hides an element whose filter="url(#…)" it can't resolve. Cards
// re-dealt in place used to change their filter id and showed no shape on iPhone,
// so the glyph art must not depend on SVG filters at all.
describe('doodle-duel glyph art — shows on iPhone (no SVG filter references)', () => {
  const ids = Object.keys(GLYPHS) as GlyphId[]

  it.each(ids)('card glyph "%s" draws its line, glow and start dot without any SVG filter', (id) => {
    const html = render(<GlyphPreview glyph={id} />).container.innerHTML
    expect(html).not.toMatch(/<filter|filter="url\(/)
    expect(html).toContain('data-glow')
    expect((html.match(/<path/g) ?? []).length).toBeGreaterThanOrEqual(3)
    expect(html).toContain('<circle')
  })

  it('the "how to draw" ghost uses no SVG filter either', () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
    const html = render(<GhostGlyph shape="star" label="Ngôi sao" />).container.innerHTML
    expect(html).not.toMatch(/<filter|filter="url\(/)
  })

  it('a card slot re-dealt a new glyph in place shows the new shape', () => {
    const { container, rerender } = render(<GlyphPreview glyph={ids[0]} />)
    const before = container.querySelector('path')?.getAttribute('d')
    rerender(<GlyphPreview glyph={ids[1]} />)
    const after = container.querySelector('path')?.getAttribute('d')
    expect(after).toBeTruthy()
    expect(after).not.toBe(before)
    expect(container.innerHTML).not.toMatch(/filter="url\(/)
  })
})
