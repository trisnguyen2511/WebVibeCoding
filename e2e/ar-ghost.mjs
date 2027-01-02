// Plays AR Săn Ma Quanh Phòng with the real motion-tracking engine in a pretend room: the first night alone, finding the
// ghosts by the arrows and the picture as a person does, then a night with a friend.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-ghost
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
const facts = async (page) => {
  const m = /Còn (\d) tim, (\d+) điểm, đợt (\d+)/.exec((await page.getByRole('group', { name: /^Còn \d tim/ }).getAttribute('aria-label').catch(() => '')) ?? '')
  return m ? { hearts: +m[1], score: +m[2], wave: +m[3] } : null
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
/** Turns towards the ghost in the picture, or where an arrow points. Returns how far off it was, in degrees, or null. */
const steer = (page, eye) => page.evaluate((eye) => new Promise((done) => {
  // After the game has drawn: what it drew is gone once the picture is shown.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const top = [...document.querySelectorAll('[data-phase] > canvas')].pop()
    const [w, h] = [98, 211]
    const c = (window.__small ??= Object.assign(document.createElement('canvas'), { width: w, height: h }))
    const g = c.getContext('2d', { willReadFrequently: true })
    g.clearRect(0, 0, w, h)
    g.drawImage(top, 0, 0, w, h)
    const { data } = g.getImageData(0, 0, w, h)
    const solid = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 215) solid.push([x - w / 2, y - h / 2])
    let off = null
    let to = [0, 0]
    const focal = ((innerHeight / 640) * 320) / Math.tan((32 * Math.PI) / 180)
    if (solid.length > 12) {
      const [nx, ny] = solid.reduce((a, b) => (Math.hypot(...a) < Math.hypot(...b) ? a : b))
      const near = solid.filter(([x, y]) => Math.hypot(x - nx, y - ny) < 16)
      const mid = [0, 1].map((i) => near.reduce((s, p) => s + p[i], 0) / near.length)
      to = [Math.atan((mid[0] * innerWidth) / w / focal), Math.atan((mid[1] * innerHeight) / h / focal)]
      off = (Math.hypot(...to) * 180) / Math.PI
    } else {
      const arrow = [...document.querySelectorAll('[aria-hidden] > div.absolute.h-8')].find((e) => e.style.display !== 'none')
      const m = arrow && /translate\(([-\d.e]+)px, ([-\d.e]+)px/.exec(arrow.style.transform)
      if (m) { const n = Math.hypot(+m[1], +m[2]); to = [(0.6 * m[1]) / n, (0.35 * m[2]) / n] }
    }
    const [qx, qy, qz, qw] = window.__truth.q
    const ahead = [-2 * (qx * qz + qw * qy), -2 * (qy * qz - qw * qx), -(1 - 2 * (qx * qx + qy * qy))]
    const yaw = Math.atan2(ahead[0], -ahead[2]) + to[0]
    const pitch = Math.max(-1.1, Math.min(1.1, Math.asin(ahead[1]) - to[1]))
    window.__go(eye, [eye[0] + Math.sin(yaw) * Math.cos(pitch) * 2, eye[1] + Math.sin(pitch) * 2, eye[2] - Math.cos(yaw) * Math.cos(pitch) * 2], 0.25)
    done(off)
  }))
}), eye)
const EYE = [0, 1.3, 0.7]
/** Hunts until the card comes (or what `enough` looks for) or the time is up. */
async function hunt(page, seconds, name, enough) {
  let down = false
  let took = false
  const until = Date.now() + seconds * 1000
  while (Date.now() < until && !(await page.getByTestId('card').count()) && !(enough && (await enough.count()))) {
    const off = await steer(page, EYE)
    // Too hot: let go, as the game says.
    const want = off !== null && off < 13 && !(await page.getByText('thả tay cho nguội').count())
    if (want !== down) { await (want ? page.mouse.down() : page.mouse.up()); down = want }
    if (want && !took && name) { await page.waitForTimeout(400); await shot(page, name); took = true }
    await page.waitForTimeout(130)
  }
  if (down) await page.mouse.up()
}
async function enter(page, button, eye = EYE) {
  await film(page)
  await page.bringToFront()
  await page.getByRole('button', { name: button }).click()
  await scan(page)
  await go(page, eye, [eye[0], 1.25, -3], 1.6)
  await page.mouse.move(195, 640)
}

