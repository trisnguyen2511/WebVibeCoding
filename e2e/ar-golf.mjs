// Plays AR Gôn Quanh Phòng with the real motion-tracking engine in a pretend room: the first hole alone, then a round
// with the phone going from hand to hand.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-golf
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'
import { fits } from './ar-fits.mjs'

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
const settle = (page) => page.waitForFunction(() => document.querySelector('[data-testid="pull"]') || document.querySelector('[data-testid="card"]'), null, { timeout: 60000 })

/** The pretend room, with this page's own sheet on the floor. */
async function film(page, bare = false) {
  const svg = await page.getByRole('img', { name: 'Tờ giấy định vị' }).evaluate((el) => {
    const copy = el.cloneNode(true)
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    copy.setAttribute('width', '840')
    copy.setAttribute('height', '1188')
    return `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`
  })
  await page.addScriptTag({ type: 'module', content: `import { install } from '/__fake/room.js'; await install(${JSON.stringify(bare ? null : svg)}); window.__ready = true` })
  await page.waitForFunction(() => window.__ready)
}
/** Strokes until the hole is done. */
async function playHole(page, aside = () => 0) {
  for (let i = 0; i < 12 && !(await page.getByTestId('card').count()); i++) {
    await pull(page, aside(i), 52 + (i % 4) * 9)
    await settle(page)
    await page.waitForTimeout(300)
  }
}

async function one() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar`)
  await page.getByRole('link', { name: /Gôn Quanh Phòng/ }).last().click()
  await page.getByRole('button', { name: 'Ra sân, lỗ 1' }).waitFor()
  await noSideScroll(page, 'trang đầu')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang.png`, fullPage: true })
  check(await page.getByRole('button', { name: /^Lỗ 2: / }).isDisabled(), 'lỗ 2 còn khoá')
  await film(page)
  await page.getByRole('button', { name: 'Ra sân, lỗ 1' }).click()
  await scan(page)
  await go(page, [0, 0.5, 0.42], [0, 0, 0.02], 3)
  await page.waitForTimeout(800)
  await shot(page, 'tee')
  await fits(page, 'trong game', check, (n) => shot(page, n), { aims: false })
  check((await strokes(page)) === 0, 'quét xong thì đứng ở điểm phát bóng')
  await pull(page, 40, 90, { cancel: true })
  check((await strokes(page)) === 0, 'kéo về chỗ cũ rồi thả thì không tính gậy')
  await pull(page, 0, 60, { name: 'aim' })
  check((await strokes(page)) === 1, 'kéo rồi thả thì đánh một gậy')
  await settle(page)
  await shot(page, 'rolled')
  await playHole(page)
  check(await page.getByTestId('card').isVisible(), `xong lỗ 1: ${(await page.getByTestId('card').innerText()).split('\n')[0]}`)
  await page.waitForTimeout(500)
  await shot(page, 'done')
  await page.getByRole('button', { name: 'Lỗ tiếp' }).click()
  await page.waitForTimeout(700)
  check(/^Lỗ 2,/.test(await card(page)), 'sang lỗ 2')
  await shot(page, 'hole-2')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await shot(page, 'menu')
  await page.getByRole('button', { name: 'Xem máy đánh mẫu' }).click()
  await page.getByText('Máy đánh mẫu, không tính gậy').waitFor({ timeout: 90000 })
  await page.getByText('Máy đánh mẫu, không tính gậy').waitFor({ state: 'detached', timeout: 120000 })
  await page.waitForTimeout(700)
  await shot(page, 'after-demo')
  check((await strokes(page)) === 0, 'máy đánh mẫu xong thì tới lượt mình, chưa tính gậy')
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  check(!(await page.getByRole('button', { name: /^Lỗ 2: / }).isDisabled()), 'lỗ 2 đã mở')

  // A look at the harder courses, with two players.
  await page.getByRole('button', { name: /Sân Hiểm Trở/ }).click()
  await page.getByRole('button', { name: 'Chuyền máy' }).click()
  await page.getByLabel('Tên người 1').fill('Tí')
  await page.getByLabel('Tên người 2').fill('Sửu')
  await noSideScroll(page, 'chọn nhiều người')
  await go(page, [-0.25, 0.75, 0.55], [0, 0, 0], 1)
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

