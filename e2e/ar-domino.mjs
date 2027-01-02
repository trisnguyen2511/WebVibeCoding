// Plays AR Domino Quanh Phòng with the real motion-tracking engine in a pretend room: the first puzzle with a finger on
// the floor, the machine showing how, then building freely, and a friend's link.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-domino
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

const until = async (f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 150)) } return false }
const SIZE = 0.048
/** Where a spot of the floor (in pieces) is on the screen, for a phone at `eye` looking at `at`. */
function seen(eye, at, [x, z]) {
  const unit = (v) => { const n = Math.hypot(...v); return v.map((c) => c / n) }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)
  const f = unit(at.map((v, i) => v - eye[i]))
  const r = unit(cross(f, [0, 1, 0]))
  const u = cross(r, f)
  const d = [x * SIZE - eye[0], -eye[1], z * SIZE - eye[2]]
  const focal = ((844 / 640) * 320) / Math.tan((32 * Math.PI) / 180)
  return [195 + (focal * dot(d, r)) / dot(d, f), 422 - (focal * dot(d, u)) / dot(d, f)]
}
async function stroke(page, eye, at, points) {
  const spots = points.map((p) => seen(eye, at, p))
  await page.mouse.move(...spots[0])
  await page.mouse.down()
  await page.waitForTimeout(400)
  for (const s of spots.slice(1)) { await page.mouse.move(...s, { steps: 8 }); await page.waitForTimeout(250) }
  await page.waitForTimeout(300)
  await page.mouse.up()
  await page.waitForTimeout(300)
}
const EYE = [0.02, 0.56, 0.34]
const AT = [0, 0, 0.03]
const card = (page) => page.getByTestId('card')

