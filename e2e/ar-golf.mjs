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
const file = (path, type) => ({ contentType: type, body: readFileSync(new URL(path, import.meta.url)) })
const phones = []
async function phone() {
  const page = await ctx.newPage()
  phones.push(page)
  page.setDefaultTimeout(30000)
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|503|supabase/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 300)}`) })
  await page.route('**/__fake/room.js', (r) => r.fulfill(file('./ar-room.js', 'text/javascript')))
  await page.route('**/__fake/three.*.js', (r) => r.fulfill(file(`../node_modules/three/build/${r.request().url().split('/').pop()}`, 'text/javascript')))
  return page
}
let n = 0
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }) }
const noSideScroll = async (page, where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where}: không tràn ngang`)
const go = (page, eye, at, seconds) => page.evaluate(([e, a, s]) => window.__go(e, a, s), [eye, at, seconds])
async function scan(page, side = 1) {
  await page.locator('[data-phase="scan"]').waitFor()
  await page.getByText('Thấy tờ giấy rồi').waitFor()
  for (let i = 0; i < 5 && !(await page.locator('[data-phase="build"]').count()); i++) {
    await go(page, [0.3, 0.8, 0.55 * side], [0, 0, 0], 6)
    await go(page, [-0.3, 0.75, 0.6 * side], [0, 0, 0], 6)
  }
  await page.locator('[data-phase="build"]').waitFor()
}
const card = (page) => page.getByRole('group', { name: /^Lỗ \d+, chuẩn/ }).getAttribute('aria-label')
const strokes = async (page) => Number(/đánh (\d+) gậy/.exec(await card(page))?.[1])
/** Pulls back by this much and lets go; `cancel` goes back to where it began. */
async function pull(page, dx, dy, { cancel = false, name } = {}) {
  await page.mouse.move(195, 560)
  await page.mouse.down()
  await page.mouse.move(195 + dx, 560 + dy, { steps: 5 })
  await page.waitForTimeout(500)
  if (name) await shot(page, name)
  if (cancel) await page.mouse.move(195, 562, { steps: 4 })
  await page.mouse.up()
}
/** Until it lies still or the hole is done. */
const settle = (page) => page.waitForFunction(() => document.querySelector('[data-testid="pull"]') || document.querySelector('[role="alert"]'), null, { timeout: 60000 })

/** The pretend room, with this page's own sheet on the floor. */
async function film(page) {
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
/** Strokes until the hole is done. */
async function playHole(page) {
  for (let i = 0; i < 12 && !(await page.getByRole('alert').count()); i++) {
    await pull(page, 0, 52 + (i % 4) * 9)
    await settle(page)
    await page.waitForTimeout(300)
  }
}

async function one() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar`)
  await page.getByRole('link', { name: /Gôn Quanh Phòng/ }).click()
  await page.getByRole('button', { name: 'Ra sân, lỗ 1' }).waitFor()
  await noSideScroll(page, 'trang đầu')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang.png`, fullPage: true })
  check(await page.getByRole('button', { name: /^Lỗ 2/ }).isDisabled(), 'lỗ 2 còn khoá')
  await film(page)
  await page.getByRole('button', { name: 'Ra sân, lỗ 1' }).click()
  await scan(page)
  await go(page, [0, 0.5, 0.42], [0, 0, 0.02], 3)
  await page.waitForTimeout(800)
  await shot(page, 'tee')
  check((await strokes(page)) === 0, 'quét xong thì đứng ở điểm phát bóng')
  await pull(page, 40, 90, { cancel: true })
  check((await strokes(page)) === 0, 'kéo về chỗ cũ rồi thả thì không tính gậy')
  await pull(page, 0, 60, { name: 'aim' })
  check((await strokes(page)) === 1, 'kéo rồi thả thì đánh một gậy')
  await settle(page)
  await shot(page, 'rolled')
  await playHole(page)
  check(await page.getByRole('alert').isVisible(), `xong lỗ 1: ${(await page.getByRole('alert').innerText()).split('\n')[0]}`)
  await page.waitForTimeout(500)
  await shot(page, 'done')
  await page.getByRole('button', { name: 'Lỗ tiếp' }).click()
  await page.waitForTimeout(700)
  check(/^Lỗ 2/.test(await card(page)), 'sang lỗ 2')
  await shot(page, 'hole-2')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await shot(page, 'menu')
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  check(!(await page.getByRole('button', { name: /^Lỗ 2/ }).isDisabled()), 'lỗ 2 đã mở')

  // A look at the harder courses, with two players.
  await page.getByRole('button', { name: /Sân Hiểm Trở/ }).click()
  await page.getByRole('button', { name: 'Chuyền máy' }).click()
  await page.getByLabel('Tên người 1').fill('Tí')
  await page.getByLabel('Tên người 2').fill('Sửu')
  await noSideScroll(page, 'chọn nhiều người')
  await page.getByRole('button', { name: 'Ra sân, 2 người' }).click()
  await scan(page)
  check(await page.getByText('Tới lượt Tí').isVisible(), 'nhiều người thì báo tới lượt ai')
  await shot(page, 'pass')
  await page.getByRole('button', { name: 'Tôi cầm máy rồi' }).click()
  await go(page, [0, 0.5, 0.42], [0, 0, 0.02], 3)
  await pull(page, -70, 20, { name: 'hill' })
  await settle(page)
  check((await strokes(page)) >= 1, 'người thứ nhất đánh được')
  await shot(page, 'hill-after')
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  await page.getByRole('button', { name: 'Ra sân, 2 người' }).waitFor()
  check(true, 'thoát về trang đầu')
}