/** Draws a hole, has the machine try it, plays it, and passes it on. */
async function own() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar/gon`)
  await page.getByRole('button', { name: /Sân tự vẽ/ }).click()
  await page.getByRole('button', { name: 'Vẽ lỗ đầu tiên' }).click()
  const sheet = page.getByRole('dialog', { name: 'Vẽ sân gôn' })
  await sheet.getByLabel('Tên lỗ').fill('Hồ vuông')
  const field = await sheet.getByTestId('field').boundingBox()
  /** The middle of a tile, counted without the wall. */
  const at = (x, z) => [field.x + ((x + 1.5) / 9) * field.width, field.y + ((z + 1.5) / 13) * field.height]
  const stroke = async (...tiles) => {
    await page.mouse.move(...at(...tiles[0]))
    await page.mouse.down()
    for (const t of tiles.slice(1)) await page.mouse.move(...at(...t), { steps: 6 })
    await page.mouse.up()
  }
  const use = (name) => sheet.getByRole('button', { name, exact: true }).click()
  await stroke([0, 5], [6, 5])
  await use('Đánh thử và lưu')
  await sheet.getByText(/vẫn chưa vào lỗ/).waitFor({ timeout: 60000 })
  check(true, 'bịt kín thì máy báo không có đường vào')
  await shot(page, 'draw-shut')
  await use('Cỏ')
  await stroke([0, 5], [1, 5])
  await use('Nước')
  await stroke([3, 7], [5, 7])
  await use('Cát')
  await stroke([0, 3], [2, 3])
  await use('Cối xay')
  await stroke([1, 5])
  await use('Góc')
  await stroke([0, 0])
  await stroke([6, 0])
  await stroke([6, 0])
  await shot(page, 'draw')
  await noSideScroll(page, 'màn vẽ sân')
  await use('Đánh thử và lưu')
  await sheet.waitFor({ state: 'detached', timeout: 60000 })
  check(await page.getByText(/Lỗ 1: Hồ vuông/).isVisible(), 'máy đánh được thì lưu lại')
  await noSideScroll(page, 'sân tự vẽ')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tu-ve.png`, fullPage: true })
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: (d) => { window.__shared = d.url; return Promise.resolve() } }) })
  await page.getByRole('button', { name: 'Gửi bạn bè' }).click()
  const url = await page.evaluate(() => window.__shared)
  check(/\?san=/.test(url), 'gửi được link')
  await film(page)
  await page.getByRole('button', { name: 'Ra sân, lỗ 1' }).click()
  await scan(page)
  await go(page, [0, 0.5, 0.42], [0, 0, 0.02], 3)
  await page.waitForTimeout(800)
  await shot(page, 'own-hole')
  await page.evaluate(() => localStorage.clear())
  await page.goto(url)
  await page.getByText('Bạn được thách một lỗ gôn').waitFor()
  await shot(page, 'gift')
  await page.getByRole('button', { name: 'Nhận lỗ này' }).click()
  await page.getByText(/Lỗ 1: Hồ vuông/).waitFor()
  check(!page.url().includes('san='), 'nhận lỗ của bạn bè')
}