async function one() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar/san-ma`)
  await page.getByRole('button', { name: 'Vào đêm 1' }).waitFor()
  await noSideScroll(page, 'trang đầu')
  check(await page.getByRole('button', { name: /^Đêm 2: .*chưa mở/ }).isDisabled(), 'đêm 2 còn khoá')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang.png`, fullPage: true })
  await enter(page, 'Vào đêm 1')
  await page.getByRole('group', { name: /đợt [1-9]/ }).waitFor()
  check(true, 'quét xong thì đếm ngược rồi ma tới')
  await hunt(page, 150, 'beam')
  // A computer that draws few pictures a second makes a poor hunter: two more tries.
  for (let n = 0; n < 2 && (await page.getByRole('button', { name: 'Chơi lại' }).count()); n++) { await page.getByRole('button', { name: 'Chơi lại' }).click(); await hunt(page, 150) }
  check(await page.getByText('Bắt sạch ma rồi!').isVisible(), 'bắt hết ma của đêm 1')
  await shot(page, 'won')
  await page.getByRole('button', { name: 'Đêm tiếp' }).click()
  await page.getByText('Ma nhát gan', { exact: true }).waitFor()
  check(true, 'sang đêm 2')
  await page.waitForTimeout(5000)
  await shot(page, 'night-2')
  await fits(page, 'trong game', check, (n) => shot(page, n))
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('button', { name: 'Phòng tối: bật' }).click()
  await shot(page, 'menu')
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.waitForTimeout(1500)
  await shot(page, 'bright')
  // Too long on the button: too hot.
  await page.mouse.move(195, 640)
  await page.mouse.down()
  await page.getByText('thả tay cho nguội').waitFor()
  await page.mouse.up()
  check(true, 'giữ lâu quá thì máy nóng')
  await page.getByRole('button', { name: 'Thoát' }).first().click()
  check(/[1-3] trên 3 sao/.test((await page.getByRole('button', { name: /^Đêm 1:/ }).getAttribute('aria-label')) ?? ''), 'giữ sao của đêm 1')
  check(await page.getByRole('button', { name: /^Đêm 2:/ }).isEnabled(), 'đêm 2 đã mở')
  check(await page.getByText('Ma trắng').isVisible(), 'sổ tay ghi con ma đã bắt')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trang-sau.png`, fullPage: true })
  await page.close()
}

/** The night without end, up to the first thing to keep. */
async function dai() {
  const page = await phone()
  await page.goto(`${BASE}/tools/games/ar/san-ma`)
  await page.getByRole('button', { name: /Đêm không ngủ/ }).click()
  await enter(page, 'Vào đêm')
  const offer = page.getByText('Món nào hút vào thì cả nhóm cùng được dùng')
  for (let i = 0; i < 3 && !(await offer.count()); i++) {
    if (await page.getByRole('button', { name: 'Chơi lại' }).count()) await page.getByRole('button', { name: 'Chơi lại' }).click()
    await hunt(page, 120, i ? undefined : 'endless', offer)
  }
  check(await offer.isVisible(), 'qua ba đợt thì có ba món đồ để chọn')
  await page.waitForTimeout(700)
  await shot(page, 'gifts')
  const kept = page.getByRole('list', { name: 'Đồ đã nhặt' })
  await hunt(page, 24, undefined, kept)
  check(await kept.isVisible(), `hút được một món: ${await kept.getByRole('listitem').first().getAttribute('aria-label').catch(() => '')}`)
  await page.waitForTimeout(500)
  await shot(page, 'kept')
  await page.close()
}

async function two() {
  const host = await phone()
  await host.goto(`${BASE}/tools/games/ar/san-ma`)
  await host.evaluate(() => localStorage.clear())
  await host.reload()
  await host.getByLabel('Tên của bạn').fill('Tí')
  await host.getByRole('button', { name: 'Tạo phòng săn ma' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  const guest = await phone()
  await guest.goto(`${BASE}/tools/games/ar/san-ma?phong=${code}`)
  await guest.getByLabel('Tên của bạn').fill('Sửu')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  await host.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  await noSideScroll(guest, 'phòng săn ma')
  if (SHOTS) await guest.screenshot({ path: `${SHOTS}/phong.png`, fullPage: true })
  await enter(guest, 'Vào đêm')
  // Each stands on their own side of the sheet, and the host looks at the guest.
  await enter(host, /^Vào đêm/, [0.3, 1.35, 1.9])
  await guest.getByRole('group', { name: /đợt [1-9]/ }).waitFor()
  await guest.bringToFront()
  await hunt(guest, 60, 'guest-beam')
  const mine = await facts(guest)
  check(!mine || mine.score > 0, `khách hút được ma trên máy mình: ${JSON.stringify(mine)}`)
  await host.bringToFront()
  await host.waitForTimeout(800)
  const theirs = await facts(host)
  check((mine?.score ?? 1) <= (theirs?.score ?? 99), `hai máy cùng một bảng điểm: ${JSON.stringify(theirs)}`)
  await go(host, [0, 1.35, 1.9], [0, 1.25, 0], 1.5)
  await host.waitForTimeout(2200)
  await shot(host, 'friend')
  await host.getByRole('button', { name: 'Thoát' }).first().click()
  await host.getByRole('button', { name: 'Đóng phòng' }).click()
  await guest.getByText('Chủ phòng đã đóng phòng').first().waitFor()
  check(true, 'chủ phòng đóng phòng thì khách được báo')
}

// WHO=one, dai or two plays only that part.
const WHO = process.env.WHO ?? 'all'
try {
  if (WHO === 'one' || WHO === 'all') await one()
  if (WHO === 'dai' || WHO === 'all') await dai()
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
