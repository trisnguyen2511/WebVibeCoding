// Integration fixes for the PlayCanvas renderer (QA pass): pure helpers and the card-label DOM helpers.
import { LABEL_GAP, labelBand, labelBottom, labelCentreX } from '@/lib/games/doodle-duel/tablet-layout'
import { clearTabletLabels, placeTabletLabels } from '@/components/games/doodle-duel/tablet-labels'
import { cachedBlob, clearBlobCache } from '@/components/games/doodle-duel/pc/blob-cache'

describe('doodle-duel tablet name labels stay in the card strip', () => {
  // Measured on a 390×844 portrait battle: card strip 653–814, hint line from 818, your HP bar ends at 645.
  const band = labelBand(653, 161, 844)

  it('never runs into the hint line under the strip (outer slabs stand lower on screen)', () => {
    // Outer slab foot at 805: the old rule put the label's bottom at 827, over the hint (818–834).
    expect(labelBottom(805, 20, band)).toBe(814)
    expect(labelBottom(805, 20, band)).toBeLessThan(818)
  })

  it('hangs right under a slab whose foot is inside the strip', () => {
    expect(labelBottom(780, 20, band)).toBe(780 + LABEL_GAP + 20)
  })

  it('never climbs above the strip onto your HP bar, even when a slab is lifted out of view', () => {
    const b = labelBottom(300, 20, band)
    expect(b - 20).toBeGreaterThanOrEqual(653)
    expect(b - 20).toBeGreaterThan(645)
  })

  it('never goes into the upper half of a short landscape view or off its bottom edge', () => {
    // 667×375 landscape: strip 277–365.
    const l = labelBand(277, 88, 375)
    expect(l.top).toBeGreaterThanOrEqual(375 * 0.55)
    expect(labelBottom(500, 20, l)).toBeLessThanOrEqual(373)
    expect(labelBottom(-50, 20, l) - 20).toBeGreaterThanOrEqual(l.top)
  })

  it('a slab half off the edge keeps its label fully on screen', () => {
    // Party: your set glides round while you turn; the first slab's centre is at x = 20.
    expect(labelCentreX(20, 80, 390)).toBe(44)
    expect(labelCentreX(380, 80, 390)).toBe(346)
    expect(labelCentreX(200, 80, 390)).toBe(200)
    expect(labelCentreX(10, 500, 390)).toBe(195)
  })

  it('a strip too short for a label pins it to the strip bottom', () => {
    const tiny = labelBand(700, 10, 844)
    expect(labelBottom(600, 20, tiny)).toBe(710)
  })
})

describe('doodle-duel card labels when the renderer changes', () => {
  const strip = () => {
    const root = document.createElement('div')
    const row = document.createElement('div')
    root.appendChild(row)
    for (let i = 0; i < 4; i++) {
      const li = document.createElement('div')
      li.setAttribute('role', 'listitem')
      li.appendChild(document.createElement('span'))
      row.appendChild(li)
    }
    // The cooldown overlay is not a card.
    row.appendChild(document.createElement('div'))
    document.body.appendChild(root)
    const cards = () => Array.from(row.children).slice(0, 4) as HTMLElement[]
    return { root, row, cards }
  }

  it('hides every card until the scene has placed its slabs', () => {
    const { root, row, cards } = strip()
    placeTabletLabels(row, root, undefined)
    expect(cards().every((c) => c.style.opacity === '0')).toBe(true)
    expect((row.lastElementChild as HTMLElement).style.opacity).toBe('')
  })

  it('a slab outside the view hides its own card only', () => {
    const { root, row, cards } = strip()
    jest.spyOn(root, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844, x: 0, y: 0, toJSON: () => ({}) })
    placeTabletLabels(row, root, [{ x: -200, y: 700, w: 60, h: 90 }, { x: 110, y: 700, w: 60, h: 90 }, null, { x: 300, y: 700, w: 60, h: 90 }])
    expect(cards().map((c) => c.style.opacity)).toEqual(['0', '', '0', ''])
    expect(cards()[1].style.transform).toMatch(/^translate\(/)
  })

  it('switching to the old renderer (or falling back to it) shows the cards again, back in the strip', () => {
    // Regression: the fallback after a failed start kept every card at opacity 0, and the
    // mid-match toggle left the cards shifted by the follow offsets.
    const { root, row, cards } = strip()
    placeTabletLabels(row, root, undefined)
    cards()[1].style.transform = 'translate(3px, -8px)'
    clearTabletLabels(row)
    expect(cards().map((c) => [c.style.opacity, c.style.transform])).toEqual([
      ['', ''],
      ['', ''],
      ['', ''],
      ['', ''],
    ])
    expect(() => clearTabletLabels(null)).not.toThrow()
  })
})

describe('doodle-duel asset files are downloaded once per tab', () => {
  const realFetch = global.fetch
  let calls: string[] = []
  let fail = false
  beforeEach(() => {
    clearBlobCache()
    calls = []
    fail = false
    global.fetch = ((url: string) => {
      calls.push(url)
      const ok = !fail
      return Promise.resolve({ ok, status: ok ? 200 : 503, blob: () => Promise.resolve(new Blob(['x'])) })
    }) as unknown as typeof fetch
  })
  afterAll(() => {
    global.fetch = realFetch
  })

  it('a second match reuses the file instead of asking the server again', async () => {
    await cachedBlob('/a.webp', new AbortController().signal)
    await Promise.all([cachedBlob('/a.webp'), cachedBlob('/a.webp')])
    expect(calls).toEqual(['/a.webp'])
  })

  it('a failed download is retried next time', async () => {
    fail = true
    await expect(cachedBlob('/b.webp')).rejects.toThrow('503')
    fail = false
    await expect(cachedBlob('/b.webp')).resolves.toBeInstanceOf(Blob)
    expect(calls).toEqual(['/b.webp', '/b.webp'])
  })

  it('leaving a match while it loads stops waiting, and the next match still gets the file', async () => {
    const ac = new AbortController()
    const p = cachedBlob('/c.webp', ac.signal)
    ac.abort()
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    await expect(cachedBlob('/c.webp')).resolves.toBeInstanceOf(Blob)
    expect(calls).toEqual(['/c.webp'])
    await expect(cachedBlob('/c.webp', ac.signal)).rejects.toMatchObject({ name: 'AbortError' })
  })
})
