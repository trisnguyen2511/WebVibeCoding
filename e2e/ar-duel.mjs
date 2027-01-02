// Plays AR Đấu Trên Giấy with the real motion-tracking engine in a pretend room: the first fight of the ladder alone, a
// football match, the three sheets with rules of their own, then (WHO=two) two phones against each other, as two tabs of one browser with a real WebRTC connection between them.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-duel        # WHO=one, ball, sheets or two for a part of it
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'
import { fits } from './ar-fits.mjs'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const SHOTS = process.env.SHOTS
const WHO = process.env.WHO ?? 'both'
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const PAGE = `${BASE}/tools/games/ar/dau-giay`

const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const file = (path, type) => ({ contentType: type, body: readFileSync(new URL(path, import.meta.url)) })
let n = 0
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }) }
const phones = []
async function phoneSet() {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', serviceWorkers: 'block' })
  await ctx.route('**/__fake/room.js', (r) => r.fulfill(file('./ar-room.js', 'text/javascript')))
  await ctx.route('**/__fake/three.*.js', (r) => r.fulfill(file(`../node_modules/three/build/${r.request().url().split('/').pop()}`, 'text/javascript')))
  return ctx
}
async function open(ctx, who, url) {
  const page = await ctx.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|503|supabase|turn|stun/i.test(m.text())) problems.push(`${who} console: ${m.text().slice(0, 300)}`) })
  await page.goto(url)
  phones.push(page)
  return page
}
const noSideScroll = async (page, where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where}: không tràn ngang`)
const go = (page, eye, at, seconds) => page.evaluate(([e, a, s]) => window.__go(e, a, s), [eye, at, seconds])
const until = async (fn, ms = 12000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 250))) if (await fn().catch(() => false)) return true
  return false
}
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
async function scan(page, side = 1) {
  await page.locator('[data-phase="scan"]').waitFor()
  await page.getByText('Thấy tờ giấy rồi').waitFor()
  for (let i = 0; i < 5 && !(await page.locator('[data-phase="build"]').count()); i++) {
    await go(page, [0.3 * side, 0.8, 0.55 * side], [0, 0, 0], 6)
    await go(page, [-0.3 * side, 0.75, 0.6 * side], [0, 0, 0], 6)
  }
  await page.locator('[data-phase="build"]').waitFor()
}
/** Real fingers, several at a time: [x, y] each, none to let go. */
async function fingers(page) {
  const cdp = await page.context().newCDPSession(page)
  let down = []
  return async (...points) => {
    const next = points.filter(Boolean).map(([x, y], id) => ({ x, y, id }))
    const type = next.length > down.length ? 'touchStart' : next.length < down.length ? 'touchEnd' : 'touchMove'
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: next })
    down = next
  }
}
const middle = async (page, name) => { const b = await page.getByRole('button', { name }).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
const fighter = async (page, i) => {
  const text = await page.getByRole('list', { name: 'Người đấu' }).getByRole('listitem').nth(i).getAttribute('aria-label')
  const [, hurt, lives] = /thương (\d+) phần trăm, còn (\d+) mạng/.exec(text) ?? []
  return { hurt: Number(hurt), lives: Number(lives) }
}
const begun = (page) => page.getByTestId('stick').waitFor().then(() => until(async () => !(await page.getByText('Đẩy mọi người').count()) && !(await page.getByText('Một chú thỏ hiền').count())))

async function alone() {
  const ctx = await phoneSet()
  const page = await open(ctx, 'một mình', `${BASE}/tools/games/ar`)
  await page.getByRole('link', { name: /Đấu Trên Giấy/ }).last().click()
  await page.getByRole('button', { name: /^Gấu/ }).click()
  await noSideScroll(page, 'trang đầu')
  await page.getByRole('button', { name: 'Vào trận 1' }).waitFor()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang.png`, fullPage: true })
  check(await page.getByRole('button', { name: /^Trận 2: / }).isDisabled(), 'trận 2 còn khoá')
  await film(page)
  await page.getByRole('button', { name: 'Vào trận 1' }).click()
  await scan(page)
  await shot(page, 'count')
  await fits(page, 'trong game', check, (n) => shot(page, n), { aims: false })
  await begun(page)
  check(true, 'quét xong thì đếm ngược rồi vào đấu')
  await go(page, [0, 0.36, 0.3], [0, 0, 0.01], 3)
  const touch = await fingers(page)
  const [hit, dash] = [await middle(page, /^Đánh/), await middle(page, /^Lướt$/)]
  await touch([90, 700], null)
  for (let i = 1; i <= 5; i++) await touch([90, 700 - i * 10])
  await page.waitForTimeout(350)
  await shot(page, 'walk')
  check(await page.getByText('Áp sát rồi bấm Đánh').isVisible(), 'trận đầu có hướng dẫn từng bước')
  await touch([90, 650], hit)
  await page.waitForTimeout(500)
  await shot(page, 'charge')
  await touch([90, 650])
  await page.waitForTimeout(120)
  await touch([90, 650], dash)
  await page.waitForTimeout(80)
  await shot(page, 'dash')
  await touch()
  check(await page.getByRole('list', { name: 'Người đấu' }).getByRole('listitem').count() === 2, 'hai người đấu trên bảng điểm')
  // Towards wherever the other one is, as a person would: the scene is not readable, so walk in circles and keep striking.
  const fight = async () => {
    for (let k = 0; k < 400 && !(await page.getByRole('button', { name: 'Ván nữa' }).count()) && !(await page.getByRole('button', { name: 'Trận tiếp' }).count()); k++) {
      const a = k * 0.9
      const thumb = [90 + Math.cos(a) * 24, 700 + Math.sin(a) * 24]
      await touch([90, 700])
      await touch(thumb)
      await touch(thumb, hit)
      await page.waitForTimeout(90)
      await touch(thumb)
      await page.waitForTimeout(140)
      await touch()
      if (k === 12 || k === 40) await shot(page, `fight-${k}`)
    }
  }
  await fight()
  const over = (await page.getByRole('button', { name: 'Ván nữa' }).count()) + (await page.getByRole('button', { name: 'Trận tiếp' }).count())
  check(over === 1, 'trận đấu có người thắng')
  await page.waitForTimeout(600)
  await shot(page, 'over')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await shot(page, 'menu')
  await noSideScroll(page, 'tuỳ chọn')
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  await page.getByRole('button', { name: /^Vào trận/ }).waitFor()
  check(true, 'thoát về trang đầu')
  await ctx.close()
}