/** No sheet anywhere: aim at the floor and say "here". */
async function free() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar/gon`)
  await page.getByRole('button', { name: /^Ra sân, lỗ/ }).waitFor()
  await film(page, true)
  await page.getByRole('button', { name: /^Ra sân, lỗ/ }).click()
  await page.getByRole('button', { name: 'Không có tờ giấy? Chơi luôn' }).click()
  const here = page.getByRole('button', { name: 'Đặt ở đây' })
  await go(page, [0.15, 0.6, 0.5], [0, 0, 0], 2)
  await page.waitForTimeout(2200)
  await go(page, [0, 0.55, 0.42], [0, 0, 0], 2)
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Đặt ở đây' && !b.disabled))
  check(true, 'thấy mặt sàn mà không cần tờ giấy')
  await shot(page, 'free-aim')
  await here.click()
  await page.getByRole('dialog', { name: 'Chỉnh sân cho vừa' }).waitFor()
  await shot(page, 'free-fit')
  await page.getByRole('button', { name: 'To ra' }).click()
  await page.getByRole('button', { name: 'Chơi thôi' }).click()
  // All around it and back: it has to stay where it was put.
  for (const [i, [eye, seconds]] of [[[0.55, 0.5, 0.2], 3], [[0.35, 0.6, -0.5], 3], [[-0.5, 0.45, -0.1], 3], [[0, 0.55, 0.42], 3]].entries()) {
    await go(page, eye, [0, 0, 0], seconds)
    await page.waitForTimeout(600)
    await shot(page, `free-${i}`)
  }
  await pull(page, 0, 60)
  await settle(page)
  check((await strokes(page)) === 1 || (await page.getByTestId('card').count()) === 1, 'không có giấy vẫn đánh được')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('button', { name: 'Chỉnh chỗ đặt' }).click()
  await page.getByRole('button', { name: 'Đặt chỗ khác' }).click()
  await here.waitFor()
  await page.getByRole('button', { name: 'Dùng tờ giấy' }).click()
  await page.getByText('Hướng camera xuống tờ giấy').waitFor()
  check(true, 'đổi lại sang dùng tờ giấy được')
  await page.close()
}

async function day() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar/gon?ngay`)
  await page.getByRole('button', { name: /^📅 Sân hôm nay/ }).or(page.getByRole('button', { name: /Sân hôm nay/, pressed: true })).first().waitFor()
  check(await page.getByText('Ba lỗ mới mỗi ngày').isVisible(), 'link ?ngay mở sẵn sân hôm nay')
  check(await page.getByRole('button', { name: /^Lỗ 3: .*0 trên 3 sao/ }).isEnabled(), 'cả ba lỗ hôm nay mở sẵn')
  await noSideScroll(page, 'sân hôm nay')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/hom-nay.png`, fullPage: true })
  await film(page)
  await page.getByRole('button', { name: 'Ra sân, lỗ 1' }).click()
  await scan(page, 1)
  await go(page, [0, 0.5, 0.42], [0, 0, 0.02], 2)
  await page.waitForTimeout(600)
  await shot(page, 'day-tee')
  check(/Lỗ\s*1\/3/.test((await page.locator('body').innerText()).replace(/\n/g, ' ')), 'sân hôm nay có 3 lỗ')
  // The hole is another one every day: a few goes to get it in, a little to one side and then to the other.
  const inCup = async () => !(await page.getByLabel('0 trên 3 sao').count())
  await playHole(page)
  for (let n = 0; n < 2 && !(await inCup()); n++) {
    await page.getByRole('button', { name: 'Đánh lại' }).click()
    await settle(page)
    await playHole(page, (i) => ((i % 5) - 2) * (n ? -14 : 14))
  }
  const made = await inCup()
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  const kept = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('wv-ar-gon-gay') ?? '{}')).find((k) => /^ngay-.*-1$/.test(k)))
  check(!!kept === made, made ? 'nhớ số gậy của hôm nay' : 'không vào lỗ thì không ghi số gậy')
  const day = new Date().toLocaleDateString('sv')
  await page.evaluate((k) => { const b = JSON.parse(localStorage.getItem('wv-ar-gon-gay') ?? '{}'); b[`${k}1`] ??= 5; localStorage.setItem('wv-ar-gon-gay', JSON.stringify({ ...b, [`${k}2`]: 3, [`${k}3`]: 4 })) }, `ngay-${day}-`)
  await page.reload()
  check(await page.getByRole('button', { name: 'Khoe kết quả hôm nay' }).isVisible(), 'đủ ba lỗ thì khoe được')
  await page.close()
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
  check(/^Lỗ 2,/.test(await card(host)) && /^Lỗ 2,/.test(await card(guest)), 'hai máy cùng sang lỗ 2')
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

// WHO=one, own, free, day or two plays only that part.
const WHO = process.env.WHO ?? 'all'
try {
  if (WHO === 'one' || WHO === 'all') await one()
  if (WHO === 'own' || WHO === 'all') await own()
  if (WHO === 'free' || WHO === 'all') await free()
  if (WHO === 'day' || WHO === 'all') await day()
  if (WHO === 'two' || WHO === 'all') await two()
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
