// AR Xây Nhà after a plan: picks the mushroom, fills its ghost layer by layer, leaves halfway and goes on, to the end.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-plan
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'
import { fits } from './ar-fits.mjs'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const SHOTS = process.env.SHOTS
/** Without a GPU the engine gets some 7 pictures a second instead of 30: walking slower makes up for it. */
const SLOW = Number(process.env.SLOW ?? 2)
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const PAGE = `${BASE}/tools/games/ar/xay-nha`

const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', serviceWorkers: 'block' })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
page.on('pageerror', (e) => problems.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|503|supabase/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 300)}`) })
let n = 0
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }) }
const file = (path, type) => ({ contentType: type, body: readFileSync(new URL(path, import.meta.url)) })
await page.route('**/__fake/room.js', (r) => r.fulfill(file('./ar-room.js', 'text/javascript')))
await page.route('**/__fake/three.*.js', (r) => r.fulfill(file(`../node_modules/three/build/${r.request().url().split('/').pop()}`, 'text/javascript')))
const noSideScroll = async (where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where}: không tràn ngang`)
const go = (eye, at, seconds) => page.evaluate(([e, a, s]) => window.__go(e, a, s), [eye, at, seconds * SLOW])

/** Blocks still to go; none once the bar has made way for the cheering. */
const left = () => page.evaluate(() => { const bar = document.querySelector('[role="progressbar"][aria-label="Đã xây"]'); return bar ? Number(bar.getAttribute('aria-valuemax')) - Number(bar.getAttribute('aria-valuenow')) : 0 })
const hold = (down) => page.getByRole('button', { name: 'Xây theo bản vẽ' }).dispatchEvent(down ? 'pointerdown' : 'pointerup', { pointerId: 1 })

try {
  await page.goto(PAGE)
  await page.getByRole('button', { name: 'Tải PDF để in' }).waitFor()
  await page.getByRole('button', { name: '25 cm' }).click()
  let svg = null
  const film = async () => {
    // The sheet is folded away once it has been scanned.
    svg ??= await page.getByRole('img', { name: 'Tờ giấy định vị' }).evaluate((el) => {
      const copy = el.cloneNode(true)
      copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      copy.setAttribute('width', '840')
      copy.setAttribute('height', '1188')
      return `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`
    })
    await page.addScriptTag({ type: 'module', content: `import { install } from '/__fake/room.js'; await install(${JSON.stringify(svg)}); window.__ready = true` })
    await page.waitForFunction(() => window.__ready)
  }
  const enter = async (button) => {
    await film()
    await page.getByRole('button', { name: button }).click()
    await page.getByText('Thấy tờ giấy rồi').waitFor()
    for (let i = 0; i < 4 && !(await page.locator('[data-phase="build"]').count()); i++) {
      await go([0.3, 0.8, 0.55], [0, 0, 0], 3.5)
      await go([-0.3, 0.75, 0.6], [0, 0, 0], 3.5)
    }
    await page.locator('[data-phase="build"]').waitFor()
  }
  await enter('Bắt đầu từ sàn trống')
  await go([0.3, 1.5, 1.7], [0, 0.3, 0], 3)
  await shot('start')
  await fits(page, 'chưa có bản vẽ', check, shot)
  await page.getByRole('button', { name: 'Bản vẽ', exact: true }).click()
  check((await page.getByRole('dialog', { name: 'Chọn bản vẽ' }).getByRole('button', { name: /khối/ }).count()) === 15, 'có 15 bản vẽ để chọn')
  await noSideScroll('chọn bản vẽ')
  await shot('choose')
  await page.getByRole('button', { name: /Cây nấm/ }).click()
  await page.waitForTimeout(800)
  await shot('ghost')
  const all = await left()
  check(all === 32, `bản vẽ hiện ra, còn đủ ${all} khối`)
  check(!(await page.getByRole('button', { name: 'Đặt khối' }).count()), 'đang theo bản vẽ thì các nút chọn khối nhường chỗ')
  await fits(page, 'theo bản vẽ', check, shot)
  /** Sweeps over it with the button held until no more than this is left. */
  const build = async (until) => {
    await hold(true)
    for (const end = Date.now() + 100000; Date.now() < end && (await left()) > until;) for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) {
      const back = (Math.round(x * 4) % 2 ? 1 : -1) * 0.5
      await go([0.3, 1.9, 1.5], [x, 0.55, back], 0.5)
      await go([0.3, 1.9, 1.5], [x, 0.55, -back], 1)
      if ((await left()) <= until) break
    }
    if (await page.getByRole('button', { name: 'Xây theo bản vẽ' }).count()) await hold(false)
  }
  await build(16)
  const half = await left()
  check(half > 0 && half <= 16, `giữ nút và lia máy thì khối tự vào chỗ (còn ${half})`)
  await shot('half')
  await page.getByRole('button', { name: 'Thoát' }).click()
  await page.reload()
  await page.getByRole('button', { name: /Xây tiếp/ }).waitFor()
  await enter(/Xây tiếp/)
  check((await left()) === half, `vào lại thì bản vẽ dở vẫn còn (${await left()})`)
  await build(0)
  await page.getByRole('dialog', { name: 'Xây xong' }).waitFor()
  await page.waitForTimeout(300)
  await shot('done')
  check(await page.getByText(/32 khối · \d+:\d\d · nhanh nhất/).isVisible(), 'xây xong có lời mừng và thời gian')
  await page.getByRole('button', { name: 'Đứng ngắm' }).click()
  await page.waitForTimeout(500)
  await shot('admire')
  check(await page.getByRole('button', { name: 'Đặt khối' }).isVisible(), 'xong thì xây tự do tiếp')
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('wv-ar-xay-nha')).blocks.length / 2) === 32, 'khối nằm trong nhà như khối tự đặt')
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  await page.goto(`${PAGE}?ngay`)
  await enter(/^Xây (mẫu này|lại)$/)
  await page.getByRole('progressbar', { name: 'Đã xây' }).waitFor()
  check((await left()) > 30, 'vào bản vẽ hôm nay là nó hiện ra ngay')
  await shot('today')
  const trouble = page.getByTestId('trouble')
  if (await trouble.count()) problems.push(`màn lỗi: ${await trouble.innerText()}`)
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.slice(0, 300)}`)
  await shot('fail')
} finally {
  await browser.close()
}

if (problems.length) {
  console.log(`\n${problems.length} lỗi:`)
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nỔn hết.')
