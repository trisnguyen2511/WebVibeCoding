// "Mới hôm nay" on the AR page: everything of today in one strip, each opening right there, also on a narrow phone and on its side.
//   BASE=http://localhost:3000 [SHOTS=dir] node e2e/ar-today.mjs
import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE ?? 'http://localhost:3000'
const { SHOTS } = process.env
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const problems = []
const check = (ok, what) => { console.log(ok ? '  ok ' : '  FAIL', what); if (!ok) problems.push(what) }
const browser = await chromium.launch()
const WHERE = [
  ['tran', /Trận hôm nay/, 'Vào trận hôm nay'],
  ['dem', /Đêm hôm nay/, /^Vào đêm/],
  ['lo', /Sân hôm nay/, /^Ra sân/],
  ['ban-ve', null, /bản vẽ hôm nay/],
  ['chuong', /Thử thách hôm nay/, 'Vào thử thách hôm nay'],
  ['cau-do', /Câu đố hôm nay/, 'Vào câu đố hôm nay'],
]
try {
  for (const [width, height] of [[390, 844], [360, 640], [844, 390]]) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width, height }, deviceScaleFactor: 1, locale: 'vi-VN', serviceWorkers: 'block' })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => problems.push(`lỗi trang: ${e.message}`))
    await page.goto(`${BASE}/tools/games/ar`)
    const strip = page.getByRole('region', { name: 'Mới hôm nay' }).or(page.locator('section', { hasText: 'Mới hôm nay' })).first()
    await strip.getByText('Chơi ngay').first().waitFor()
    check((await strip.getByRole('link').count()) === 6, `${width}px: sáu thứ mới hôm nay`)
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${width}px: không tràn ngang`)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang-${width}.png` })
    const links = await strip.getByRole('link').evaluateAll((all) => all.map((a) => a.getAttribute('href')))
    for (const [i, [id, chosen, go]] of WHERE.entries()) {
      await page.goto(BASE + links[i])
      if (chosen) await page.getByRole('button', { name: chosen, pressed: true }).waitFor()
      else await page.getByRole('button', { name: go }).waitFor()
      check(await page.getByRole('button', { name: go }).first().isEnabled(), `${width}px, ${id}: mở ra là chọn sẵn`)
      check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${width}px, ${id}: không tràn ngang`)
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${id}-${width}.png`, fullPage: true })
    }
    // Something done: it says so, and can be told.
    await page.evaluate(() => {
      const d = new Date()
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      localStorage.setItem('wv-ar-san-ma-ngay', `dem-${day} 2`)
    })
    await page.goto(`${BASE}/tools/games/ar`)
    await strip.getByText('★★').waitFor()
    check(await strip.getByRole('button', { name: 'Khoe kết quả hôm nay' }).isVisible(), `${width}px: xong một bài thì khoe được`)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/xong-${width}.png` })
    await ctx.close()
  }
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.slice(0, 300)}`)
} finally {
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} lỗi:`)
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nỔn hết.')