async function ball() {
  const ctx = await phoneSet()
  const page = await open(ctx, 'bóng giấy', PAGE)
  await page.getByRole('button', { name: 'Bóng giấy' }).click()
  await page.getByRole('button', { name: 'Dễ', exact: true }).click()
  await page.getByRole('button', { name: '2 con' }).click()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang-bong.png`, fullPage: true })
  await noSideScroll(page, 'trang chọn bóng giấy')
  await film(page)
  await page.getByRole('button', { name: 'Đá với máy' }).click()
  await scan(page)
  await shot(page, 'ball-count')
  await page.getByTestId('stick').waitFor()
  await go(page, [0, 0.42, 0.34], [0, 0, 0.02], 3)
  const score = async () => (await page.getByRole('group', { name: /Tỉ số/ }).getAttribute('aria-label')).match(/\d+/g).map(Number)
  check((await score()).length === 2, 'có tỉ số và đồng hồ')
  const touch = await fingers(page)
  const kick = await middle(page, /^Sút/)
  await touch([90, 700])
  for (let i = 1; i <= 5; i++) await touch([90, 700 - i * 10])
  await page.waitForTimeout(700)
  await touch([90, 650], kick)
  await page.waitForTimeout(400)
  await shot(page, 'ball-kick')
  await touch([90, 650])
  for (let k = 0; k < 300 && !(await score()).some(Boolean); k++) {
    await touch([90 + Math.cos(k * 0.7) * 20, 665])
    await page.waitForTimeout(150)
    if (k % 3 === 0) { await touch([90, 655], kick); await page.waitForTimeout(90); await touch([90, 655]) }
  }
  await shot(page, 'ball-goal')
  check((await score()).some(Boolean), `có bàn thắng (${(await score()).join(' – ')})`)
  await touch()
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('button', { name: 'Nút Đánh: bên phải' }).click()
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.waitForTimeout(400)
  check((await middle(page, /^Sút/))[0] < 195 && (await page.getByTestId('stick').boundingBox()).x >= 190, 'đổi được nút sang tay trái')
  await shot(page, 'ball-left')
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  await page.getByRole('button', { name: 'Đá với máy' }).waitFor()
  await ctx.close()
}

async function sheets() {
  const ctx = await phoneSet()
  const page = await open(ctx, 'mặt sân', PAGE)
  await page.getByRole('button', { name: 'Tự do' }).click()
  await page.getByRole('button', { name: 'Giấy dầu' }).click()
  await noSideScroll(page, 'chọn mặt sân')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang-san.png`, fullPage: true })
  await film(page)
  for (const [name, text, wait] of [['Giấy dầu', 'Trơn tuột', 1500], ['Quạt thổi', 'Gió thổi rồi', 5500], ['Mưa đồ', 'Đồ rơi xuống', 7000]]) {
    await page.getByRole('button', { name }).click()
    await page.getByRole('button', { name: 'Đấu với máy' }).click()
    // It counts down as soon as the sheet is known, while the pretend phone still sways.
    const said = page.getByRole('status').getByText(text)
    const seen = until(() => said.isVisible(), 45000)
    await scan(page)
    check(await seen, `${name}: có lời dặn trước khi vào đấu`)
    await page.getByTestId('stick').waitFor()
    await go(page, [0, 0.42, 0.34], [0, 0, 0.02], 3)
    await until(async () => !(await said.count()))
    await page.waitForTimeout(wait)
    await shot(page, `san-${n}`)
    await page.getByRole('button', { name: 'Thoát' }).first().click()
    await page.getByRole('button', { name: 'Đấu với máy' }).waitFor()
  }
  await ctx.close()
}

