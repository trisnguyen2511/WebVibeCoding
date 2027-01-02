// On a low phone and on its side: no button of a game lies under another one, and none lies over the middle, where one aims.
export async function fits(page, what, check, shot, { aims = true, sizes = [[360, 553], [844, 390], [667, 331]] } = {}) {
  const before = page.viewportSize()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(500)
    const bad = await page.evaluate((aims) => {
      const hit = (x, y) => document.elementFromPoint(x, y)
      const under = Array.from(document.querySelectorAll('[data-phase] button')).filter((b) => {
        const r = b.getBoundingClientRect()
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
        // Those further along in a row that is pushed sideways are not meant, nor those that let a finger through.
        for (let p = b.parentElement; p; p = p.parentElement) {
          const row = p.getBoundingClientRect()
          if (/auto|scroll/.test(getComputedStyle(p).overflowX + getComputedStyle(p).overflowY) && (x < row.left || x > row.right || y < row.top || y > row.bottom)) return false
        }
        return r.width && x > 0 && x < innerWidth && y > 0 && y < innerHeight && getComputedStyle(b).pointerEvents !== 'none' && !b.contains(hit(x, y)) && !hit(x, y)?.contains(b)
      }).map((b) => `"${b.getAttribute('aria-label') ?? b.textContent}"`)
      const out = Array.from(document.querySelectorAll('[data-phase] button')).filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.top < -1 || r.bottom > innerHeight + 1) }).map((b) => `"${b.getAttribute('aria-label') ?? b.textContent}" ra ngoài`)
      return [...under, ...out, ...(aims && hit(innerWidth / 2, innerHeight / 2)?.closest('button, [role="progressbar"]') ? ['tâm ngắm'] : [])]
    }, aims)
    check(!bad.length, `${what}, ${width}×${height}: không nút nào bị che${bad.length ? `: ${bad.join(', ')}` : ''}`)
    await shot(`vua-${width}-${what.replace(/\s/g, '-')}`)
  }
  await page.setViewportSize(before)
  await page.waitForTimeout(400)
}
