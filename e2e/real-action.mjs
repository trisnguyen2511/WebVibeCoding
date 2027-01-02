// A TV and two phones play the Real Action games. The phones are tabs of the same browser (without Supabase that is how
// they find each other); their motion sensor is replaced by an arm that goes round as fast as the test says.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots MODE=nhe npm run e2e:real-action     (MODE=manh: the finer picture)
// Takes a few minutes. PART=1 and PART=2 may run side by side: the first four games, and all the rest. PART=4 and PART=5: newer ones, PART=6 to PART=8: the team games. Only PART=3 plays a whole cup
// of two teams up to the certificate (four to six minutes).
import { mkdirSync } from 'node:fs'
import { chromium, devices } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const MODE = process.env.MODE ?? 'nhe'
const SHOTS = process.env.SHOTS
const PART = process.env.PART
const part = (n) => (PART ? PART === String(n) : n !== 3)
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const { viewport: _, ...pixel } = devices['Pixel 7']
const ctx = await browser.newContext({ ...pixel, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', serviceWorkers: 'block' })
let n = 0
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${MODE}-${PART ?? ''}${String(++n).padStart(2, '0')}-${name}.png` }) }

async function open(who, url, size) {
  const page = await ctx.newPage()
  if (size) await page.setViewportSize(size)
  page.setDefaultTimeout(25000)
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|503|supabase|turn|stun/i.test(m.text())) problems.push(`${who} console: ${m.text().slice(0, 300)}`) })
  await page.goto(url)
  return page
}
/** `window.__arm` turns a second, upright circles of 12 cm, and gravity; one hard push from `window.__hit` on; `window.__lean` degrees to the side; `window.__flat` lying in the hand, so many degrees off; pushing off from `window.__jump` on, then in the air. */
const arm = () => {
  window.__arm = 0
  window.__hit = -1e9
  window.__lean = 0
  window.__jump = -1e9
  let a = 0, last = performance.now()
  setInterval(() => {
    const now = performance.now(), w = window.__arm * 2 * Math.PI
    a += (w * (now - last)) / 1000
    last = now
    const pull = 0.12 * w * w, u = (now - window.__hit) / 260, hit = u > 0 && u < 1 ? 34 * Math.sin(u * Math.PI) : 0
    const jump = now - window.__jump
    if (jump < 430) { window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 0.4, y: jump < 170 ? 20 : 1.1, z: 0.6 }, interval: 16 })); return }
    if (window.__flat !== undefined) {
      const q = (window.__flat * Math.PI) / 180
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 9.8 * Math.sin(q), y: 0.1, z: 9.8 * Math.cos(q) + pull * Math.sin(a) }, interval: 16 }))
      return
    }
    if (window.__up !== undefined) { const q = (window.__up * Math.PI) / 180; window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 0.1, y: 9.8 * Math.sin(q), z: 9.8 * Math.cos(q) }, interval: 16 })); return }
    const lean = (window.__lean * Math.PI) / 180, up = Math.cos(lean)
    window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 0.1 + 9.76 * Math.sin(lean), y: 7 * up + hit - pull * Math.sin(a), z: 6.8 * up - pull * Math.cos(a) }, interval: 16 }))
  }, 16)
}
const turn = (page, rate) => page.evaluate((r) => { window.__arm = r }, rate)

try {
  const tv = await open('TV', `${BASE}/tv`, { width: 1920, height: 1080 })
  check(tv.url().endsWith('/tools/games/real-action/tv'), '/tv dẫn tới trang TV')
  await shot(tv, 'tv-chon-may')
  await tv.getByRole('button', { name: MODE === 'nhe' ? /Máy nhẹ/ : /Máy mạnh/ }).first().click()
  const code = (await tv.getByTestId('room-code').innerText()).trim()
  check(/^[A-Z2-9]{4}$/.test(code), `mã phòng ${code}`)

  const phones = []
  for (const name of ['Tí', 'Sửu']) {
    const page = await open(name, `${BASE}/tools/games/real-action/tay-cam?phong=${code}`)
    await page.addInitScript(arm)
    await page.evaluate(() => localStorage.removeItem('wv-real-action-me'))
    await page.reload()
    await page.getByLabel('Tên của bạn').fill(name)
    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Tiếp tục' }).click()])
    if (!phones.length) await shot(page, 'dt-vao-choi')
    await page.getByRole('button', { name: 'Vào chơi' }).click()
    await page.getByText(phones.length ? 'Chờ Tí chọn game' : 'Bạn chọn game nhé').waitFor()
    phones.push(page)
  }
  const [a, b] = phones
  await tv.waitForTimeout(1500)
  check(await tv.getByTestId('tv').getAttribute('data-mode') === MODE, `TV đang chạy bản ${MODE}`)
  await shot(tv, 'tv-phong-cho')
  await shot(a, 'dt-chon-game')
  for (const [page, who] of [[a, 'điện thoại'], [tv, 'TV']]) check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${who}: không tràn ngang`)

  if (part(1)) {
    const feel = a.getByRole('region', { name: 'Thử tay cầm' })
    await feel.getByRole('button').click()
    await a.evaluate(() => { window.__lean = 40; window.__jump = performance.now() })
    await feel.getByText('Đang nghiêng trái').waitFor()
    await feel.scrollIntoViewIfNeeded()
    await shot(a, 'dt-thu-tay-cam')
    check(/1\s*Nhảy/.test(await feel.innerText()), 'thử tay cầm thấy cú nhảy')
    await a.evaluate(() => { window.__lean = 0 })
    await feel.getByRole('button').click()
  }
  const pick = async (game, size) => {
    const card = a.getByRole('region', { name: game }), head = card.getByRole('button', { name: game })
    if (await head.getAttribute('aria-expanded') !== 'true') await head.click()
    await card.getByRole('button', { name: size }).click()
  }
  const swing = async (page) => { await page.evaluate(() => { window.__hit = performance.now() }); await page.waitForTimeout(800) }
  if (part(1)) {
    console.log('Quấn Giấy')
    await pick('Quấn Giấy', 'Cuộn nhỏ')
    await a.getByText('Xoay tay thử 3 vòng').waitFor()
    await tv.waitForTimeout(700)
    await shot(tv, 'tv-thu-dong-tac')
    await shot(a, 'dt-thu-dong-tac')
    await turn(a, 2.5)
    await a.getByText('Chuẩn rồi!').waitFor()
    await turn(b, 2.5)
    await b.getByText('Chuẩn bị…').waitFor()
    await turn(a, 3); await turn(b, 2.2)
    await a.getByText('XOAY!').waitFor()
    const began = Date.now()
    await tv.waitForTimeout(1800)
    await shot(tv, 'tv-dang-quan')
    await shot(a, 'dt-dang-quan')
    await a.getByText('Hết giấy rồi!').waitFor()
    const took = (Date.now() - began) / 1000
    check(took > 4.2 && took < 7.5, `15 vòng, 3 vòng mỗi giây: xong sau ${took.toFixed(1)} giây`)
    await shot(tv, 'tv-gan-het')
    await a.getByText('Nhìn lên TV!').waitFor()
    await turn(a, 0); await turn(b, 0)
    await tv.waitForTimeout(3300)
    await shot(tv, 'tv-do-giay')
    await tv.waitForTimeout(2500)
    await shot(tv, 'tv-xep-hang')
    await a.getByText('Bạn thắng!').waitFor()
    await b.getByText('Hạng 2').waitFor()
    await tv.waitForTimeout(700)
    await shot(tv, 'tv-bang-diem')
    await shot(a, 'dt-ket-qua')

    console.log('Đếm Chim')
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await pick('Đếm Chim', 'Dễ')
    await a.getByText('Bấm nút +1 ba lần').waitFor()
    await tv.waitForTimeout(500)
    await shot(tv, 'tv-thu-nut')
    const tap = async (page, times) => {
      const plus = page.getByRole('button', { name: '+1' })
      for (let i = 0; i < times; i++) await plus.dispatchEvent('pointerdown', { button: 0 })
      await page.getByRole('button', { name: 'Xong', exact: true }).dispatchEvent('pointerdown', { button: 0 })
    }
    for (const p of phones) { await tap(p, 3); await p.getByText(/Xong, nhìn lên TV!|chuẩn bị|Đếm trên TV/).waitFor() }
    for (let r = 0; r < 5; r++) {
      for (const p of phones) await p.getByText('Đếm trên TV').waitFor()
      await tv.waitForTimeout(600)
      await shot(tv, `tv-chim-${r + 1}`)
      if (r === 0) await shot(a, 'dt-dem')
      await tap(a, 4)
      await tap(b, 5)
      await a.getByText('Nhìn lên TV!').waitFor()
      if (r === 1 || r === 4) { await tv.waitForTimeout(r === 4 ? 4300 : 2600); await shot(tv, `tv-dap-an-${r + 1}`) }
    }
    await a.getByRole('button', { name: 'Chơi lại' }).waitFor()
    await tv.waitForTimeout(700)
    await shot(tv, 'tv-bang-diem-2')

    console.log('Đèn Xanh Đèn Đỏ')
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await a.getByRole('button', { name: /Nhân vật/ }).click()
    await a.getByRole('radio', { name: /Khỉ/ }).click()
    await a.getByRole('radio', { name: /Khỉ/, checked: true }).waitFor()
    check(await a.getByRole('radio', { name: /Sửu/ }).isDisabled(), 'nhân vật của người khác không chọn được')
    await shot(a, 'dt-doi-nhan-vat')
    await pick('Đèn Xanh Đèn Đỏ', 'Sân ngắn')
    await a.getByText('Chạy tại chỗ thử 6 bước').waitFor()
    await tv.waitForTimeout(500)
    await shot(tv, 'tv-thu-chay')
    for (const p of phones) await turn(p, 2.5)
    for (const p of phones) await p.getByText('Chuẩn bị…').waitFor()
    // One stops when it has to, the other just goes on.
    await a.evaluate(() => { window.__legs = setInterval(() => { window.__arm = /CHẠY!/.test(document.body.innerText) ? 2.5 : 0 }, 60) })
    await b.getByText(/Bị bắt/).waitFor()
    await shot(b, 'dt-bi-bat')
    await shot(tv, 'tv-bi-bat')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 60000 })
    await turn(b, 0)
    await tv.waitForTimeout(1600)
    await shot(tv, 'tv-ve-dich')
    await a.getByText('không bị bắt lần nào').waitFor()
    await b.getByText(/bị bắt \d+ lần/).waitFor()

    console.log('Đập Niêu')
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await pick('Đập Niêu', 'Chỉ có niêu')
    await a.getByText('Vung tay thử 2 lần').waitFor()
    await shot(tv, 'tv-thu-dap')
    await shot(a, 'dt-thu-dap')
    await swing(a); await swing(a)
    await a.getByText(/Chuẩn rồi!|chuẩn bị|chờ niêu/).first().waitFor()
    // Bi has no sensor today and taps.
    await b.getByRole('button', { name: 'Không nhận? Chạm màn hình' }).click()
    for (let i = 0; i < 2; i++) { await b.getByRole('button', { name: 'ĐẬP!' }).click(); await b.waitForTimeout(250) }
    await a.getByText('Nhìn TV, chờ niêu').waitFor({ timeout: 15000 })
    await shot(a, 'dt-cho-nieu')
    // An swings at once, far too early; Bi falls asleep.
    await swing(a)
    await a.getByText('Sớm quá!').waitFor()
    await shot(tv, 'tv-dap-som')
    await b.getByText('Hiệp 2, chuẩn bị…').waitFor({ timeout: 20000 })
    for (let i = 2; i <= 5; i++) {
      await b.getByText('Nhìn TV, chờ niêu').waitFor({ timeout: 20000 })
      if (i === 2) { await b.getByRole('button', { name: 'ĐẬP!' }).click(); await b.getByText('Sớm quá!').waitFor() }
      if (i === 3) await shot(tv, 'tv-cho-nieu')
      if (i < 5) await b.getByText(`Hiệp ${i + 1}, chuẩn bị…`).waitFor({ timeout: 20000 })
      else await shot(tv, 'tv-dap-cuoi')
    }
    await a.getByRole('button', { name: 'Chơi lại' }).waitFor({ timeout: 20000 })
    await shot(tv, 'tv-dap-bang')

    await a.getByRole('button', { name: 'Đổi game' }).click()
    await a.evaluate(() => clearInterval(window.__legs))

    console.log('Nhảy Dây')
    await turn(a, 0)
    await pick('Nhảy Dây', '24 vòng')
    await a.getByText('Nhảy thử 2 cái').waitFor()
    await shot(a, 'dt-thu-nhay')
    await shot(tv, 'tv-thu-nhay')
    for (let i = 0; i < 2; i++) { await a.evaluate(() => { window.__jump = performance.now() }); await a.waitForTimeout(900) }
    await a.getByText('Chuẩn rồi!').waitFor()
    for (let i = 0; i < 2; i++) { await b.getByRole('button', { name: 'NHẢY!' }).dispatchEvent('pointerdown', { button: 0 }); await b.waitForTimeout(250) }
    await a.getByText('Nhìn dây mà nhảy!').waitFor({ timeout: 15000 })
    // An jumps on and on, Bi stands there.
    await a.evaluate(() => { window.__skip = setInterval(() => { window.__jump = performance.now() }, 620) })
    await b.getByText('Vấp rồi!').waitFor({ timeout: 8000 })
    await shot(b, 'dt-vap')
    await shot(tv, 'tv-nhay-day')
    await tv.waitForTimeout(6300)
    await shot(tv, 'tv-nhay-day-2')
    await a.getByText('Bạn thắng!').waitFor({ timeout: 45000 })
    await a.evaluate(() => clearInterval(window.__skip))
    check(/vấp 24 lần/.test(await b.getByTestId('total').innerText()), 'đứng yên thì vòng nào cũng vấp')
    await shot(tv, 'tv-nhay-day-bang')
    await a.getByRole('button', { name: 'Đổi game' }).click()
  }
  if (part(2)) {
    console.log('Câu Cá')
    await pick('Câu Cá', '3 con')
    await a.getByText('Giật cần thử một cái').waitFor()
    await shot(a, 'dt-thu-cau')
    await swing(a)
    await a.getByText('Giờ xoay tay 3 vòng').waitFor()
    await turn(a, 2.5)
    await a.getByText('Chuẩn rồi!').waitFor()
    await turn(a, 0)
    await shot(tv, 'tv-thu-cau')
    // Bi plays by touch; once chosen, the phone remembers it.
    if (PART) await b.getByRole('button', { name: 'Không nhận? Chạm màn hình' }).click()
    await b.getByRole('button', { name: 'GIẬT!' }).dispatchEvent('pointerdown', { button: 0 })
    await b.getByText('Giờ vuốt tròn 3 vòng').waitFor()
    const wheel = await b.getByTestId('wheel').boundingBox()
    for (let i = 0; i <= 80; i++) { const at = (i / 20) * 2 * Math.PI, x = wheel.x + 150 + Math.cos(at) * 100, y = wheel.y + 150 + Math.sin(at) * 100; await b.mouse.move(x, y); if (!i) await b.mouse.down() }
    await b.mouse.up()
    // An strikes when the phone says so and winds while there is a fish; Bi strikes at once and frightens them.
    await a.evaluate(() => { let bit = false; window.__fish = setInterval(() => {
      const words = document.querySelector('[role=status]')?.textContent ?? '', bite = words === 'GIẬT!'
      if (bite && !bit) window.__hit = performance.now() + 200
      bit = bite
      window.__arm = words === 'QUAY DÂY!' ? 2.5 : 0
    }, 50) })
    await a.getByText('Đợi cá cắn…').waitFor({ timeout: 15000 })
    await b.waitForTimeout(800)
    await b.getByRole('button', { name: 'GIẬT!' }).dispatchEvent('pointerdown', { button: 0 })
    await b.getByText('Sớm quá!').waitFor()
    await a.getByText('QUAY DÂY!').waitFor()
    await shot(a, 'dt-quay-day')
    await shot(tv, 'tv-quay-day')
    await a.getByText('Được cá rồi!').waitFor()
    await shot(tv, 'tv-duoc-ca')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 70000 })
    await tv.waitForTimeout(1700)
    await shot(tv, 'tv-du-ca')
    await a.getByText('Bạn thắng!').waitFor()

    console.log('Rót Trà')
    await a.evaluate(() => clearInterval(window.__fish))
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await pick('Rót Trà', '3 ly')
    await a.getByText('Nghiêng máy rót thử').waitFor()
    await a.evaluate(() => { window.__lean = 70 })
    await a.getByText('Giờ dựng thẳng lại').waitFor()
    await shot(a, 'dt-thu-rot')
    await shot(tv, 'tv-thu-rot')
    await a.evaluate(() => { window.__lean = 0 })
    await a.getByText('Chuẩn rồi!').waitFor()
    const pot = b.getByRole('button', { name: 'RÓT!' })
    await pot.hover()
    await b.mouse.down()
    await b.getByText('Giờ thả tay ra').waitFor()
    await b.mouse.up()
    // An pours about two thirds of a glass each time, Bi hardly anything.
    await a.evaluate(() => { setInterval(() => {
      const words = document.querySelector('[role=status]')?.textContent ?? ''
      if (words === 'Nghiêng để rót' && !window.__lean) { window.__lean = 70; setTimeout(() => { window.__lean = 0 }, 3000) }
    }, 50) })
    for (let n = 1; n <= 3; n++) {
      await b.getByText('Giữ nút để rót').waitFor({ timeout: 20000 })
      await pot.hover()
      await b.mouse.down()
      await b.waitForTimeout(1500)
      if (n === 1) { await shot(a, 'dt-rot'); await shot(b, 'dt-rot-cham'); await shot(tv, 'tv-rot') }
      await b.mouse.up()
      await a.getByText('Nhìn lên TV!').waitFor()
      await tv.waitForTimeout(1500)
      if (n === 1) await shot(tv, 'tv-lech')
    }
    await a.getByText('Bạn thắng!').waitFor({ timeout: 15000 })
    check(/^lệch \d+ ml$/.test(await a.getByTestId('total').innerText()), 'điểm tính bằng ml')
    await shot(a, 'dt-rot-bang')
    await shot(tv, 'tv-rot-bang')

    console.log('Hứng Quả')
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await pick('Hứng Quả', 'Mưa quả')
    await a.getByText('Nghiêng máy sang trái').waitFor()
    // Positive is the left edge down.
    await a.evaluate(() => { window.__lean = 30 })
    await a.getByText('Giờ nghiêng sang phải').waitFor()
    await shot(a, 'dt-thu-nghieng')
    await shot(tv, 'tv-thu-nghieng')
    await a.evaluate(() => { window.__lean = -30 })
    await a.getByText('Chuẩn rồi!').waitFor()
    await a.evaluate(() => { window.__lean = 0 })
    const rail = await b.getByTestId('rail').boundingBox()
    const drag = (q) => b.mouse.move(rail.x + rail.width * q, rail.y + rail.height / 2, { steps: 4 })
    await drag(0.5); await b.mouse.down(); await drag(0.05); await b.waitForTimeout(250); await drag(0.95); await b.waitForTimeout(250); await drag(0.5); await b.mouse.up()
    await a.getByText('Nghiêng theo quả!').waitFor({ timeout: 15000 })
    // An runs to and fro, Bi stays where the finger left the basket.
    await a.evaluate(() => { window.__run = setInterval(() => { window.__lean = 25 * Math.sin(performance.now() / 500) }, 30) })
    await tv.waitForTimeout(9000)
    await shot(a, 'dt-hung')
    await shot(b, 'dt-hung-cham')
    await shot(tv, 'tv-hung')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 45000 })
    await a.evaluate(() => { clearInterval(window.__run); window.__lean = 0 })
    await tv.waitForTimeout(1700)
    await shot(tv, 'tv-het-qua')
    check(/rớt/.test(await a.getByTestId('total').innerText()), 'điểm tính bằng số quả rớt')

    console.log('Bưng Phở')
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await pick('Bưng Phở', 'Tô vơi')
    await a.getByText('Để máy phẳng, bước 6 bước').waitFor()
    await a.evaluate(() => { window.__flat = 3; window.__arm = 1.6 })
    await shot(a, 'dt-thu-bung')
    await a.getByText('Chuẩn rồi!').waitFor()
    for (let i = 0; i < 7; i++) { await b.getByRole('button', { name: 'BƯỚC!' }).click({ timeout: 2000 }).catch(() => undefined); await b.waitForTimeout(150) }
    await a.getByText('Bưng đi!').waitFor({ timeout: 15000 })
    await tv.waitForTimeout(2000)
    await shot(tv, 'tv-bung')
    await shot(a, 'dt-bung')
    await a.evaluate(() => { window.__flat = 50 })
    await a.getByText('Đổ rồi! Để máy phẳng lại').waitFor()
    await shot(a, 'dt-do')
    await tv.waitForTimeout(300)
    await shot(tv, 'tv-do')
    await a.evaluate(() => { window.__flat = 3 })
    await a.getByText('Bưng đi!').waitFor()
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 40000 })
    await a.evaluate(() => { window.__flat = undefined; window.__arm = 0 })
    await tv.waitForTimeout(1600)
    await shot(tv, 'tv-bung-toi')
    await a.getByText('đổ 1 tô').waitFor()

    console.log('Mochi Bảo')
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await pick('Mochi Bảo', 'Từ từ')
    await a.getByText('Thử: nghiêng trái').waitFor()
    await shot(a, 'dt-thu-bao')
    await a.evaluate(() => { window.__lean = 60 })
    await a.getByText('Thử: nghiêng phải').waitFor()
    await a.evaluate(() => { window.__lean = -60 })
    await a.getByText('Thử: nằm phẳng').waitFor()
    await a.evaluate(() => { window.__lean = 0; window.__flat = 4 })
    await a.getByText('Thử: vung tay').waitFor()
    await shot(tv, 'tv-thu-bao')
    await a.evaluate(() => { window.__flat = undefined })
    await a.waitForTimeout(500)
    await swing(a)
    await a.getByText('Chuẩn rồi!').waitFor()
    for (const name of ['Nghiêng trái', 'Nghiêng phải', 'Nằm phẳng', 'Vung tay']) { await b.getByRole('button', { name, exact: true }).dispatchEvent('pointerdown', { button: 0 }); await b.waitForTimeout(450) }
    await a.getByText('Nhìn TV!').waitFor({ timeout: 15000 })
    // An does everything one after another, so gets all the orders and falls for all the traps; Bi sleeps.
    await a.evaluate(() => {
      window.__heard = new Set()
      let n = 0
      window.__all = setInterval(() => { const q = n++ % 8; window.__lean = q === 0 ? 60 : q === 2 ? -60 : 0; window.__flat = q === 4 ? 4 : undefined; if (q === 6) window.__hit = performance.now() }, 300)
      window.__ear = setInterval(() => window.__heard.add(document.querySelector('[role=status]')?.textContent), 50)
    })
    await b.getByText('Chậm quá!').waitFor({ timeout: 8000 })
    await shot(b, 'dt-bao-cham')
    await shot(tv, 'tv-bao')
    await a.getByText('Bị lừa rồi!').waitFor({ timeout: 25000 })
    await shot(a, 'dt-bi-lua')
    await shot(tv, 'tv-bi-lua')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 45000 })
    const heard = await a.evaluate(() => { clearInterval(window.__all); clearInterval(window.__ear); window.__lean = 0; window.__flat = undefined; return [...window.__heard] })
    check(heard.includes('Nhanh lắm!'), 'làm đúng lệnh được tính')
    await tv.waitForTimeout(1600)
    await shot(tv, 'tv-bao-xong')
    // Falling for every trap costs as much as sleeping: either of them may win.
    await a.getByText(/^(Bạn thắng!|Hoà nhau!|Hạng 2)$/).waitFor()

    console.log('Kéo Co')
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await pick('Kéo Co', 'Nhịp chậm')
    await a.getByText('Giật tay thử 2 cái').waitFor()
    await swing(a)
    await swing(a)
    await a.getByText('Chuẩn rồi!').waitFor()
    const dong = () => b.getByRole('button', { name: 'DÔ!' }).dispatchEvent('pointerdown', { button: 0 })
    await dong(); await b.waitForTimeout(500); await dong()
    // An pulls whenever the phone hums the beat; Bi only holds on.
    await a.evaluate(() => { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { if (p === 30) window.__hit = performance.now(); return true } }) })
    await a.getByText(/^Bạn kéo về bên/).waitFor({ timeout: 15000 })
    // A touch does not stop the game, holding would.
    await a.getByRole('button', { name: 'Giữ để dừng' }).click()
    await a.getByText('Chuẩn!', { exact: true }).waitFor({ timeout: 15000 })
    await shot(a, 'dt-keo')
    await shot(b, 'dt-keo-cham')
    await shot(tv, 'tv-keo')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 30000 })
    await tv.waitForTimeout(1900)
    await shot(tv, 'tv-nga')
    await a.getByText('Bạn thắng!').waitFor()
    await b.getByRole('button', { name: 'Rời phòng' }).click()
    await b.getByRole('button', { name: 'Vào chơi' }).waitFor()
    await a.reload()
    await a.getByRole('button', { name: 'Vào chơi' }).click()
    await a.getByRole('button', { name: 'Chơi lại' }).waitFor()
    check(!(await a.getByText('0 điểm cả buổi', { exact: true }).count()), 'tải lại trang vẫn còn ghế và điểm')
    await tv.reload()
    await tv.getByRole('button', { name: MODE === 'nhe' ? /Máy nhẹ/ : /Máy mạnh/ }).first().click()
    await tv.getByTestId('room-code').filter({ hasText: /^[A-Z2-9]{4}$/ }).waitFor()
    check((await tv.getByTestId('room-code').innerText()).trim() === code, 'TV tải lại vẫn đúng phòng')
    await a.getByText('Bạn chọn game nhé').waitFor()
    check(true, 'điện thoại tự nối lại với TV')

    console.log('Giải đấu với bạn máy')
    await a.getByRole('button', { name: /^Bạn máy/ }).click()
    await a.getByRole('button', { name: 'Thêm bạn máy' }).click()
    await a.getByRole('group', { name: 'Bạn máy' }).getByText('1', { exact: true }).waitFor()
    await a.getByRole('button', { name: 'Thêm bạn máy' }).click()
    await a.getByRole('group', { name: 'Bạn máy' }).getByText('2', { exact: true }).waitFor()
    await shot(a, 'dt-ban-may')
    await shot(tv, 'tv-ban-may')
    await a.getByRole('region', { name: 'Giải đấu' }).getByRole('button', { name: 'Giải đấu' }).click()
    await a.getByRole('checkbox', { name: /Chia 2 đội/ }).check()
    await shot(a, 'dt-giai-dau')
    await pick('Giải đấu', 'Dễ')
    await a.getByText(/^cùng đội/).waitFor()
    await shot(a, 'dt-cung-doi')
    await a.getByText('Bạn chọn game nhé').waitFor({ state: 'hidden' })
    await tv.waitForTimeout(1500)
    await shot(tv, 'tv-giai-dau')
    await a.getByRole('button', { name: 'Giữ để dừng' }).click({ delay: 1300 })
    await a.getByText('Bạn chọn game nhé').waitFor()
    await a.getByRole('button', { name: 'Nhảy trên TV' }).click()
    await tv.waitForTimeout(150)
    await shot(tv, 'tv-nhay')
    check(true, 'giữ nút thì dừng được giải')
    await a.getByRole('button', { name: /^Chế độ bé/ }).click()
    await a.getByRole('switch', { name: /Chế độ bé/ }).click()
    await a.getByRole('switch', { name: /Chế độ bé/, checked: true }).waitFor()
    await shot(a, 'dt-che-do-be')
    await tv.waitForTimeout(400)
    await shot(tv, 'tv-che-do-be')
    const rope = a.getByRole('region', { name: 'Kéo Co' })
    await rope.getByRole('button', { name: 'Kéo Co' }).click()
    await rope.getByText(/\d giây/).first().waitFor()
    await rope.scrollIntoViewIfNeeded()
    await shot(a, 'dt-ky-luc')
    check(true, 'danh sách game có kỷ lục')
    await a.getByRole('button', { name: 'Chọn đại một game' }).click()
    await a.getByRole('button', { name: 'Giữ để dừng' }).waitFor()
    check(true, 'chọn đại thì game bắt đầu')
  }
  if (part(4)) {
    console.log('Đi Dây')
    await pick('Đi Dây', 'Gió nhẹ')
    await a.getByText('Nghiêng máy sang trái').waitFor()
    await shot(a, 'dt-thu-day')
    await shot(tv, 'tv-thu-day')
    await a.evaluate(() => { window.__lean = 40 })
    await a.getByText('Giờ nghiêng sang phải').waitFor()
    await a.evaluate(() => { window.__lean = -40 })
    await a.getByText('Chuẩn rồi!').waitFor()
    await a.evaluate(() => { window.__lean = 0 })
    if (PART) await b.getByRole('button', { name: 'Không nhận? Dùng ngón tay' }).click()
    for (const name of ['Trái', 'Phải']) { await b.getByRole('button', { name, exact: true }).dispatchEvent('pointerdown', { button: 0, pointerId: 1 }).catch(() => undefined); await b.waitForTimeout(500) }
    await a.getByText('Giữ thăng bằng!').waitFor({ timeout: 15000 })
    // An does what the phone says; Bi has fallen asleep with a thumb on "Phải".
    await a.evaluate(() => { window.__hold = setInterval(() => { const t = document.querySelector('[role=status]')?.textContent; window.__lean = t === 'Nghiêng trái!' ? 32 : t === 'Nghiêng phải!' ? -32 : 0 }, 60) })
    await b.getByText('Trượt chân!').waitFor({ timeout: 15000 })
    await shot(b, 'dt-truot')
    await shot(tv, 'tv-di-day')
    await tv.waitForTimeout(4000)
    await shot(a, 'dt-di-day')
    await shot(tv, 'tv-di-day-2')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 75000 })
    await a.evaluate(() => { clearInterval(window.__hold); window.__lean = 0 })
    await tv.waitForTimeout(1500)
    await shot(tv, 'tv-qua-day')
    await a.getByText('Bạn thắng!').waitFor()
    await shot(a, 'dt-qua-day')
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Bơm Bóng')
    await pick('Bơm Bóng', '3 quả')
    await a.getByText('Lắc máy bơm thử 6 cái').waitFor()
    await shot(a, 'dt-thu-bom')
    await shot(tv, 'tv-thu-bom')
    await turn(a, 2)
    await a.getByText('Chuẩn rồi!').waitFor()
    await turn(a, 0)
    for (let i = 0; i < 6; i++) { await b.getByRole('button', { name: 'BƠM!' }).dispatchEvent('pointerdown', { button: 0 }); await b.waitForTimeout(150) }
    // An pumps until it trembles; Bi never stops.
    await a.evaluate(() => { window.__pump = setInterval(() => { window.__arm = document.querySelector('[role=status]')?.textContent === 'Bơm đi!' ? 2 : 0 }, 40) })
    await b.evaluate(() => { window.__tap = setInterval(() => { const go = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('BƠM!')); go?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })) }, 170) })
    await b.getByText('BÙM! Nổ rồi!').waitFor({ timeout: 30000 })
    await shot(b, 'dt-no')
    await shot(tv, 'tv-no')
    await a.getByText('Nhìn lên TV!').waitFor()
    await tv.waitForTimeout(1400)
    await shot(tv, 'tv-bong')
    await a.getByText('Bạn thắng!').waitFor({ timeout: 75000 })
    await a.evaluate(() => clearInterval(window.__pump))
    await b.evaluate(() => clearInterval(window.__tap))
    check(/thiếu 180 cm/.test(await b.getByTestId('total').innerText()), 'nổ cả ba quả thì thiếu 180 cm')
    await shot(tv, 'tv-bong-bang')
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Chuyền Bom')
    await pick('Chuyền Bom', '4 quả')
    await a.getByText('Lắc máy thử 6 cái').waitFor()
    await shot(a, 'dt-thu-bom-no')
    await turn(a, 2)
    await a.getByText('Chuẩn rồi!').waitFor()
    await turn(a, 0)
    for (let i = 0; i < 6; i++) { await b.getByRole('button', { name: 'LẮC!' }).dispatchEvent('pointerdown', { button: 0 }); await b.waitForTimeout(150) }
    // An shakes whenever it sticks to them; Bi never does.
    await a.evaluate(() => { window.__shake = setInterval(() => { window.__arm = document.querySelector('[role=status]')?.textContent === 'LẮC MẠNH!' ? 3 : 0 }, 40) })
    await b.getByText('LẮC MẠNH!').waitFor({ timeout: 30000 })
    await shot(b, 'dt-co-bom')
    await shot(tv, 'tv-bom')
    await a.getByText('Chờ quả tiếp…').waitFor({ timeout: 30000 })
    await shot(tv, 'tv-bom-no')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 100000 })
    await a.evaluate(() => clearInterval(window.__shake))
    await tv.waitForTimeout(1500)
    await shot(tv, 'tv-het-bom')
    await a.getByText('Bạn thắng!').waitFor()
    check(/nổ 4 lần/.test(await b.getByTestId('total').innerText()), 'không lắc thì cả bốn quả nổ trên tay')
    check(/không dính quả nào/.test(await a.getByTestId('total').innerText()), 'lắc nhanh thì bom văng đi hết')
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Gõ Trống')
    await a.getByRole('button', { name: 'Khéo tay' }).click()
    check(!(await a.getByRole('region', { name: 'Gõ Trống' }).count()) && await a.getByRole('region', { name: 'Rót Trà' }).count() === 1, 'lọc được game theo loại')
    await shot(a, 'dt-loai-game')
    await a.getByRole('button', { name: 'Tất cả' }).click()
    await pick('Gõ Trống', 'Chậm rãi')
    await a.getByText('Vung tay gõ thử 2 cái').waitFor()
    await shot(a, 'dt-thu-trong')
    await swing(a)
    await swing(a)
    await a.getByText('Chuẩn rồi!').waitFor()
    for (let i = 0; i < 2; i++) { await b.getByRole('button', { name: 'TÙNG!' }).dispatchEvent('pointerdown', { button: 0 }); await b.waitForTimeout(500) }
    await a.getByText('Nhìn lên TV…').waitFor()
    // An waves every other beat of a slow song, Bi touches nothing.
    await a.evaluate(() => { window.__wave = setInterval(() => { window.__hit = performance.now() }, 1440) })
    await tv.waitForTimeout(9000)
    await shot(a, 'dt-trong')
    await shot(tv, 'tv-trong')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 60000 })
    await a.evaluate(() => clearInterval(window.__wave))
    await tv.waitForTimeout(1500)
    await shot(tv, 'tv-trong-xong')
    check(/đúng 0%/.test(await b.getByTestId('total').innerText()), 'không gõ thì đúng 0%')
    await shot(a, 'dt-trong-xong')
    await a.getByRole('button', { name: 'Đổi game' }).click()

  }
  if (part(5)) {
    console.log('Nhớ Điệu')
    await pick('Nhớ Điệu', '3 lượt')
    if (PART) await b.getByRole('button', { name: 'Không nhận? Chạm màn hình' }).click()
    for (const [words, set] of [['Thử: nghiêng trái', { lean: 40 }], ['Thử: nghiêng phải', { lean: -40 }], ['Thử: nằm phẳng', { lean: 0, flat: 4 }], ['Thử: vung tay', { lean: 0, hit: true }]]) {
      await a.getByText(words).waitFor()
      if (set.hit) { await a.evaluate(() => { window.__flat = undefined; window.__lean = 0 }); await a.waitForTimeout(900); await swing(a) }
      else await a.evaluate(({ lean, flat }) => { window.__lean = lean; window.__flat = flat }, set)
    }
    await a.getByText('Chuẩn rồi!').waitFor()
    const four = ['Nghiêng trái', 'Nghiêng phải', 'Nằm phẳng', 'Vung tay'], press = async (name) => { await b.getByRole('button', { name, exact: true }).dispatchEvent('pointerdown', { button: 0 }); await b.waitForTimeout(700) }
    for (const name of four) await press(name)
    await b.getByText('Nhìn và nhớ!').waitFor({ timeout: 15000 })
    await tv.waitForTimeout(1800)
    await shot(tv, 'tv-dieu')
    // Bi tries all the buttons in turn until it fits; An has forgotten everything.
    await b.getByText('Tới bạn!').waitFor({ timeout: 15000 })
    await shot(b, 'dt-dieu')
    for (let i = 0; i < 20 && !(await b.getByText('Xong, nhớ giỏi quá!').count()); i++) await press(four[i % 4]).catch(() => undefined)
    check(await b.getByText('Xong, nhớ giỏi quá!').count() === 1, 'làm đủ động tác thì xong lượt')
    await a.getByText('Nhìn lên TV!').waitFor({ timeout: 30000 })
    await tv.waitForTimeout(1000)
    await shot(tv, 'tv-dieu-xong')
    await b.getByText('Bạn thắng!').waitFor({ timeout: 90000 })
    await a.getByRole('button', { name: 'Game khác bất kỳ' }).click()
    await a.getByText('Bạn thắng!').waitFor({ state: 'hidden' })
    await a.getByRole('button', { name: 'Giữ để dừng' }).click({ delay: 1300 })
    await a.getByText('Bạn chọn game nhé').waitFor()
    check(true, 'một nút là sang game khác')

    console.log('Ném Vòng')
    await pick('Ném Vòng', 'Vịt thong thả')
    await a.getByText('Nghiêng để ngắm, vung thử 2 cái').waitFor()
    await shot(a, 'dt-thu-vong')
    await a.evaluate(() => { window.__lean = 12 })
    await tv.waitForTimeout(900)
    await shot(tv, 'tv-thu-vong')
    for (let i = 0; i < 2; i++) { await swing(a); await a.waitForTimeout(900) }
    await a.getByText('Chuẩn rồi!').waitFor()
    const toss = async (x) => { const box = await b.getByTestId('toss').boundingBox(); await b.getByTestId('toss').dispatchEvent('pointerdown', { button: 0, pointerId: 1, clientX: box.x + box.width * x, clientY: box.y + 20 }) }
    for (const x of [0.3, 0.7]) { await toss(x).catch(() => undefined); await b.waitForTimeout(400) }
    await a.getByText('Ngắm rồi ném!').waitFor({ timeout: 15000 })
    // An throws into the middle again and again: some duck is always about to come by. Bi throws twice, to the edge.
    await a.evaluate(() => { window.__lean = 0 })
    for (const x of [0.1, 0.12]) { await toss(x); await b.waitForTimeout(1000) }
    await b.getByText(/Trượt mất!|Trúng rồi!/).waitFor()
    await shot(b, 'dt-vong')
    // Enough ducks end the game before the last throw: the count is read while it is on the screen.
    let hits = 0
    const won = a.getByText('Bạn thắng!')
    for (let i = 0; i < 20 && !(await won.count()); i++) {
      await swing(a); await a.waitForTimeout(950)
      if (i === 12) await shot(tv, 'tv-vong')
      hits = parseInt(await a.getByTestId('hits').innerText({ timeout: 300 }).catch(() => String(hits)), 10)
    }
    check(hits >= 3, 'ném vào giữa hồ cũng trúng vài con')
    await shot(a, 'dt-vong-trung')
    await a.getByText('Bạn thắng!').waitFor({ timeout: 60000 })
    await shot(tv, 'tv-vong-xong')
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Húc Văng')
    await pick('Húc Văng', 'Sân rộng')
    await a.getByText('Nghiêng đủ 4 phía').waitFor()
    await shot(a, 'dt-thu-huc')
    await a.evaluate(() => { window.__lean = 40 }); await a.waitForTimeout(500)
    await a.evaluate(() => { window.__lean = -40 }); await a.waitForTimeout(500)
    await a.evaluate(() => { window.__lean = 0; window.__flat = 2 }); await a.waitForTimeout(700)
    check(await a.getByText('Chuẩn rồi!').count() === 0, 'ba phía thì chưa đủ')
    await shot(tv, 'tv-thu-huc')
    // Towards oneself: nearly upright, and then held as at the start.
    await a.evaluate(() => { window.__flat = undefined; window.__up = 88 })
    await a.getByText('Chuẩn rồi!').waitFor()
    await a.evaluate(() => { window.__up = undefined })
    const pull = async (x, y) => { const box = await b.getByTestId('pan').boundingBox(); await b.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await b.mouse.down(); await b.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 3 }) }
    for (const [x, y] of [[0.05, 0.5], [0.95, 0.5], [0.5, 0.05], [0.5, 0.95]]) { await pull(x, y); await b.waitForTimeout(250); await b.mouse.up().catch(() => undefined) }
    // An stays in the middle, Bi rolls over the edge again and again.
    await b.getByText('Húc đi!').waitFor({ timeout: 15000 })
    await pull(0.95, 0.5)
    await b.getByText('Văng rồi! Chờ chút…').waitFor({ timeout: 15000 })
    await shot(b, 'dt-vang')
    await shot(tv, 'tv-huc')
    await tv.waitForTimeout(6000)
    await shot(tv, 'tv-huc-2')
    await b.mouse.up()
    await a.getByText('Bạn thắng!').waitFor({ timeout: 70000 })
    check(/^văng \d+ lần/.test(await b.getByTestId('total').innerText()), 'lăn khỏi sân thì bị tính là văng')
    await shot(tv, 'tv-huc-xong')

    console.log('Xin chơi game, nhường quyền chọn')
    await b.getByRole('button', { name: /^.*Xin chơi game/ }).click()
    await b.getByRole('button', { name: 'Ném Vòng' }).click()
    await b.getByText('Đang xin chơi Ném Vòng').waitFor()
    await a.getByRole('button', { name: /Sửu xin chơi.*Ném Vòng/ }).waitFor()
    await a.getByRole('button', { name: 'Đổi game' }).click()
    await a.getByText('Bạn chọn game nhé').waitFor()
    await a.getByRole('button', { name: /Sửu xin chơi.*Ném Vòng/ }).waitFor()
    await tv.waitForTimeout(1200)
    await shot(tv, 'tv-xin-choi')
    await shot(a, 'dt-duoc-xin')
    await shot(b, 'dt-xin-choi')
    await a.getByRole('button', { name: /^Nhường/ }).click()
    await a.getByRole('group', { name: 'Nhường quyền chọn game' }).getByRole('button', { name: 'Sửu' }).click()
    await a.getByText('Chờ Sửu chọn game').waitFor()
    await b.getByRole('button', { name: /Ném Vòng.*Chơi luôn/ }).click()
    await b.getByText('Bạn chọn game nhé').waitFor({ state: 'hidden' })
    check(await b.getByRole('button', { name: /Chơi luôn/ }).count() === 0, 'người được nhường bắt đầu được ván mới')
    const stop = b.getByRole('button', { name: /để dừng/ })
    await stop.hover(); await b.mouse.down(); await b.getByText('Bạn chọn game nhé').waitFor(); await b.mouse.up()

    console.log('Chèo Thuyền')
    await b.getByRole('button', { name: /^Nhường/ }).click()
    await b.getByRole('group', { name: 'Nhường quyền chọn game' }).getByRole('button', { name: 'Tí' }).click()
    await a.getByText('Bạn chọn game nhé').waitFor()
    await pick('Chèo Thuyền', 'Sông êm')
    await a.getByText('Nghiêng máy sang trái').waitFor()
    await a.evaluate(() => { window.__lean = 40 }); await a.getByText('Giờ nghiêng sang phải').waitFor()
    await shot(tv, 'tv-thu-thuyen')
    await a.evaluate(() => { window.__lean = -40 }); await a.getByText('Chuẩn rồi!').waitFor()
    await a.evaluate(() => { window.__lean = 0 })
    const helm = async (x) => { const box = await b.getByTestId('rail').boundingBox(); await b.mouse.move(box.x + box.width * x, box.y + box.height / 2, { steps: 3 }) }
    await helm(0.5); await b.mouse.down(); await helm(0.05); await b.getByText('Giờ kéo sang phải').waitFor(); await helm(0.95)
    // The last one to be ready hardly sees "Chuẩn rồi!": the TV goes on at once.
    await b.getByText('Nhìn TV, cùng lái nào!').waitFor({ timeout: 15000 }); await helm(0.5)
    // Side to side, both together.
    for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; await a.evaluate((lean) => { window.__lean = lean }, -s * 22); await helm(0.5 + s * 0.25); await a.waitForTimeout(1900); if (i === 3) { await shot(tv, 'tv-thuyen'); await shot(a, 'dt-thuyen') } }
    check(Number.parseInt(await a.getByTestId('got').innerText(), 10) > 0, 'nhặt được hoa sen')
    await b.mouse.up()
    await a.getByText('Cả đội cập bến!').waitFor({ timeout: 40000 })
    await b.getByText('Cả đội cập bến!').waitFor()
    check(await a.getByTestId('total').innerText() === await b.getByTestId('total').innerText(), 'cả đội cùng một kết quả')
    await shot(tv, 'tv-thuyen-xong')
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Ru Ngủ')
    await pick('Ru Ngủ', 'Bé dễ ngủ')
    await a.getByText('Đung đưa máy qua lại').waitFor()
    await shot(a, 'dt-thu-ru')
    // An steadily; the pace follows what the phone says.
    await a.evaluate(() => {
      let turn = 0, hz = 0.6
      window.__rock = setInterval(() => {
        const words = document.querySelector('[role=status]')?.textContent ?? ''
        hz = Math.min(1.4, Math.max(0.15, hz + (/Mạnh thêm|Đung đưa/.test(words) ? 0.006 : /Nhẹ/.test(words) ? -0.02 : 0)))
        turn += hz * 0.02 * 2 * Math.PI
        window.__lean = 20 * Math.sin(turn)
      }, 20)
    })
    await a.getByText('Chuẩn rồi!').waitFor({ timeout: 20000 })
    await shot(tv, 'tv-thu-ru')
    await a.getByRole('button', { name: /Bắt đầu luôn|Chơi luôn/ }).click({ timeout: 20000 })
    await a.getByText('Đúng rồi, giữ nhịp!').waitFor({ timeout: 20000 })
    await tv.waitForTimeout(5000)
    await shot(tv, 'tv-ru')
    await shot(a, 'dt-ru')
    await a.getByText('Bạn thắng!').waitFor({ timeout: 90000 })
    await a.evaluate(() => { clearInterval(window.__rock); window.__lean = 0 })
    await shot(tv, 'tv-ru-xong')
    await a.getByRole('button', { name: 'Đổi game' }).click()
  }
  if (part(6) || part(7) || part(8)) {
    console.log('Chơi đồng đội')
    await a.getByRole('button', { name: 'Chơi đồng đội' }).click()
    check(await a.getByRole('region').count() >= 6 && !(await a.getByRole('region', { name: 'Quấn Giấy' }).count()), 'lọc ra các game đồng đội')
    await shot(a, 'dt-dong-doi')
    // Both show the move: An with the arm, Bi with the finger.
    const tap = (name) => b.getByRole('button', { name, exact: true }).dispatchEvent('pointerdown', { button: 0 })
    const warm = async (go) => {
      await a.getByText(/^((Vung|Giật) tay|Chạm) thử 2 cái$/).waitFor()
      // Some games before this one were played with a finger.
      const back = a.getByRole('button', { name: 'Chơi bằng cảm biến' })
      if (await back.count()) await back.click()
      await a.getByText(/^(Vung|Giật) tay thử 2 cái$/).waitFor()
      for (let i = 0; i < 2; i++) { await swing(a); await a.waitForTimeout(500) }
      await a.getByText('Chuẩn rồi!').waitFor()
      const touch = b.getByRole('button', { name: 'Không nhận? Chạm màn hình' })
      if (await touch.count()) await touch.click()
      for (let i = 0; i < 2; i++) { await tap(go).catch(() => undefined); await b.waitForTimeout(450) }
    }
    // From now on a phone does what it is told, `after` ms after it was told.
    const obey = (page, words, after, act) => page.evaluate(([words, after, act]) => {
      let was = ''
      clearInterval(window.__obey)
      window.__obey = setInterval(() => {
        const now = document.querySelector('[data-testid=crew]')?.textContent ?? ''
        if (now === was) return
        was = now
        if (now !== words) return
        setTimeout(() => { if (act === 'hit') window.__hit = performance.now(); else Array.from(document.querySelectorAll('button')).find((q) => q.textContent.endsWith(act))?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })) }, after)
      }, 20)
    }, [words, after, act])
    const rest = async () => { for (const p of [a, b]) await p.evaluate(() => { clearInterval(window.__obey); window.__lean = 0 }) }
    const num = async (page) => Number.parseInt(await page.getByTestId('got').innerText(), 10)

    const rollAll = async (name) => {
      for (const p of [a, b]) {
        await p.getByText(/^(Nghiêng đủ|Kéo bi đủ) 4 phía$/).waitFor()
        const finger = p.getByRole('button', { name: 'Không nhận? Dùng ngón tay' })
        if (await finger.count()) await finger.click()
        const pan = await p.getByTestId('pan').boundingBox(), at = (x, y) => [pan.x + pan.width * x, pan.y + pan.height * y]
        await p.mouse.move(...at(0.5, 0.5)); await p.mouse.down()
        for (const [x, y] of [[0.05, 0.5], [0.95, 0.5], [0.5, 0.05], [0.5, 0.95]]) { await p.mouse.move(...at(x, y), { steps: 4 }); await p.waitForTimeout(150) }
        await p.mouse.up()
        if (p === a) { await shot(tv, `tv-thu-${name}`); await shot(a, `dt-thu-${name}`) }
      }
    }
    if (part(6)) {
    console.log('Tâng Bóng')
    await pick('Tâng Bóng', 'Một bóng')
    await a.getByText('Vung tay thử 2 cái').waitFor()
    await shot(tv, 'tv-thu-tang')
    await shot(a, 'dt-thu-tang')
    await warm('TÂNG!')
    await obey(a, 'Bóng tới kìa!', 900, 'hit'); await obey(b, 'Bóng tới kìa!', 1000, 'TÂNG!')
    await a.getByText('Nhìn bóng trên TV').waitFor({ timeout: 20000 })
    await tv.waitForTimeout(14000)
    await shot(tv, 'tv-tang')
    await shot(b, 'dt-tang')
    check(await num(a) >= 2, 'hai người tâng qua tâng lại được')
    await a.getByText('Cả đội giữ bóng!').waitFor({ timeout: 60000 })
    await b.getByText('Cả đội giữ bóng!').waitFor()
    check(await a.getByTestId('total').innerText() === await b.getByTestId('total').innerText(), 'cả đội cùng một kết quả')
    await shot(tv, 'tv-tang-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Đánh Quái')
    await pick('Đánh Quái', 'Quái con')
    await a.getByText('Nghiêng trái').waitFor()
    await a.evaluate(() => { window.__lean = 40 }); await a.getByText('Nghiêng phải').waitFor()
    await shot(tv, 'tv-thu-quai')
    await a.evaluate(() => { window.__lean = -40 }); await a.getByText('Giờ vung tay!').waitFor()
    await a.evaluate(() => { window.__lean = 0 }); await a.waitForTimeout(900); await swing(a)
    await a.getByText('Chuẩn rồi!').waitFor()
    const down = (name, to) => b.getByRole('button', { name, exact: true }).dispatchEvent(to, { button: 0 })
    for (const name of ['Né trái', 'Né phải']) { await down(name, 'pointerdown'); await b.waitForTimeout(350); await down(name, 'pointerup').catch(() => undefined) }
    await tap('ĐẬP')
    await a.getByText('Thủ thế…').waitFor({ timeout: 20000 })
    await obey(a, 'ĐẬP!', 1750, 'hit'); await obey(b, 'ĐẬP!', 1800, 'ĐẬP')
    await tv.waitForTimeout(16000)
    await shot(tv, 'tv-quai')
    await shot(b, 'dt-quai')
    check(await num(a) > 0, 'đánh cùng lúc thì quái mất máu')
    await a.getByText(/^(Cả đội hạ quái|Quái chạy thoát)!$/).waitFor({ timeout: 90000 })
    await shot(tv, 'tv-quai-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Xếp Bánh')
    await pick('Xếp Bánh', 'Đung đưa chậm')
    await warm('THẢ!')
    // A quarter of the way the cake is over the plate.
    await obey(a, 'Tới lượt bạn!', 1500, 'hit'); await obey(b, 'Tới lượt bạn!', 1620, 'THẢ!')
    await a.getByText(/Tới lượt bạn!|Chờ tới lượt/).waitFor({ timeout: 20000 })
    await tv.waitForTimeout(9000)
    await shot(tv, 'tv-banh')
    await shot(a, 'dt-banh')
    await a.getByText('Cả đội xây tháp!').waitFor({ timeout: 100000 })
    check(/^cao \d+ tầng$/.test(await a.getByTestId('total').innerText()), 'tháp có tầng')
    await shot(tv, 'tv-banh-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Diễn Đi, Đoán Nào')
    await pick('Diễn Đi, Đoán Nào', 'Dễ đoán')
    for (const p of [a, b]) await p.getByRole('button', { name: 'Mình sẵn sàng' }).click()
    // An acts and Bi guesses, then the other way round.
    for (const [who, other, n] of [[a, b, 0], [b, a, 1]]) {
      await who.getByTestId('word').waitFor({ timeout: 30000 })
      check(await other.getByTestId('word').count() === 0, 'chỉ người diễn thấy từ')
      const word = (await who.getByTestId('word').innerText()).split('\n').map((s) => s.trim()).filter(Boolean)[1]
      if (!n) await shot(who, 'dt-dien')
      const choice = other.getByRole('button', { name: word, exact: true })
      await choice.waitFor({ timeout: 15000 })
      if (!n) { await shot(other, 'dt-doan'); await shot(tv, 'tv-dien') }
      await choice.dispatchEvent('pointerdown', { button: 0 })
      await other.getByText(`Là ${word}!`).waitFor({ timeout: 8000 })
      if (!n) await shot(tv, 'tv-dien-dung')
    }
    check(await num(a) === 2, 'hai từ đúng')
    await a.getByText('Cả đội lên sân khấu!').waitFor({ timeout: 130000 })
    check(/^đoán đúng 2 từ$/.test(await a.getByTestId('total').innerText()), 'đếm đúng số từ')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Phi Thuyền Hô Hào')
    await pick('Phi Thuyền Hô Hào', 'Lên Mặt Trăng')
    await a.getByText('Nghiêng trái').waitFor()
    await a.evaluate(() => { window.__lean = 40 }); await a.getByText('Nghiêng phải').waitFor()
    await a.evaluate(() => { window.__lean = -40 }); await a.getByText('Giờ vung tay!').waitFor()
    await a.evaluate(() => { window.__lean = 0 }); await a.waitForTimeout(900); await swing(a)
    await a.getByText('Chuẩn rồi!').waitFor()
    for (const name of ['Né trái', 'Né phải']) { await down(name, 'pointerdown'); await b.waitForTimeout(350); await down(name, 'pointerup').catch(() => undefined) }
    await tap('GẠT')
    await a.getByTestId('order').waitFor({ timeout: 20000 })
    check(/^Bảo .+:/.test(await a.getByTestId('order').innerText()), 'việc của Bi hiện trên máy An')
    await shot(tv, 'tv-phi-thuyen')
    await shot(a, 'dt-phi-thuyen')
    // An shouts, Bi listens.
    for (let i = 0; i < 5; i++) {
      const words = await a.getByTestId('order').innerText({ timeout: 12000 }).catch(() => '')
      if (/trái|phải/.test(words)) { const name = /trái/.test(words) ? 'Né trái' : 'Né phải'; await down(name, 'pointerdown'); await b.waitForTimeout(900); await down(name, 'pointerup').catch(() => undefined) }
      else if (words) for (let n = /3 cái/.test(words) ? 3 : 1; n > 0; n--) { await tap('GẠT').catch(() => undefined); await b.waitForTimeout(420) }
      await b.waitForTimeout(700)
    }
    check(await num(a) >= 3, `nghe nhau thì xong việc: ${await num(a)}`)
    await a.getByText('Cả đội phi hành!').waitFor({ timeout: 90000 })
    check(/^bay \d+ nghìn km$/.test(await a.getByTestId('total').innerText()), 'bay được mấy nghìn km')
    await shot(tv, 'tv-phi-thuyen-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Kéo Cưa Lừa Xẻ')
    await pick('Kéo Cưa Lừa Xẻ', 'Ông thợ tập sự')
    await warm('KÉO!')
    await obey(a, 'KÉO!', 300, 'hit'); await obey(b, 'KÉO!', 300, 'KÉO!')
    await a.getByText('Bên kia kéo…').waitFor({ timeout: 20000 })
    await tv.waitForTimeout(9000)
    await shot(tv, 'tv-cua')
    await shot(b, 'dt-cua')
    await a.getByText('Cả đội xẻ gỗ!').waitFor({ timeout: 100000 })
    const wood = Number((/^cưa được ([\d.]+) khúc gỗ$/.exec(await a.getByTestId('total').innerText()) ?? [])[1])
    check(wood > 0, `cưa được gỗ: ${wood}`)
    await shot(tv, 'tv-cua-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    }
    if (part(7)) {
    console.log('Nghiêng Mâm')
    await pick('Nghiêng Mâm', 'Mâm đứng yên')
    await rollAll('mam')
    await a.getByText('Cùng nghiêng nào!').waitFor({ timeout: 20000 })
    const held = await a.getByTestId('pan').boundingBox()
    await a.mouse.move(held.x + held.width / 2, held.y + held.height / 2); await a.mouse.down()
    for (let i = 0; i < 24; i++) { await a.mouse.move(held.x + held.width * (0.5 + Math.cos(i / 2) * 0.35), held.y + held.height * (0.5 + Math.sin(i / 2) * 0.35), { steps: 3 }); await a.waitForTimeout(300); if (i === 12) { await shot(tv, 'tv-mam'); await shot(a, 'dt-mam') } }
    await a.mouse.up()
    await a.getByText('Cả đội bưng mâm!').waitFor({ timeout: 90000 })
    check(/^\d+ điểm$/.test(await a.getByTestId('total').innerText()), 'mâm có điểm')
    await shot(tv, 'tv-mam-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Bút Chung')
    await pick('Bút Chung', 'Hình dễ')
    await rollAll('but')
    await a.getByText('Bạn lái TRÁI PHẢI').waitFor({ timeout: 20000 })
    check(await b.getByText('Bạn lái LÊN XUỐNG').count() === 1, 'mỗi người lái một chiều')
    const sheet = await a.getByTestId('pan').boundingBox()
    await a.mouse.move(sheet.x + sheet.width / 2, sheet.y + sheet.height / 2); await a.mouse.down()
    await a.mouse.move(sheet.x + sheet.width * 0.85, sheet.y + sheet.height / 2, { steps: 3 })
    await a.waitForTimeout(1500)
    await shot(tv, 'tv-but'); await shot(a, 'dt-but'); await shot(b, 'dt-but-b')
    await a.mouse.up()
    await a.getByText(/^Cả đội /).waitFor({ timeout: 110000 })
    check(/^[\d.]+ tim$/.test(await a.getByTestId('total').innerText()), 'vẽ được tính bằng tim')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    const book = Number((/(\d+)\/\d+/.exec(await a.getByTestId('book').innerText()) ?? [])[1])
    check(book > 0, `sổ sao đã có ${book} sao`)
    await shot(a, 'dt-so-sao')

    console.log('Tâm Đầu Ý Hợp')
    await pick('Tâm Đầu Ý Hợp', 'Dễ trúng ý')
    await rollAll('hop-y')
    const cards = (p) => p.locator('button[aria-pressed]')
    await cards(a).first().waitFor({ timeout: 20000 })
    await shot(tv, 'tv-hop-y')
    // One of them only repeats what the other has taken: both press the same card every time.
    for (let i = 0; i < 90 && !(await a.getByText('Cả đội một ý!').count()); i++) {
      for (const p of [a, b]) { const open = p.locator('button[aria-pressed]:not([disabled])'); if (await open.count()) await open.first().click({ timeout: 800 }).catch(() => undefined) }
      if (i === 2) { await shot(a, 'dt-hop-y'); await shot(tv, 'tv-hop-y-chon') }
      await a.waitForTimeout(900)
    }
    check(Number((/^(\d+) tim$/.exec(await a.getByTestId('total').innerText()) ?? [])[1]) >= 10, 'cùng chọn một món thì được tim')
    await shot(tv, 'tv-hop-y-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Mê Cung Tối')
    await pick('Mê Cung Tối', 'Mê cung nhỏ')
    for (const p of [a, b]) {
      await p.getByText(/^(Nghiêng đủ|Kéo bi đủ) 4 phía$/).waitFor()
      const finger = p.getByRole('button', { name: 'Không nhận? Dùng ngón tay' })
      if (await finger.count()) await finger.click()
      const pan = await p.getByTestId('pan').boundingBox(), at = (x, y) => [pan.x + pan.width * x, pan.y + pan.height * y]
      await p.mouse.move(...at(0.5, 0.5)); await p.mouse.down()
      for (const [x, y] of [[0.05, 0.5], [0.95, 0.5], [0.5, 0.05], [0.5, 0.95]]) { await p.mouse.move(...at(x, y), { steps: 4 }); await p.waitForTimeout(150) }
      await p.mouse.up()
      if (p === a) { await shot(tv, 'tv-thu-me-cung'); await shot(a, 'dt-thu-me-cung') }
    }
    // One of them has the lamp, the other one the map.
    await a.getByText(/^(Bạn cầm đèn! Nghe đồng đội|Chỉ đường cho .+!)$/).waitFor({ timeout: 20000 })
    const lamp = await a.getByText('Bạn cầm đèn! Nghe đồng đội').count() ? a : b, guide = lamp === a ? b : a
    await guide.getByTestId('map').waitFor()
    check(await lamp.getByTestId('map').count() === 0, 'người cầm đèn không thấy bản đồ')
    const walker = guide.getByTestId('map').locator('circle').last(), place = async () => `${await walker.getAttribute('cx')},${await walker.getAttribute('cy')}`, began = await place()
    const pad = await lamp.getByTestId('pan').boundingBox()
    await lamp.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await lamp.mouse.down()
    let moved = false
    for (const [x, y] of [[0.95, 0.5], [0.5, 0.95], [0.5, 0.05], [0.95, 0.5]]) { await lamp.mouse.move(pad.x + pad.width * x, pad.y + pad.height * y, { steps: 3 }); await lamp.waitForTimeout(700); moved ||= await place() !== began }
    check(moved, 'bản đồ cho thấy người cầm đèn đi tới đâu')
    await shot(tv, 'tv-me-cung'); await shot(guide, 'dt-me-cung-ban-do'); await shot(lamp, 'dt-me-cung-den')
    await lamp.mouse.up()
    await a.getByText('Cả đội ra khỏi mê cung!').waitFor({ timeout: 100000 })
    await shot(tv, 'tv-me-cung-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Bắt Ma')
    await pick('Bắt Ma', 'Ma lững thững')
    for (const p of [a, b]) {
      await p.getByText(/^(Nghiêng đủ|Kéo bi đủ) 4 phía$/).waitFor()
      const finger = p.getByRole('button', { name: 'Không nhận? Dùng ngón tay' })
      if (await finger.count()) await finger.click()
      const pan = await p.getByTestId('pan').boundingBox(), at = (x, y) => [pan.x + pan.width * x, pan.y + pan.height * y]
      await p.mouse.move(...at(0.5, 0.5)); await p.mouse.down()
      for (const [x, y] of [[0.05, 0.5], [0.95, 0.5], [0.5, 0.05], [0.5, 0.95]]) { await p.mouse.move(...at(x, y), { steps: 4 }); await p.waitForTimeout(150) }
      await p.mouse.up()
      if (p === a) { await shot(tv, 'tv-thu-bat-ma'); await shot(a, 'dt-thu-bat-ma') }
    }
    await a.getByText('Rọi đèn bắt ma!').waitFor({ timeout: 20000 })
    // Each sweeps the attic slowly with a finger.
    const pans = []
    for (const p of [a, b]) { const q = await p.getByTestId('pan').boundingBox(); pans.push(q); await p.mouse.move(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.down() }
    for (let i = 0; i < 20; i++) {
      for (const [k, p] of [a, b].entries()) await p.mouse.move(pans[k].x + pans[k].width * (0.5 + Math.sin(i * 0.35 + k * 2) * 0.36), pans[k].y + pans[k].height * (0.5 + Math.cos(i * 0.8 + k) * 0.3), { steps: 2 })
      await a.waitForTimeout(350)
      if (i === 9) { await shot(tv, 'tv-bat-ma'); await shot(a, 'dt-bat-ma') }
    }
    for (const p of [a, b]) await p.mouse.up()
    await a.getByText('Cả đội đi bắt ma!').waitFor({ timeout: 90000 })
    check(/^\d+ điểm$/.test(await a.getByTestId('total').innerText()), 'bắt ma có điểm')
    await shot(tv, 'tv-bat-ma-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    }
    if (part(8)) {
    console.log('Ban Nhạc Mochi')
    await pick('Ban Nhạc Mochi', 'Thong thả')
    await warm('TƯNG!')
    await obey(a, 'Nốt của bạn!', 430, 'hit')
    await obey(b, 'Nốt của bạn!', 430, 'TƯNG!')
    await b.getByText('Nốt của bạn!').waitFor({ timeout: 30000 })
    await tv.waitForTimeout(9000)
    await shot(tv, 'tv-ban-nhac')
    await shot(b, 'dt-ban-nhac')
    check(Number.parseInt(await b.getByTestId('got').innerText(), 10) > 3, 'nốt của bạn vang lên')
    await a.getByText('Cả đội hoà nhạc!').waitFor({ timeout: 90000 })
    check(/^đúng nhịp \d+%$/.test(await a.getByTestId('total').innerText()), 'ban nhạc có điểm')
    await shot(tv, 'tv-ban-nhac-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Bóng Chuyền Bãi Biển')
    await pick('Bóng Chuyền Bãi Biển', 'Chạm 4 điểm')
    await warm('ĐÁNH!')
    await a.getByText(/^Đội (Cam|Xanh)$/).waitFor()
    // An is asleep, Bi plays along.
    await obey(b, 'Bóng tới kìa!', 920, 'ĐÁNH!')
    await b.getByText('Bóng tới kìa!').waitFor({ timeout: 20000 })
    await shot(tv, 'tv-bong-chuyen')
    await shot(b, 'dt-bong-chuyen')
    await b.getByText('Bạn thắng!').waitFor({ timeout: 110000 })
    check(true, 'bóng chuyền: bên chịu đánh thì thắng')
    await shot(tv, 'tv-bong-chuyen-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Đá Bóng')
    await pick('Đá Bóng', 'Khung thành to')
    await rollAll('da-bong')
    await a.getByText(/^Sút sang (PHẢI|TRÁI)!$/).waitFor({ timeout: 20000 })
    // The one who shoots to the right runs to the right, the ball in front of them; the other one stands still.
    const striker = await a.getByText('Sút sang PHẢI!').count() ? a : b, field = await striker.getByTestId('pan').boundingBox()
    await striker.mouse.move(field.x + field.width / 2, field.y + field.height / 2); await striker.mouse.down()
    for (let i = 0; i < 16; i++) { await striker.mouse.move(field.x + field.width * (i % 4 === 3 ? 0.1 : 0.95), field.y + field.height * (0.5 + 0.25 * Math.sin(i * 1.7)), { steps: 2 }); await striker.waitForTimeout(420); if (i === 2) { await shot(tv, 'tv-da-bong'); await shot(striker, 'dt-da-bong') } }
    await striker.mouse.up()
    check(/^\d : \d$/.test(await a.getByTestId('got').innerText()), 'điện thoại thấy tỉ số')
    await a.getByRole('button', { name: 'Đổi game' }).waitFor({ timeout: 130000 })
    await shot(tv, 'tv-da-bong-xong')
    await rest()
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Đua Thuyền Rồng')
    await pick('Đua Thuyền Rồng', 'Khúc sông ngắn')
    await warm('CHÈO!')
    await a.getByText(/^Thuyền (Cam|Xanh)$/).waitFor()
    await a.getByText('Chèo đều tay!').waitFor({ timeout: 20000 })
    // Bi is as even as a clock, An sleeps after a while.
    await b.evaluate(() => { window.__row = setInterval(() => Array.from(document.querySelectorAll('button')).find((q) => q.textContent.endsWith('CHÈO!'))?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), 800) })
    for (let i = 0; i < 4; i++) await swing(a)
    await b.getByText(/^Đều tay x\d+!$/).waitFor()
    await tv.waitForTimeout(6000)
    await shot(tv, 'tv-thuyen-rong')
    await shot(b, 'dt-thuyen-rong')
    check(await num(b) > await num(a), 'ai chèo đều thì thuyền đi trước')
    await b.getByText('Bạn thắng!').waitFor({ timeout: 90000 })
    await b.evaluate(() => clearInterval(window.__row))
    await shot(tv, 'tv-thuyen-rong-xong')
    await a.getByRole('button', { name: 'Đổi game' }).click()

    console.log('Hành trình đồng đội')
    await pick('Hành trình đồng đội', 'Dễ')
    // Nobody does anything: the first game comes to its end all the same.
    await a.getByRole('button', { name: 'Bắt đầu luôn, không chờ nữa' }).click({ timeout: 40000 })
    await a.getByText(/^Game 1\/\d, cả đội có [123]\/\d+ sao$/).waitFor({ timeout: 120000 })
    await shot(tv, 'tv-hanh-trinh')
    await shot(a, 'dt-hanh-trinh')
    await a.getByRole('button', { name: 'Dừng hành trình' }).click()
    await a.getByText('Bạn chọn game nhé').waitFor()
    check(true, 'Hành trình cộng sao sau mỗi game')
    }
  }
  if (PART === '3') {
    console.log('Cả một Giải đấu, chia đội')
    await a.getByRole('region', { name: 'Giải đấu' }).getByRole('button', { name: 'Giải đấu' }).click()
    await a.getByRole('checkbox', { name: /Chia 2 đội/ }).check()
    await pick('Giải đấu', 'Dễ')
    await a.getByText(/^cùng đội/).waitFor()
    // Both move a little of everything, and wait for what comes.
    for (const page of [a, b]) await page.evaluate(() => { let k = 0; setInterval(() => { k++; window.__lean = 30 * Math.sin(k / 6); if (k % 14 === 0) window.__hit = performance.now() }, 100) })
    const played = []
    for (let i = 1; i <= 4; i++) {
      const board = a.getByText(`Giải đấu, game ${i}/4`), anyway = a.getByRole('button', { name: 'Bắt đầu luôn, không chờ nữa' })
      for (let s = 0; s < 150 && !(await board.count()); s++) { if (await anyway.count()) await anyway.click({ timeout: 1000 }).catch(() => undefined); await a.waitForTimeout(1000) }
      await a.getByTestId('standing').waitFor()
      played.push(await a.getByTestId('standing').innerText())
      await shot(tv, `tv-giai-${i}`)
      await shot(a, `dt-giai-${i}`)
      await a.getByRole('button', { name: i < 4 ? 'Game tiếp theo' : 'Xem ai vô địch' }).click()
    }
    check(played.length === 4, `điểm đội sau từng game: ${played.join(' | ')}`)
    await a.getByText('Giải đấu kết thúc').waitFor()
    await tv.waitForTimeout(1200)
    await shot(tv, 'tv-vo-dich')
    await shot(b, 'dt-vo-dich')
    await b.getByRole('button', { name: 'Nhận giấy khen' }).click()
    await b.getByRole('img', { name: /^Giấy khen của Sửu/ }).waitFor()
    await b.waitForTimeout(300)
    await shot(b, 'dt-giay-khen')
    const [saved] = await Promise.all([b.waitForEvent('download'), b.getByRole('button', { name: 'Gửi hoặc lưu ảnh' }).click()])
    check(saved.suggestedFilename() === 'giay-khen-real-action.png', 'giấy khen lưu được thành ảnh')
  }
} catch (e) {
  problems.push(String(e).slice(0, 600))
  for (const [i, p] of ctx.pages().entries()) await shot(p, `loi-${i}`)
} finally {
  await browser.close()
}
if (problems.length) { console.error(`\n${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`); process.exit(1) }
console.log('\nAll good.')