async function two() {
  const ctx = await phoneSet()
  const host = await open(ctx, 'chủ phòng', PAGE)
  await host.getByLabel('Tên của bạn').fill('Tí')
  await host.getByRole('button', { name: 'Tạo phòng đấu' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  await host.getByRole('button', { name: 'Gấp rưỡi' }).click()
  const guest = await open(ctx, 'khách', `${PAGE}?phong=${code}`)
  await guest.getByLabel('Tên của bạn').fill('Sửu')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  await host.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  await guest.getByRole('button', { name: /^Rồng/ }).click()
  await noSideScroll(guest, 'phòng đấu')
  await shot(guest, 'room')
  await film(host)
  await film(guest)
  await host.getByRole('button', { name: 'Vào đấu' }).click()
  await scan(host, 1)
  check(await host.getByText('Chờ Sửu quét tờ giấy').isVisible(), 'vào trước thì được báo đang chờ ai')
  await guest.getByRole('button', { name: 'Vào đấu' }).click()
  await scan(guest, -1)
  await Promise.all([begun(host), begun(guest)])
  check(true, 'đủ hai người thì vào đấu trên cả hai máy')
  await Promise.all([go(host, [0, 0.5, 0.5], [0, 0, 0], 3), go(guest, [0, 0.5, -0.5], [0, 0, 0], 3)])
  await host.bringToFront()
  await host.waitForTimeout(1500)
  await shot(host, 'host')
  await guest.bringToFront()
  await guest.waitForTimeout(1500)
  await shot(guest, 'guest')
  // The host stands still and the guest walks straight up the screen to them: two that both walk may slip past each other.
  const b = await fingers(guest)
  const hit = await middle(guest, /^Đánh/)
  // Letting go of one pretend finger lifts them all, so the thumb comes down again every time.
  for (let i = 0; i < 40 && !(await fighter(host, 0)).hurt; i++) {
    await b([90, 700])
    await b([90, 650])
    await guest.waitForTimeout(300)
    await b([90, 650], hit)
    await guest.waitForTimeout(80)
    await b()
  }
  const [onHost, onGuest] = [await fighter(host, 0), await fighter(guest, 0)]
  check(onHost.hurt > 0 || onHost.lives < 3, `khách đánh trúng chủ phòng (${onHost.hurt}%)`)
  check(await until(async () => JSON.stringify(await fighter(host, 0)) === JSON.stringify(await fighter(guest, 0)), 4000), `hai máy thấy cùng một trận (${onHost.hurt}% và ${onGuest.hurt}%)`)
  await shot(guest, 'hit')
  await guest.getByRole('button', { name: 'Thoát' }).first().click()
  await host.getByText('Chờ Sửu quét tờ giấy').waitFor()
  check(true, 'khách ra ngoài thì trận chờ')
  await guest.getByRole('button', { name: 'Rời phòng' }).click()
  await host.getByText('Sửu (máy)').waitFor()
  check(true, 'khách rời phòng thì máy chơi thay')
  await ctx.close()
}

try {
  if (WHO === 'one' || WHO === 'both') await alone()
  if (WHO === 'ball' || WHO === 'both') await ball()
  if (WHO === 'sheets' || WHO === 'both') await sheets()
  if (WHO === 'two' || WHO === 'both') await two()
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.split('\n').slice(0, 3).join(' ')}`)
  for (const [i, p] of phones.entries()) if (!p.isClosed()) {
    await shot(p, `fail-${i}`)
    if (await p.getByTestId('trouble').count()) problems.push(`màn lỗi: ${await p.getByTestId('trouble').innerText()}`)
  }
} finally {
  await browser.close()
}

if (problems.length) {
  console.log(`\n${problems.length} lỗi:`)
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nỔn hết.')
