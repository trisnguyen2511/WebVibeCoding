// AR Xây Nhà, the night watch: a house with a door and two lamps, a fire in it, and what crawls out of the dark.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-night
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'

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

/** Walls with a door to the front, lamps left and right of it. */
const house = () => {
  const key = (x, y, z) => x + 64 + (z + 64) * 128 + y * 128 * 128
  const out = []
  for (let y = 0; y < 2; y++) for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    if ((Math.abs(x) === 3 || Math.abs(z) === 3) && !(z === 3 && x === 0)) out.push(key(x, y, z), 4)
  }
  for (const x of [-4, 4]) out.push(key(x, 0, 5), 11)
  return out
}

try {
  await page.addInitScript((blocks) => { localStorage.setItem('wv-ar-xay-nha', JSON.stringify({ size: 0.25, blocks })); localStorage.setItem('wv-ar-xay-nha-dem', '2') }, house())
  await page.goto(PAGE)
  await page.getByRole('button', { name: 'Tải PDF để in' }).waitFor()
  const film = async () => {
    const svg = await page.getByRole('img', { name: 'Tờ giấy định vị' }).evaluate((el) => {
      const copy = el.cloneNode(true)
      copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      copy.setAttribute('width', '840')
      copy.setAttribute('height', '1188')
      return `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`
    })
    await page.addScriptTag({ type: 'module', content: `import { install } from '/__fake/room.js'; await install(${JSON.stringify(svg)}); window.__ready = true` })
    await page.waitForFunction(() => window.__ready)
  }
  await film()
  await page.getByRole('button', { name: /Xây tiếp/ }).click()
  await page.getByText('Thấy tờ giấy rồi').waitFor()
  for (let i = 0; i < 4 && !(await page.locator('[data-phase="build"]').count()); i++) {
    await go([0.3, 0.8, 0.55], [0, 0, 0], 3.5)
    await go([-0.3, 0.75, 0.6], [0, 0, 0], 3.5)
  }
  await page.locator('[data-phase="build"]').waitFor()
  await go([0.4, 2.2, 2.6], [0, 0, 0], 4)
  await shot('day')
  await page.getByRole('button', { name: 'Canh đêm' }).click()
  const foes = async () => Number(/\d+/.exec(await page.getByTestId('foes').innerText())?.[0])
  const all = await foes()
  check(all === 13 && (await page.getByRole('button', { name: 'Đặt khối' }).count()) === 0, `canh đêm: ${all} con sắp tới, nút xây nhường chỗ`)
  await noSideScroll('canh đêm')
  await page.waitForTimeout(9000)
  await shot('dark')
  // At the fire and on the way in from the door, one throw at a time: the hand has to reload in between.
  const ways = [[0.5, 0.5], [0.5, 0.56], [0.5, 0.47], [0.46, 0.5], [0.54, 0.5], [0.5, 0.62], [0.5, 0.53], [0.44, 0.45], [0.56, 0.45]]
  const over = page.getByTestId('night-over')
  const fire = () => page.getByRole('group', { name: /Đêm 3, lửa còn/ }).getAttribute('aria-label')
  const throws = async (n, until) => {
    for (let i = 0; i < n && !(await over.count()) && !(await until()); i++) {
      const [x, y] = ways[i % ways.length]
      await page.mouse.click(390 * x, 844 * y)
      await page.waitForTimeout(330)
    }
  }
  await throws(120, async () => (await foes()) < all)
  await shot('thrown')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  const was = await fire()
  check((await page.getByRole('button', { name: 'Xoá hết' }).count()) === 0, 'đang canh thì không xoá hay đổi nhà được')
  await page.waitForTimeout(5000)
  check((await fire()) === was && !(await over.count()), 'mở bảng tuỳ chọn thì đêm dừng lại')
  await page.getByRole('button', { name: 'Đóng', exact: true }).click()
  await throws(40, async () => false)
  await go([0.3, 1.5, 1.2], [0, 1.1, -1.5], 2)
  await shot('inside')
  await over.waitFor({ timeout: 200000 })
  await shot('over')
  const said = await over.innerText()
  check(/Lửa tắt/.test(said), 'bỏ mặc thì lửa tắt')
  const felled = Number(/xua được (\d+)/.exec(await page.getByText(/^Bạn xua được/).innerText())?.[1])
  check(felled > 0, `ném trúng thì xua được: ${felled} con`)
  await page.getByRole('button', { name: 'Canh lại' }).click()
  check(await page.getByTestId('foes').isVisible() && (await foes()) === 13, 'canh lại thì đủ mười ba con từ đầu')
  await page.getByRole('button', { name: 'Thôi canh' }).click()
  check(await page.getByRole('button', { name: 'Đặt khối' }).isVisible(), 'thôi canh thì xây tiếp được')
  await page.getByRole('button', { name: 'Đèn lồng, chưa mở' }).scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Đèn lồng, chưa mở' }).click()
  check(await page.getByText('Giữ được lửa qua đêm 3 thì mở khối Đèn lồng').isVisible(), 'khối chưa mở thì nói cách mở')
  await shot('locked')
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.split('\n')[0]}`)
  await shot('fail')
  const trouble = page.getByTestId('trouble')
  if (await trouble.count()) problems.push(`màn lỗi: ${await trouble.innerText()}`)
} finally {
  await browser.close()
}

if (problems.length) {
  console.log(`\n${problems.length} lỗi:`)
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nỔn hết.')
