// Plays AR Gôn Quanh Phòng with the real motion-tracking engine in a pretend room: the first hole alone, then a round
// with the phone going from hand to hand.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-golf
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const SHOTS = process.env.SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', serviceWorkers: 'block' })
const page = await ctx.newPage()
page.setDefaultTimeout(30000)
page.on('pageerror', (e) => problems.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|503|supabase/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 300)}`) })
const file = (path, type) => ({ contentType: type, body: readFileSync(new URL(path, import.meta.url)) })
await page.route('**/__fake/room.js', (r) => r.fulfill(file('./ar-room.js', 'text/javascript')))
await page.route('**/__fake/three.*.js', (r) => r.fulfill(file(`../node_modules/three/build/${r.request().url().split('/').pop()}`, 'text/javascript')))
let n = 0
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }) }
const noSideScroll = async (where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where}: không tràn ngang`)
const go = (eye, at, seconds) => page.evaluate(([e, a, s]) => window.__go(e, a, s), [eye, at, seconds])
async function scan() {
  await page.locator('[data-phase="scan"]').waitFor()
  await page.getByText('Thấy tờ giấy rồi').waitFor()
  for (let i = 0; i < 5 && !(await page.locator('[data-phase="build"]').count()); i++) {
    await go([0.3, 0.8, 0.55], [0, 0, 0], 6)
    await go([-0.3, 0.75, 0.6], [0, 0, 0], 6)
  }
  await page.locator('[data-phase="build"]').waitFor()
}
const card = () => page.getByRole('group', { name: /^Lỗ \d+, chuẩn/ }).getAttribute('aria-label')
const strokes = async () => Number(/đánh (\d+) gậy/.exec(await card())?.[1])
/** Pulls back by this much and lets go; `cancel` goes back to where it began. */
async function pull(dx, dy, { cancel = false, name } = {}) {
  await page.mouse.move(195, 560)
  await page.mouse.down()
  await page.mouse.move(195 + dx, 560 + dy, { steps: 5 })
  await page.waitForTimeout(500)
  if (name) await shot(name)
  if (cancel) await page.mouse.move(195, 562, { steps: 4 })
  await page.mouse.up()
}
/** Until it lies still or the hole is done. */
const settle = () => page.waitForFunction(() => document.querySelector('[data-testid="pull"]') || document.querySelector('[role="alert"]'), null, { timeout: 60000 })

try {
  await page.goto(`${BASE}/tools/games/ar`)
  await page.getByRole('link', { name: /Gôn Quanh Phòng/ }).click()
  await page.getByRole('button', { name: 'Ra sân, lỗ 1' }).waitFor()
  await noSideScroll('trang đầu')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang.png`, fullPage: true })
  check(await page.getByRole('button', { name: /^Lỗ 2/ }).isDisabled(), 'lỗ 2 còn khoá')
  const svg = await page.getByRole('img', { name: 'Tờ giấy định vị' }).evaluate((el) => {
    const copy = el.cloneNode(true)
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    copy.setAttribute('width', '840')
    copy.setAttribute('height', '1188')
    return `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`
  })
  await page.addScriptTag({ type: 'module', content: `import { install } from '/__fake/room.js'; await install(${JSON.stringify(svg)}); window.__ready = true` })
  await page.waitForFunction(() => window.__ready)
  await page.getByRole('button', { name: 'Ra sân, lỗ 1' }).click()
  await scan()
  await go([0, 0.5, 0.42], [0, 0, 0.02], 3)
  await page.waitForTimeout(800)
  await shot('tee')
  check((await strokes()) === 0, 'quét xong thì đứng ở điểm phát bóng')
  await pull(40, 90, { cancel: true })
  check((await strokes()) === 0, 'kéo về chỗ cũ rồi thả thì không tính gậy')
  await pull(0, 60, { name: 'aim' })
  check((await strokes()) === 1, 'kéo rồi thả thì đánh một gậy')
  await settle()
  await shot('rolled')
  for (let i = 0; i < 12 && !(await page.getByRole('alert').count()); i++) {
    await pull(0, 52 + (i % 4) * 9)
    await settle()
    await page.waitForTimeout(300)
  }
  check(await page.getByRole('alert').isVisible(), `xong lỗ 1: ${(await page.getByRole('alert').innerText()).split('\n')[0]}`)
  await page.waitForTimeout(500)
  await shot('done')
  await page.getByRole('button', { name: 'Lỗ tiếp' }).click()
  await page.waitForTimeout(700)
  check(/^Lỗ 2/.test(await card()), 'sang lỗ 2')
  await shot('hole-2')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await shot('menu')
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  check(!(await page.getByRole('button', { name: /^Lỗ 2/ }).isDisabled()), 'lỗ 2 đã mở')

  // A look at the harder courses, with two players.
  await page.getByRole('button', { name: /Sân Hiểm Trở/ }).click()
  await page.getByRole('button', { name: 'Chuyền máy' }).click()
  await page.getByLabel('Tên người 1').fill('Tí')
  await page.getByLabel('Tên người 2').fill('Sửu')
  await noSideScroll('chọn nhiều người')
  await page.getByRole('button', { name: 'Ra sân, 2 người' }).click()
  await scan()
  check(await page.getByText('Tới lượt Tí').isVisible(), 'nhiều người thì báo tới lượt ai')
  await shot('pass')
  await page.getByRole('button', { name: 'Tôi cầm máy rồi' }).click()
  await go([0, 0.5, 0.42], [0, 0, 0.02], 3)
  await pull(-70, 20, { name: 'hill' })
  await settle()
  check((await strokes()) >= 1, 'người thứ nhất đánh được')
  await shot('hill-after')
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  await page.getByRole('button', { name: 'Ra sân, 2 người' }).waitFor()
  check(true, 'thoát về trang đầu')
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.split('\n').slice(0, 3).join(' ')}`)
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
