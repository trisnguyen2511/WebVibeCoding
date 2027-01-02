// Two phones in one pretend room build the same house with the real motion-tracking engine: a host and an invited guest.
// Without Supabase they find each other over a BroadcastChannel, so they are two tabs of ONE browser; the blocks then
// travel over a real WebRTC connection between the two.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-together
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const SHOTS = process.env.SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const PAGE = `${BASE}/tools/games/ar/xay-nha`

const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', serviceWorkers: 'block' })
const file = (path, type) => ({ contentType: type, body: readFileSync(new URL(path, import.meta.url)) })
await ctx.route('**/__fake/room.js', (r) => r.fulfill(file('./ar-room.js', 'text/javascript')))
await ctx.route('**/__fake/three.*.js', (r) => r.fulfill(file(`../node_modules/three/build/${r.request().url().split('/').pop()}`, 'text/javascript')))
let n = 0
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }) }
const phones = []
async function open(who, url) {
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
/** Read from the menu, which shows what this phone believes. */
const count = async (page) => {
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  const text = await page.getByRole('dialog').getByText('mất bám').innerText()
  await page.getByRole('button', { name: 'Đóng', exact: true }).click()
  return Number(/(\d+)\s+khối/.exec(text)?.[1])
}
const press = async (page, name) => {
  await page.getByRole('button', { name }).dispatchEvent('pointerdown', { pointerId: 1 }).catch(() => undefined)
  await page.getByRole('button', { name }).dispatchEvent('pointerup', { pointerId: 1 })
}
const until = async (fn, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 300))) if (await fn()) return true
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
async function scan(page, side) {
  await page.locator('[data-phase="scan"]').waitFor()
  await page.getByText('Thấy tờ giấy rồi').waitFor()
  for (let i = 0; i < 5 && !(await page.locator('[data-phase="build"]').count()); i++) {
    await go(page, [0.3 * side, 0.8, 0.55 * side], [0, 0, 0], 7)
    await go(page, [-0.3 * side, 0.75, 0.6 * side], [0, 0, 0], 7)
  }
  await page.locator('[data-phase="build"]').waitFor()
}

try {
  const host = await open('chủ phòng', PAGE)
  await host.getByLabel('Tên của bạn').fill('Tí')
  await noSideScroll(host, 'trang đầu')
  await host.getByRole('button', { name: 'Tạo phòng xây chung' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  check(/^[A-Z2-9]{5}$/.test(code), `có mã phòng (${code})`)
  check(await until(() => host.evaluate(() => window.scrollY === 0)), 'tạo phòng xong thì mã phòng ở ngay đầu trang')

  const lost = await open('mã sai', `${PAGE}?phong=ZZZZZ`)
  await lost.getByLabel('Tên của bạn').fill('Lạc')
  await lost.getByRole('button', { name: 'Vào phòng' }).click()
  await lost.getByText('Chưa thấy phòng').waitFor()
  check(true, 'mã sai thì báo chưa thấy phòng')
  await lost.close()
  const guest = await open('khách', `${PAGE}?phong=${code}`)
  await shot(guest, 'invited')
  await guest.getByLabel('Tên của bạn').fill('Sửu')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  await guest.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  await host.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  check(true, 'hai máy thấy nhau trong phòng')
  await noSideScroll(host, 'phòng, máy chủ')
  await noSideScroll(guest, 'phòng, máy khách')
  await shot(host, 'room-host')
  await shot(guest, 'room-guest')

  await film(host)
  await host.getByRole('button', { name: '50 cm' }).click()
  await host.getByRole('button', { name: /nhà mẫu chưa nóc/ }).click()
  await guest.getByRole('button', { name: 'Vào xây cùng (94 khối)' }).waitFor()
  check(true, 'khách nhận nhà mẫu của chủ phòng')
  await scan(host, 1)
  await film(guest)
  await guest.getByRole('button', { name: /Vào xây cùng/ }).click()
  await scan(guest, -1)
  check(true, 'cả hai quét xong cùng một tờ giấy')

  // Face to face inside the house, a step from the sheet.
  await Promise.all([go(host, [0.1, 1.2, 1.0], [0, 0.9, -0.6], 7), go(guest, [-0.1, 1.2, -1.0], [0, 0.9, 0.6], 7)])
  await shot(host, 'host-sees-guest')
  await shot(guest, 'guest-sees-host')
  const before = await count(host)
  await press(guest, 'Đặt khối')
  check(await until(async () => (await count(host)) === before + 1), `khách đặt khối, máy chủ thấy (${before} → ${await count(host)})`)
  await press(host, 'Đặt khối')
  check(await until(async () => (await count(guest)) === before + 2), `chủ đặt khối, máy khách thấy (→ ${await count(guest)})`)
  await guest.getByRole('button', { name: 'Hoàn tác' }).click()
  check(await until(async () => (await count(host)) === before + 1), `khách hoàn tác khối của mình, khối của chủ còn nguyên (→ ${await count(host)})`)
  // A night together: the host's phone works it out, the guest throws light as well.
  await host.getByRole('button', { name: 'Canh đêm' }).click()
  await guest.getByTestId('foes').waitFor()
  check((await guest.getByRole('button', { name: 'Thôi canh' }).count()) === 0, 'chủ bắt đầu canh đêm thì khách cùng canh')
  const foes = async (page) => Number(/\d+/.exec(await page.getByTestId('foes').innerText())?.[0])
  const all = await foes(guest)
  for (let i = 0; i < 90 && (await foes(guest)) === all; i++) {
    for (const [x, y] of [[0.5, 0.45], [0.3, 0.4], [0.7, 0.4], [0.5, 0.35], [0.2, 0.5], [0.8, 0.5]]) await guest.mouse.click(390 * x, 844 * y)
    await guest.waitForTimeout(350)
  }
  check(all === 11 && (await until(async () => (await foes(host)) < all)), `khách xua quái, máy chủ cũng thấy bớt (${all} → ${await foes(host)})`)
  await shot(guest, 'night-guest')
  await shot(host, 'night-host')
  await host.getByRole('button', { name: 'Thôi canh' }).click()
  check(await until(async () => !(await guest.getByTestId('foes').count())), 'chủ thôi canh thì khách xây tiếp được')
  await shot(host, 'after')
  await guest.getByRole('button', { name: 'Tuỳ chọn' }).click()
  check((await guest.getByRole('button', { name: /Xoá hết/ }).count()) === 0, 'khách không xoá hết được')
  await shot(guest, 'guest-menu')
  await guest.getByRole('button', { name: 'Đóng', exact: true }).click()

  // A reload drops the guest back into the same room.
  await guest.reload()
  await guest.getByRole('button', { name: `Vào xây cùng (${before + 1} khối)` }).waitFor()
  check((await guest.getByRole('list', { name: 'Người trong phòng' }).getByRole('listitem').count()) === 2, 'khách tải lại trang vẫn về đúng phòng, không thành hai người')

  await host.getByRole('button', { name: 'Thoát' }).click()
  await host.getByRole('button', { name: 'Đóng phòng' }).click()
  await guest.getByText('Chủ phòng đã đóng phòng').waitFor()
  check(true, 'chủ phòng đóng thì khách được báo')
  await host.getByRole('button', { name: `Xây tiếp (${before + 1} khối)` }).waitFor()
  check(true, 'nhà chung còn trên máy chủ phòng')
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.split('\n')[0]}`)
  for (const [i, p] of phones.entries()) if (!p.isClosed()) await shot(p, `fail-${i}`)
} finally {
  await browser.close()
}

if (problems.length) {
  console.log(`\n${problems.length} lỗi:`)
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nỔn hết.')