async function two() {
  const host = await phone()
  await host.goto(`${BASE}/tools/games/ar/gon`)
  await host.getByLabel('Tên của bạn').fill('Tí')
  await host.getByRole('button', { name: 'Tạo phòng gôn' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  const guest = await phone()
  await guest.goto(`${BASE}/tools/games/ar/gon?phong=${code}`)
  await guest.getByLabel('Tên của bạn').fill('Sửu')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  await host.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  await noSideScroll(guest, 'phòng gôn')
  if (SHOTS) await guest.screenshot({ path: `${SHOTS}/phong.png`, fullPage: true })
  for (const [p, side] of [[host, 1], [guest, 1]]) {
    await film(p)
    await p.bringToFront()
    await p.getByRole('button', { name: 'Ra sân', exact: true }).click()
    await scan(p, side)
    await go(p, [0, 0.5, 0.42], [0, 0, 0.02], 3)
    await p.waitForTimeout(600)
  }
  await playHole(guest)
  check(await guest.getByText('Đang chờ Tí đánh xong').isVisible(), 'xong trước thì được báo đang chờ ai')
  check(await guest.getByRole('button', { name: 'Lỗ tiếp' }).isDisabled(), 'chưa xong hết thì chưa sang lỗ')
  await shot(guest, 'waiting')
  await host.bringToFront()
  await host.waitForTimeout(500)
  await pull(host, 8, 40)
  await settle(host)
  await shot(host, 'friend')
  await playHole(host)
  await host.getByRole('button', { name: 'Lỗ tiếp' }).click()
  await host.waitForTimeout(1200)
  check(/^Lỗ 2/.test(await card(host)) && /^Lỗ 2/.test(await card(guest)), 'hai máy cùng sang lỗ 2')
  await pull(host, 30, 70)
  await settle(host)
  await host.waitForTimeout(600)
  await guest.bringToFront()
  await guest.waitForTimeout(800)
  await shot(guest, 'two-balls')
  await host.getByRole('button', { name: 'Thoát' }).first().click()
  await host.getByRole('button', { name: 'Đóng phòng' }).click()
  await guest.getByText('Chủ phòng đã đóng phòng').first().waitFor()
  check(true, 'chủ phòng đóng phòng thì khách được báo')
}

// WHO=one or WHO=two plays only that part.
const WHO = process.env.WHO ?? 'both'
try {
  if (WHO !== 'two') await one()
  if (WHO !== 'one') await two()
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.split('\n').slice(0, 3).join(' ')}`)
  for (const p of phones) await shot(p, 'fail')
} finally {
  await browser.close()
}
if (problems.length) {
  console.log(`\n${problems.length} lỗi:`)
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nỔn hết.')
