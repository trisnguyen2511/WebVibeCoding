// Plays AR Pháo Hoa Quanh Phòng with the real motion-tracking engine in a pretend room: a show sent by a friend, with its
// message in the sky, then rockets by hand, and a film of it.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-fireworks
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
const until = async (fn, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 250))) if (await fn().catch(() => false)) return true
  return false
}
const noSideScroll = async (page, where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where}: không tràn ngang`)
const go = (page, eye, at, seconds) => page.evaluate(([e, a, s]) => window.__go(e, a, s), [eye, at, seconds])
async function scan(page) {
  await page.locator('[data-phase="scan"]').waitFor()
  await page.getByText('Thấy tờ giấy rồi').waitFor()
  for (let i = 0; i < 5 && !(await page.locator('[data-phase="build"]').count()); i++) {
    await go(page, [0.3, 0.8, 0.55], [0, 0, 0], 6)
    await go(page, [-0.3, 0.75, 0.6], [0, 0, 0], 6)
  }
  await page.locator('[data-phase="build"]').waitFor()
}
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


/** How much light there is in the picture of the game alone, and whether it is spread from left to right as a word is. */
const light = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
  const all = document.querySelectorAll('[data-phase] > canvas')
  const c = document.createElement('canvas')
  Object.assign(c, { width: 78, height: 168 })
  const g = c.getContext('2d')
  g.drawImage(all[all.length - 1], 0, 0, 78, 168)
  const d = g.getImageData(0, 0, 78, 168).data
  let n = 0
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++
  done(n)
}))))
const burst = async (page) => Number(await page.locator('[data-phase]').getByText(/^\d+$/).first().innerText())

async function one() {
  const page = await phone()
  // Kept to be looked at: what is drawn is gone by the time the test asks.
  await page.addInitScript(() => {
    const before = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, o) { return before.call(this, kind, /webgl/.test(kind) ? { ...o, preserveDrawingBuffer: true } : o) }
  })
  await page.goto(`${BASE}/tools/games/ar/phao-hoa?loi=${encodeURIComponent('Nhớ bạn')}`)
  await page.getByText('Có người gửi bạn một màn pháo hoa').waitFor()
  await noSideScroll(page, 'trang đầu')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang.png`, fullPage: true })
  await film(page)
  await page.getByRole('button', { name: 'Xem pháo hoa' }).click()
  await scan(page)
  // Still looking down at the sheet.
  await page.getByText('Ngước máy lên').waitFor()
  check(!(await page.getByRole('button', { name: 'Dừng trình diễn' }).count()), 'còn nhìn xuống thì màn chưa bắt đầu')
  await go(page, [-0.3, 1.2, 0.9], [0.4, 1.6, -2], 1.5)
  await page.getByRole('button', { name: 'Dừng trình diễn' }).waitFor()
  check(true, 'ngước lên là màn của bạn bè bắt đầu')
  let most = 0
  for (const end = Date.now() + 45000; Date.now() < end && await page.getByRole('button', { name: 'Dừng trình diễn' }).count();) {
    const now = await light(page)
    if (now > most) { most = now; await shot(page, `show-${now}`) }
    await page.waitForTimeout(700)
  }
  check(most > 120, `thấy pháo hoa trong màn trình diễn (sáng nhất ${most})`)
  if (await page.getByRole('button', { name: 'Dừng trình diễn' }).count()) await page.getByRole('button', { name: 'Dừng trình diễn' }).click()
  await page.waitForTimeout(2500)
  const before = await burst(page)
  await page.mouse.click(195, 330)
  await page.waitForTimeout(600)
  await shot(page, 'rising')
  await page.waitForTimeout(1500)
  check((await burst(page)) === before + 1, 'chạm một cái nổ một quả')
  await shot(page, 'one')
  await fits(page, 'trong game', check, (n) => shot(page, n), { aims: false })
  await page.getByRole('button', { name: 'Lời chúc' }).click()
  await page.mouse.click(195, 300)
  await page.waitForTimeout(2600)
  await shot(page, 'word')
  await page.getByRole('button', { name: 'Trái tim' }).click()
  await page.mouse.move(120, 250)
  await page.mouse.down()
  for (let i = 0; i < 8; i++) { await page.mouse.move(120 + i * 20, 250 + (i % 2) * 120, { steps: 2 }); await page.waitForTimeout(420) }
  await shot(page, 'many')
  await page.mouse.up()
  await page.waitForTimeout(1500)
  check((await burst(page)) >= before + 5, `giữ ngón tay thì bắn liên tục (${before} → ${await burst(page)})`)
  // One tap for the show and a film of all of it.
  await page.getByRole('button', { name: 'Quay cả màn' }).click()
  await page.getByRole('button', { name: /^Dừng quay/ }).waitFor()
  await page.getByText('Video chỉ nằm trên máy này').waitFor({ timeout: 90000 })
  check(true, 'quay cả màn: hết màn thì có video')
  await shot(page, 'film')
  await page.getByRole('button', { name: 'Chơi tiếp' }).click()
  await page.getByRole('button', { name: 'Trình diễn', exact: true }).click()
  // It stands where one looked when it began.
  await page.getByRole('button', { name: 'Dừng trình diễn' }).waitFor()
  await go(page, [-0.3, 1.2, 0.9], [-3, 1.6, 1.2], 1.5)
  await page.getByText('Pháo hoa ở bên phải').waitFor()
  check(true, 'quay đi chỗ khác thì có mũi tên chỉ')
  await shot(page, 'turned')
  await page.getByRole('button', { name: 'Dừng trình diễn' }).click()
  await go(page, [-0.3, 1.2, 0.9], [0.4, 1.6, -2], 1.5)
  await page.waitForTimeout(3500)
  const had = await burst(page)
  // The phone rings.
  await page.evaluate(() => window.__cut())
  await page.getByText('Camera vừa bị ngắt').waitFor({ timeout: 40000 })
  await shot(page, 'cut')
  await page.getByRole('button', { name: 'Mở lại camera' }).click()
  await go(page, [-0.25, 0.75, 0.55], [0, 0, 0], 1.5)
  await scan(page)
  check((await burst(page)) >= had, `camera bị ngắt, mở lại vẫn còn nguyên (${had} → ${await burst(page)})`)
  await page.mouse.click(195, 300)
  await page.waitForTimeout(2600)
  await shot(page, 'again')
  check((await burst(page)) > had, 'mở lại rồi bắn tiếp được')
  await page.getByRole('button', { name: 'Đếm ngược' }).click()
  await go(page, [-0.3, 1.2, 0.9], [0.4, 1.6, -2], 1.5)
  await page.getByRole('button', { name: 'Dừng trình diễn' }).waitFor()
  await page.waitForTimeout(1600)
  await shot(page, 'countdown')
  await page.waitForTimeout(2000)
  await shot(page, 'countdown-later')
  check(true, 'bấm 3·2·1 là đếm ngược trên trời')
  await page.getByRole('button', { name: 'Dừng trình diễn' }).click()
  // The clock of the phone says it is nearly midnight.
  await page.evaluate(() => {
    const Real = Date
    const start = Real.now()
    const eve = new Real(2027, 1, 5, 23, 59, 15).getTime()
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(eve + Real.now() - start) } }
  })
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('button', { name: /^Hẹn đếm ngược/ }).click()
  await page.getByText('tới 0 giờ').waitFor()
  await shot(page, 'midnight-waits')
  check(await page.getByText(/Còn 00:00:\d\d/).isVisible(), 'hẹn giờ thì thấy còn bao lâu tới 0 giờ')
  await page.getByRole('button', { name: 'Dừng trình diễn' }).waitFor({ timeout: 50000 })
  check(true, 'sát 0 giờ thì tự đếm ngược')
  await page.getByRole('button', { name: 'Dừng trình diễn' }).click()
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByLabel('Lời chúc nở trên trời').fill('Bình an')
  await shot(page, 'menu')
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.getByRole('button', { name: 'Thoát' }).click()
  check((await page.getByLabel('Nở thành chữ trên trời').inputValue()) === 'Bình an', 'lời chúc sửa trong game được giữ lại')
  check(await page.getByText(/\d+ quả đã bắn/).isVisible(), 'đếm số quả đã bắn')
}
async function two() {
  const host = await phone()
  await host.goto(`${BASE}/tools/games/ar/phao-hoa`)
  await host.evaluate(() => localStorage.clear())
  await host.reload()
  await host.getByRole('button', { name: 'Trên bàn' }).click()
  await host.getByLabel('Tên của bạn').fill('Tí')
  await host.getByRole('button', { name: 'Tạo phòng pháo hoa' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  const guest = await phone()
  await guest.goto(`${BASE}/tools/games/ar/phao-hoa?phong=${code}`)
  await guest.getByLabel('Tên của bạn').fill('Sửu')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  await host.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  await guest.getByText('Chủ phòng chọn: Trên bàn').waitFor()
  check(true, 'khách thấy cỡ pháo chủ phòng chọn')
  await noSideScroll(guest, 'phòng pháo hoa')
  if (SHOTS) { await guest.screenshot({ path: `${SHOTS}/phong-khach.png`, fullPage: true }); await host.screenshot({ path: `${SHOTS}/phong-chu.png`, fullPage: true }) }
  for (const p of [host, guest]) {
    await p.bringToFront()
    await film(p)
    await p.getByRole('button', { name: 'Vào bắn chung' }).click()
    await scan(p)
    await go(p, [0, 0.6, 1.1], [0, 0.45, 0], 1.5)
    await p.waitForTimeout(1800)
  }
  await guest.getByRole('button', { name: 'Trái tim' }).click()
  // The host's page is the one in front: that is the one that draws.
  await guest.mouse.click(195, 380)
  await host.bringToFront()
  await host.waitForTimeout(1700)
  await shot(host, 'friend-heart')
  await until(async () => (await burst(host)) >= 1, 15000)
  check((await burst(host)) === 1, 'khách bắn, chủ thấy nổ')
  // A phone that is not looked at takes no rockets, so the friend's is the one in front.
  await guest.bringToFront()
  await guest.waitForTimeout(1000)
  await host.mouse.click(150, 300)
  await host.mouse.click(250, 420)
  // Two pages at once are slow here: as long as it takes, and no more of them than were sent.
  await until(async () => (await burst(guest)) >= 3, 15000)
  await guest.waitForTimeout(1500)
  check((await burst(guest)) === 3, `chủ bắn, khách thấy nổ (${await burst(guest)})`)
  await guest.getByText('2 người · đã nổ').waitFor()
  await host.bringToFront()
  await host.getByRole('button', { name: 'Thoát' }).click()
  check(/^2 quả/.test(await host.getByText(/quả đã bắn/).innerText()), 'chỉ đếm quả tự tay mình bắn')
  await host.getByRole('button', { name: 'Đóng phòng' }).click()
  await guest.bringToFront()
  await guest.getByText('Chủ phòng đã đóng phòng').first().waitFor()
  check(true, 'chủ đóng phòng thì khách được báo')
}

// WHO=one or two plays only that part.
const WHO = process.env.WHO ?? 'all'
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