async function one() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar/domino`)
  await page.getByRole('button', { name: 'Bắt đầu xếp' }).waitFor()
  await noSideScroll(page, 'trang đầu')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang.png`, fullPage: true })
  check(await page.getByRole('button', { name: /^Thử thách 2: .*chưa mở/ }).isDisabled(), 'thử thách 2 còn khoá')
  await page.getByRole('button', { name: /^Thử thách 1:/ }).click()
  await film(page)
  await page.getByRole('button', { name: 'Vào thử thách 1' }).click()
  await scan(page)
  await go(page, EYE, AT, 2)
  await page.waitForTimeout(2600)
  await page.getByRole('button', { name: 'Gợi ý' }).click()
  await page.waitForTimeout(500)
  await shot(page, 'hint')
  await page.getByRole('button', { name: 'Gợi ý' }).click()
  // Too short first.
  await stroke(page, EYE, AT, [[-3, 0], [0, 0]])
  await page.getByRole('button', { name: 'Đẩy!' }).click()
  await card(page).waitFor()
  check(await card(page).getByText('Chưa chuông nào rung').isVisible(), 'hàng ngắn thì chưa rung chuông')
  await shot(page, 'short')
  await page.getByRole('button', { name: 'Xem cách làm' }).click()
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'Đẩy!' }).click()
  await card(page).getByText('Cách làm là vậy đó').waitFor()
  check(true, 'máy làm mẫu được')
  await page.getByRole('button', { name: 'Tự làm' }).click()
  await stroke(page, EYE, AT, [[-3, 0], [-1, 0], [2.6, 0]])
  await shot(page, 'row')
  await fits(page, 'trong game', check, (n) => shot(page, n))
  await page.getByRole('button', { name: 'Đẩy!' }).click()
  await page.waitForTimeout(500)
  await shot(page, 'falling')
  await card(page).waitFor()
  check(/[1-3] trên 3 sao/.test(await card(page).innerHTML()) && await card(page).getByText(/Tuyệt vời|Rung hết/).isVisible(), 'tự tay rải rồi rung được chuông')
  await shot(page, 'won')
  await page.getByRole('button', { name: 'Thử thách tiếp' }).click()
  await page.locator('[data-phase]').getByText('Vòng qua tường').waitFor()
  check(await page.locator('[data-phase="build"]').count() === 1, 'sang thử thách sau không phải quét lại')
  await page.waitForTimeout(700)
  await shot(page, 'second')
  await page.getByRole('button', { name: 'Thoát' }).click()
  check(await page.getByRole('button', { name: /^Thử thách 1: .* [1-3] trên 3 sao/ }).isVisible(), 'giữ sao')

  // Freely: a flower, a cannon, a line walked with the finger at rest.
  await page.getByRole('button', { name: /Xếp tự do/ }).click()
  await page.getByRole('button', { name: 'Bắt đầu xếp' }).click()
  await scan(page)
  const high = [0.02, 0.85, 0.5]
  await go(page, high, AT, 2)
  await page.waitForTimeout(2600)
  await page.getByRole('button', { name: 'Hoa', exact: true }).click()
  await page.mouse.click(...seen(high, AT, [0, 0]))
  const pieces = async () => Number(/(\d+)\/400/.exec(await page.getByText(/\d+\/400/).innerText())?.[1])
  check(await until(async () => (await pieces()) > 30), `chạm một cái có cả bông hoa (${await pieces()} quân)`)
  await page.getByRole('button', { name: 'Pháo', exact: true }).click()
  await page.mouse.click(...seen(high, AT, [0, 0.4]))
  await page.getByRole('button', { name: 'Rải', exact: true }).click()
  const flower = await pieces()
  await page.mouse.move(...seen(high, AT, [-1.5, -6.5]))
  await page.mouse.down()
  await page.waitForTimeout(400)
  await go(page, [0.35, 0.85, 0.5], [0.33, 0, 0.03], 3)
  await page.waitForTimeout(3600)
  await shot(page, 'walking')
  await page.mouse.up()
  await page.waitForTimeout(300)
  check((await pieces()) > flower + 5, `giữ yên ngón tay, máy đi tới đâu domino mọc tới đó (${flower} → ${await pieces()})`)
  await go(page, high, AT, 1)
  await page.waitForTimeout(1400)
  // Filmed by holding the camera button, with the sounds of it.
  await page.getByRole('button', { name: 'Chụp ảnh' }).hover()
  await page.mouse.down()
  await page.getByRole('button', { name: /^Dừng quay/ }).waitFor()
  await page.mouse.up()
  await page.getByRole('button', { name: 'Đẩy!' }).click()
  await page.waitForTimeout(1300)
  await shot(page, 'flower')
  await card(page).waitFor({ timeout: 60000 })
  await shot(page, 'flower-down')
  check(Number(/(\d+) quân/.exec(await card(page).innerText())?.[1]) > 30, `đổ: ${(await card(page).innerText()).split('\n')[0]}`)
  await page.getByRole('button', { name: /^Dừng quay/ }).click()
  const video = page.locator('video[aria-label]')
  await video.waitFor()
  await page.waitForTimeout(1500)
  const clip = await video.evaluate(async (v) => {
    const blob = await (await fetch(v.src)).blob()
    const c = document.createElement('canvas')
    Object.assign(c, { width: 40, height: 80 })
    const g = c.getContext('2d')
    g.drawImage(v, 0, 0, 40, 80)
    const d = g.getImageData(0, 0, 40, 80).data
    const seen = new Set()
    for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`)
    return { kb: Math.round(blob.size / 1024), type: blob.type, w: v.videoWidth, h: v.videoHeight, at: v.currentTime, colors: seen.size }
  })
  check(clip.kb > 50 && clip.h > 900 && clip.at > 0 && clip.colors > 12, `quay video được: ${JSON.stringify(clip)}`)
  await shot(page, 'film')
  await page.getByRole('button', { name: 'Chơi tiếp' }).click()
  await page.getByRole('button', { name: 'Dựng lại' }).click()
  // The phone rings: the camera is gone, the dominoes are not.
  const had = await pieces()
  await page.evaluate(() => window.__cut())
  await page.getByText('Camera vừa bị ngắt').waitFor({ timeout: 40000 })
  await page.getByRole('button', { name: 'Mở lại camera' }).click()
  await scan(page)
  await go(page, high, AT, 1)
  await page.waitForTimeout(1400)
  await shot(page, 'after-call')
  check((await pieces()) === had, `camera bị ngắt, mở lại vẫn còn nguyên ${had} quân`)
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await shot(page, 'menu')
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.getByRole('button', { name: 'Thoát' }).click()
  await page.getByText('Hàng domino của bạn').waitFor()
  check(true, 'thoát ra vẫn giữ hàng đang xếp')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang-sau.png`, fullPage: true })
  await noSideScroll(page, 'trang sau')
  const code = await page.evaluate(() => localStorage.getItem('wv-ar-domino'))
  await page.evaluate(() => localStorage.removeItem('wv-ar-domino'))
  await page.goto(`${BASE}/tools/games/ar/domino?hang=${code}`)
  await page.getByText('Bạn bè gửi bạn một hàng domino').waitFor()
  check(true, 'mở link thấy hàng của bạn')
  await shot(page, 'gift')
}
async function art() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar/domino`)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await film(page)
  await page.getByRole('button', { name: 'Bắt đầu xếp' }).click()
  await scan(page)
  const high = [0.02, 1.3, 0.75]
  await go(page, high, AT, 2)
  await page.waitForTimeout(2600)
  const pieces = async () => Number(/(\d+)\/400/.exec(await page.getByText(/\d+\/400/).innerText())?.[1])
  await page.getByRole('button', { name: 'Viết chữ' }).click()
  await page.getByLabel('Chữ xếp bằng domino').fill('Mẹ ơi')
  await page.getByLabel('Chữ xếp bằng domino').press('Enter')
  await noSideScroll(page, 'viết chữ')
  await page.mouse.click(...seen(high, AT, [0, -3]))
  check(await until(async () => (await pieces()) > 150), `gõ chữ rồi chạm sàn là có cả chữ (${await pieces()} quân)`)
  await page.waitForTimeout(1800)
  await shot(page, 'word')
  await page.getByRole('button', { name: 'Hoàn tác' }).click()
  check(await until(async () => (await pieces()) === 0), 'hoàn tác một lần là gỡ cả chữ')
  await page.getByRole('button', { name: /Giấu hình/ }).click()
  await page.mouse.click(...seen(high, AT, [0, -3]))
  await until(async () => (await pieces()) > 150)
  await page.waitForTimeout(1800)
  await shot(page, 'secret')
  await page.getByRole('button', { name: 'Đẩy!' }).click()
  await page.waitForTimeout(2500)
  await shot(page, 'secret-falling')
  await card(page).getByText('Đổ sạch').waitFor({ timeout: 60000 })
  check(true, 'đẩy một cái đổ hết cả chữ')
  await shot(page, 'secret-shown')
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  const code = await page.evaluate(() => localStorage.getItem('wv-ar-domino'))
  await page.evaluate(() => localStorage.removeItem('wv-ar-domino'))
  await page.goto(`${BASE}/tools/games/ar/domino?hang=${code}`)
  check(await page.getByText('có hình giấu bên trong').isVisible() || await until(() => page.getByText('có hình giấu bên trong').isVisible()), 'gửi link thì báo có hình giấu')
  await shot(page, 'secret-gift')
}

async function two() {
  const host = await phone()
  await host.goto(`${BASE}/tools/games/ar/domino`)
  await host.evaluate(() => localStorage.clear())
  await host.reload()
  await host.getByLabel('Tên của bạn').fill('Tí')
  await host.getByRole('button', { name: 'Tạo phòng domino' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  const guest = await phone()
  await guest.goto(`${BASE}/tools/games/ar/domino?phong=${code}`)
  await guest.getByLabel('Tên của bạn').fill('Sửu')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  await host.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  await noSideScroll(guest, 'phòng domino')
  if (SHOTS) { await guest.screenshot({ path: `${SHOTS}/phong-khach.png`, fullPage: true }); await host.screenshot({ path: `${SHOTS}/phong-chu.png`, fullPage: true }) }
  const high = [0.02, 0.85, 0.5]
  for (const p of [host, guest]) {
    await p.bringToFront()
    await film(p)
    await p.getByRole('button', { name: 'Vào xếp chung' }).click()
    await scan(p)
    await go(p, high, AT, 2)
    await p.waitForTimeout(2600)
  }
  const pieces = async (p) => Number(/(\d+)\/400/.exec(await p.getByText(/\d+\/400/).innerText())?.[1])
  await host.bringToFront()
  await stroke(host, high, AT, [[-3.5, 0], [-1, 0], [0, 0]])
  const n = await pieces(host)
  await guest.bringToFront()
  check(await until(async () => (await pieces(guest)) === n && n > 5), `khách thấy hàng của chủ (${n} quân)`)
  // Going on from the host's last one, the finger still down for the picture.
  await guest.mouse.move(...seen(high, AT, [0, 0]))
  await guest.mouse.down()
  await guest.waitForTimeout(400)
  for (const p of [[1.5, 0.8], [3, 2]]) { await guest.mouse.move(...seen(high, AT, p), { steps: 8 }); await guest.waitForTimeout(300) }
  await host.bringToFront()
  check(await until(async () => (await pieces(host)) > n + 3), `chủ thấy khách nối tiếp (${await pieces(host)} quân)`)
  await host.waitForTimeout(600)
  await shot(host, 'friend-draws')
  await guest.bringToFront()
  await guest.mouse.up()
  await guest.waitForTimeout(600)
  await guest.getByRole('button', { name: 'Đẩy!' }).click()
  await card(guest).waitFor()
  await shot(guest, 'guest-pushed')
  await host.bringToFront()
  await card(host).waitFor()
  const [a, b] = [await card(guest).innerText(), await card(host).innerText()]
  check(/Đổ sạch/.test(a) && a.split('\n')[0] === b.split('\n')[0], `khách đẩy, hai máy cùng đổ: ${b.replace(/\n+/g, ' / ')}`)
  await card(host).getByRole('button', { name: 'Dựng lại' }).click()
  await guest.bringToFront()
  check(await until(async () => !(await card(guest).count())), 'chủ dựng lại thì máy khách cũng dựng lại')
  await host.bringToFront()
  await host.getByRole('button', { name: 'Thoát' }).click()
  await host.getByRole('button', { name: 'Đóng phòng' }).click()
  await guest.bringToFront()
  await guest.getByText('Chủ phòng đã đóng phòng').first().waitFor()
  check((await pieces(guest)) > n, 'chủ đóng phòng, khách được báo và vẫn còn hàng domino')
}

// WHO=one, art or two plays only that part.
const WHO = process.env.WHO ?? 'all'
try {
  if (WHO === 'one' || WHO === 'all') await one()
  if (WHO === 'art' || WHO === 'all') await art()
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
