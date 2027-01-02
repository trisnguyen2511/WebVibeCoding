// Plays AR Chiến Tranh Trên Bàn with the real motion-tracking engine in a pretend room: first against the machine, then a
// battle of the campaign, then (WHO=two) two phones against each other, as two tabs of one browser with a real WebRTC connection between them.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar-war          # WHO=one, two, duo, campaign, puzzle, waves, maps, sky or look for a part of it
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'
import { fits } from './ar-fits.mjs'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const SHOTS = process.env.SHOTS
const WHO = process.env.WHO ?? 'both'
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const PAGE = `${BASE}/tools/games/ar/chien-tranh`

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
const gold = async (page) => Number((await page.getByTestId('gold').innerText()).replace(/\D/g, ''))
const army = async (page) => Number(/quân (\d+)/.exec(await page.getByText(/quân \d+\/\d+/).innerText())?.[1])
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
  // Held still over the sheet: that has to be enough.
  await page.locator('[data-phase="build"]').waitFor()
  await go(page, [0.3 * side, 0.8, 0.55 * side], [0, 0, 0], 5)
  await go(page, [-0.3 * side, 0.75, 0.6 * side], [0, 0, 0], 6)
}
/** Feels its way over the field until a finger finds one of our soldiers. */
const find = (page) => page.getByTestId('field').evaluate(async (el) => {
  const touch = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true }))
  for (let y = 200; y < 560; y += 24) for (let x = 24; x < 380; x += 24) {
    touch('pointerdown', x, y)
    await new Promise((r) => queueMicrotask(r))
    const hit = document.body.innerText.includes('kéo tới chỗ muốn đến')
    touch('pointercancel', x, y)
    if (hit) return [x, y]
  }
  return null
})
/** Presses at `from`, moves through `path` (of the screen) and lets go. What the screen said before that. */
async function swipe(page, from, path, said, name) {
  await page.mouse.move(...from)
  await page.mouse.down()
  for (const [x, y] of path) await page.mouse.move(390 * x, 844 * y, { steps: 6 })
  const text = said ? await page.getByText(said).innerText({ timeout: 3000 }).catch(() => '') : ''
  await shot(page, name)
  await page.mouse.up()
  return text
}
/** Drags one of our soldiers to `to`. */
async function drag(page, to) {
  const at = await find(page)
  return at ? swipe(page, at, [to], /: thả/, 'drag') : ''
}
const buy = (page, what) => page.getByRole('button', { name: new RegExp(`^Mua ${what}`) }).click()

async function alone() {
  const page = await open(await phoneSet(), 'một mình', PAGE)
  await page.getByRole('button', { name: 'Trận tự do' }).click()
  await noSideScroll(page, 'trang đầu')
  await shot(page, 'home')
  await film(page)
  await page.getByRole('button', { name: 'Dễ', exact: true }).click()
  await page.getByRole('button', { name: 'Đấu với máy' }).click()
  await scan(page)
  check(true, 'quét xong, thấy bàn trận')
  await shot(page, 'count')
  await page.getByTestId('gold').waitFor()
  check(/Thợ mỏ/.test(await page.getByTestId('lesson').innerText()), 'trận đầu có hướng dẫn, bắt đầu từ thợ mỏ')
  await shot(page, 'lesson')
  await fits(page, 'trong game', check, (n) => shot(page, n), { aims: false })
  await until(async () => (await gold(page)) > 150)
  const before = await gold(page)
  await buy(page, 'Thợ mỏ')
  check(await until(async () => (await gold(page)) < before), 'mua thợ mỏ thì trừ vàng')
  await buy(page, 'Ma mút')
  check(await page.getByText(/Thiếu \d+ vàng/).isVisible(), 'chưa đủ vàng thì báo thiếu bao nhiêu')
  await buy(page, 'Chuỳ gỗ')
  check(await until(async () => (await army(page)) >= 1), 'lính ra trận')
  await page.getByRole('button', { name: /^Kỵ binh, mở ở/ }).click()
  check(await page.getByText('Lên Trung cổ để mở Kỵ binh').isVisible(), 'quân của thời sau đang khoá, bấm vào thì nói rõ')
  // They walk about, so the finger may come too late.
  const choose = async () => {
    for (let i = 0; i < 4; i++) {
      const at = await find(page)
      if (at) await page.mouse.click(...at)
      if (at && await page.getByText(/^Đã chọn/).isVisible()) return at
    }
    return null
  }
  // One of them led by hand: the stick moves him, and the other buttons make room.
  await go(page, [-0.42, 0.5, 0.55], [-0.36, 0, 0], 3)
  if (await choose()) {
    await shot(page, 'chief')
    await page.getByRole('button', { name: /Cầm quân/ }).click()
    const stick = await page.getByTestId('stick').boundingBox()
    await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2)
    await page.mouse.down()
    await page.mouse.move(stick.x + stick.width / 2 + 50, stick.y + stick.height / 2, { steps: 4 })
    await page.waitForTimeout(1600)
    check(await page.getByRole('meter', { name: /bạn đang cầm/ }).isVisible(), 'cầm được một người lính')
    await shot(page, 'leading')
    await page.waitForTimeout(1200)
    await go(page, [-0.42, 0.5, 0.55], [0.9, 0.3, -0.9], 1.2)
    if (await page.getByTestId('stick').count()) check(await until(async () => (await page.getByTestId('away').count()) > 0 || !(await page.getByTestId('stick').count())), 'lính ra khỏi hình thì có mũi tên chỉ')
    await shot(page, 'leading-later')
    await noSideScroll(page, 'đang cầm quân')
    await page.mouse.up()
    await go(page, [-0.42, 0.5, 0.55], [-0.2, 0, 0], 1)
    await page.getByRole('button', { name: 'Ra đòn' }).dispatchEvent('pointerdown', { pointerId: 1 })
    // At a few pictures a second the enemy may have come close by now: then it is a blow, which has to rest.
    check(await until(async () => (await page.getByText('Lại gần địch hơn').count()) + (await page.getByRole('button', { name: /^Ra đòn, còn/ }).count()) > 0), 'ra đòn: trúng thì phải nghỉ, chưa có địch thì được nhắc')
    await page.getByRole('button', { name: /^Ra đòn/ }).dispatchEvent('pointerup', { pointerId: 1 })
    const free = page.getByRole('button', { name: 'Thôi cầm' })
    if (await free.count()) await free.click()
    check(await until(async () => !(await page.getByTestId('stick').count()) && page.getByTestId('gold').isVisible()), 'thôi cầm thì các nút mua lính trở lại')
  } else check(false, 'cầm được một người lính')
  await go(page, [-0.1, 0.5, 0.62], [0, 0, 0], 4)
  for (let i = 0; i < 14; i++) {
    await buy(page, ['Chuỳ gỗ', 'Ném lao', 'Giáo đá'][i % 3])
    await page.waitForTimeout(1500)
  }
  await shot(page, 'midfield')
  const said = await drag(page, [0.5, 0.45])
  check(/thả/.test(said), `chạm vào lính rồi kéo được (${said})`)
  if (await choose()) {
    check(true, 'chạm vào lính thì chọn được')
    await shot(page, 'picked')
    await page.mouse.click(200, 360)
    check(await until(async () => !(await page.getByText(/^Đã chọn/).count())), 'chạm chỗ khác thì lính đi')
  } else check(false, 'chạm vào lính thì chọn được')
  await swipe(page, [20, 190], [[0.97, 0.22], [0.97, 0.6], [0.05, 0.6], [0.05, 0.24]], null, 'lasso')
  check(await page.getByText(/^Đã chọn/).isVisible(), `khoanh vòng thì chọn được cả nhóm (${await page.getByText(/^Đã chọn/).innerText().catch(() => '')})`)
  await page.mouse.click(200, 400)
  await until(async () => (await gold(page)) > 80)
  const club = await page.getByRole('button', { name: /^Mua Chuỳ gỗ/ }).boundingBox()
  const had = await gold(page)
  const put = await swipe(page, [club.x + club.width / 2, club.y + club.height / 2], [[0.5, 0.45]], /Chuỳ gỗ: thả/, 'recruit')
  check(/thả/.test(put) && await until(async () => (await gold(page)) < had), 'kéo nút mua ra sân thì mua và gửi lính tới đó')
  await page.getByRole('button', { name: 'Nâng cấp' }).click()
  check(await page.getByRole('button', { name: /^Nâng Vũ khí/ }).isVisible(), 'mở được bảng nâng cấp')
  await noSideScroll(page, 'bảng nâng cấp')
  await shot(page, 'upgrades')
  await page.getByRole('button', { name: 'Mua lính' }).click()
  await page.getByRole('button', { name: 'Bắn nỏ' }).dispatchEvent('pointerdown', { pointerId: 1 })
  const shotOff = await until(async () => /\d/.test(await page.getByRole('button', { name: 'Bắn nỏ' }).innerText()))
  await page.getByRole('button', { name: 'Bắn nỏ' }).dispatchEvent('pointerup', { pointerId: 1 })
  check(shotOff, 'ngắm vào sân thì bắn được nỏ, nỏ phải nạp lại')
  await page.getByRole('button', { name: 'Tấn công' }).click()
  await go(page, [0.15, 0.2, 0.5], [0.05, 0.03, 0], 5)
  await shot(page, 'low')
  await go(page, [-0.75, 0.35, 0.25], [0.1, 0, 0], 6)
  await shot(page, 'behind-castle')
  const evolve = page.getByRole('button', { name: /^Lên Trung cổ/ })
  const evolved = await until(async () => {
    if (await page.getByTestId('result').count()) return true
    await buy(page, 'Chuỳ gỗ').catch(() => undefined)
    if (await evolve.count()) await evolve.click({ timeout: 8000 })
    return (await page.getByRole('button', { name: /^Mua Kỵ binh/ }).count()) > 0
  }, 110000)
  check(evolved && !(await page.getByTestId('result').count()), 'đủ chiến công thì lên Trung cổ, mở thêm Kỵ binh')
  await shot(page, 'middle-ages')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(1200)
  await noSideScroll(page, 'cầm ngang')
  await shot(page, 'landscape')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  const clock = () => page.getByText(/^\d+:\d\d$/).first().innerText()
  const at = await clock()
  await page.waitForTimeout(2500)
  check((await clock()) === at, 'mở menu thì trận với máy đứng yên')
  console.log('     ', await page.getByRole('dialog').getByText('mất bám').innerText())
  await shot(page, 'menu')
  await page.getByRole('button', { name: /^Chỉnh sân/ }).click()
  await page.getByRole('button', { name: 'Hạ sân' }).click()
  await page.getByRole('button', { name: 'Xoay sân 90 độ' }).click()
  check((await page.getByTestId('lift').innerText()) === '-5 mm', 'chỉnh được độ cao của sân')
  await page.waitForTimeout(600)
  await shot(page, 'fixing')
  await page.getByRole('button', { name: 'Về như tờ giấy' }).click()
  await page.getByRole('button', { name: 'Xong', exact: true }).click()
  await page.getByRole('button', { name: 'Thoát' }).click()
  await page.getByRole('button', { name: 'Đấu với máy' }).waitFor()
  check(true, 'thoát ra lại trang đầu')
  await page.close()
}

async function campaign() {
  const page = await open(await phoneSet(), 'chiến dịch', PAGE)
  check(await page.getByRole('button', { name: /^Màn 2: .*chưa mở/ }).isDisabled(), 'màn 2 khoá khi chưa thắng màn 1')
  check(/Bãi cỏ đầu tiên/.test(await page.getByTestId('mission').innerText()), 'mở sẵn màn 1')
  await noSideScroll(page, 'chiến dịch')
  await page.screenshot({ path: `${SHOTS ?? '/tmp'}/chien-dich.png`, fullPage: true })
  // The boss and his pass: everything new in one place.
  await page.evaluate(() => localStorage.setItem('wv-ar-chien-dich', JSON.stringify(Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((i) => [i, 1 + (i % 3)])))))
  await page.reload()
  await page.getByRole('button', { name: /^Màn 8: / }).click()
  await film(page)
  await page.getByRole('button', { name: 'Vào màn 8' }).click()
  await scan(page)
  check(await page.getByText('Màn 8: Vua khổng lồ').last().isVisible(), 'vào màn thì nói rõ màn gì')
  await shot(page, 'briefing')
  await page.getByTestId('gold').waitFor()
  check(await until(async () => page.getByRole('meter', { name: /^Trùm/ }).isVisible()), 'có thanh máu của trùm')
  await go(page, [0.35, 0.42, 0.5], [0.3, 0, 0], 5)
  await shot(page, 'boss')
  await go(page, [0.62, 0.16, 0.34], [0.38, 0.05, 0], 5)
  await shot(page, 'boss-near')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('button', { name: /^Nút mua/ }).click()
  await page.getByRole('button', { name: /^Nút Bắn/ }).click()
  await page.getByRole('button', { name: 'Đóng' }).click()
  const [fire, buy] = [await page.getByRole('button', { name: 'Bắn nỏ' }).boundingBox(), await page.getByRole('button', { name: /^Mua Thợ mỏ/ }).boundingBox()]
  check(fire.x < 60 && buy.width >= 40 && buy.width < 48, `nút Bắn sang trái, nút mua gọn thành một hàng (${Math.round(buy.width)} px)`)
  await shot(page, 'lean')
  await page.close()
  const day = await open(await phoneSet(), 'trận hôm nay', PAGE)
  await day.getByRole('button', { name: /^.*Trận hôm nay: / }).click()
  await day.screenshot({ path: `${SHOTS ?? '/tmp'}/tran-hom-nay.png`, fullPage: true })
  await noSideScroll(day, 'trận hôm nay')
  await film(day)
  await day.getByRole('button', { name: 'Vào trận hôm nay' }).click()
  await scan(day)
  await day.getByTestId('gold').waitFor()
  await go(day, [0.2, 0.5, 0.6], [0, 0, 0], 4)
  check(true, 'trận hôm nay vào đánh được')
  await shot(day, 'day')
  await day.close()
  for (const [id, name] of [['3', 'ho'], ['7', 'rung'], ['16', 'tuong']]) {
    const other = await open(await phoneSet(), `màn ${id}`, PAGE)
    await other.evaluate(() => localStorage.setItem('wv-ar-chien-dich', JSON.stringify(Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, 1])))))
    await other.reload()
    await other.getByRole('button', { name: new RegExp(`^Màn ${id}: `) }).click()
    await film(other)
    await other.getByRole('button', { name: `Vào màn ${id}` }).click()
    await scan(other)
    await other.getByTestId('gold').waitFor()
    await go(other, [0.12, 0.5, 0.5], [0.12, 0, 0], 5)
    check(true, `màn ${id} vẽ được địa hình`)
    await shot(other, name)
    await other.close()
  }
}

async function puzzle() {
  const page = await open(await phoneSet(), 'xếp quân', PAGE)
  await page.getByRole('button', { name: 'Xếp quân' }).click()
  await noSideScroll(page, 'trang câu đố')
  await page.screenshot({ path: `${SHOTS ?? '/tmp'}/cau-do.png`, fullPage: true })
  await film(page)
  await page.getByRole('button', { name: 'Vào câu đố 1' }).click()
  await scan(page)
  await page.getByTestId('how').waitFor()
  await go(page, [-0.1, 0.5, 0.42], [-0.12, 0, 0], 4)
  await shot(page, 'array-empty')
  const field = page.getByTestId('array-field')
  const army = async () => Number(/quân (\d+)/.exec(await page.getByText(/quân \d+\//).innerText())?.[1])
  await page.getByRole('button', { name: /^Chọn Ném lao/ }).click()
  const box = await field.boundingBox()
  const at = (x, y) => [box.x + box.width * x, box.y + box.height * y]
  await page.mouse.click(...at(0.3, 0.42))
  check(await until(async () => (await army()) === 1), 'chạm vào sân là có lính')
  await page.mouse.move(...at(0.14, 0.34))
  await page.mouse.down()
  await page.mouse.move(...at(0.24, 0.54), { steps: 12 })
  await page.mouse.up()
  check(await until(async () => (await army()) >= 3), 'quét ngón tay thì xếp được cả hàng')
  await page.mouse.click(...at(0.9, 0.42))
  await shot(page, 'array')
  const before = await army()
  await page.getByRole('button', { name: 'Xếp giúp' }).click()
  await until(async () => (await army()) >= before)
  await page.getByRole('button', { name: 'Đánh!' }).click()
  await page.waitForTimeout(3200)
  await page.getByRole('button', { name: /Tua nhanh/ }).click()
  await page.waitForTimeout(400)
  await shot(page, 'array-fight')
  await page.getByTestId('result').waitFor({ timeout: 180000 })
  check(true, 'đánh xong có kết quả')
  await shot(page, 'array-result')
  await page.getByRole('button', { name: 'Xếp lại' }).click()
  check(await until(async () => (await army()) >= before), 'xếp lại vẫn còn đội hình cũ')
  await page.close()
}

async function waves() {
  const page = await open(await phoneSet(), 'sinh tồn', PAGE)
  await page.getByRole('button', { name: 'Xếp quân' }).click()
  await page.getByRole('button', { name: /Câu đố hôm nay/ }).click()
  check(/Mỗi ngày một câu/.test(await page.getByTestId('mission').innerText()), 'có câu đố hôm nay')
  await noSideScroll(page, 'câu đố hôm nay')
  await page.screenshot({ path: `${SHOTS ?? '/tmp'}/hom-nay.png`, fullPage: true })
  await page.getByRole('button', { name: 'Chiến dịch' }).click()
  await page.getByRole('button', { name: /^.*Sinh tồn/ }).click()
  await film(page)
  await page.getByRole('button', { name: 'Vào sinh tồn' }).click()
  await scan(page)
  await page.getByTestId('gold').waitFor()
  await go(page, [-0.35, 0.5, 0.5], [-0.4, 0, 0], 4)
  await page.getByRole('button', { name: 'Chụp ảnh' }).click()
  const photo = page.getByRole('dialog', { name: 'Ảnh vừa chụp' })
  await photo.waitFor()
  // The camera's picture is in it as well as the game's, not just black.
  const colours = await photo.getByRole('img').evaluate(async (img) => {
    await img.decode()
    const c = document.createElement('canvas')
    c.width = c.height = 40
    const g = c.getContext('2d')
    g.drawImage(img, 0, 0, 40, 40)
    const { data } = g.getImageData(0, 0, 40, 40)
    const at = (x, y) => Array.from(data.slice((y * 40 + x) * 4, (y * 40 + x) * 4 + 3))
    return { size: [img.naturalWidth, img.naturalHeight], top: at(20, 4), middle: at(20, 20) }
  })
  check(Math.max(...colours.top) > 40 && Math.max(...colours.middle) > 40 && colours.size[1] > 1500, `ảnh có cả phòng thật lẫn trận đấu (${JSON.stringify(colours)})`)
  await shot(page, 'photo')
  const [download] = await Promise.all([page.waitForEvent('download'), photo.getByRole('link', { name: 'Lưu ảnh' }).click()])
  check(/^chien-tranh-tren-ban-\d+\.jpg$/.test(download.suggestedFilename()), 'lưu được ảnh')
  await photo.getByRole('button', { name: 'Chơi tiếp' }).click()
  check(await until(async () => page.getByText('Đợt 1', { exact: true }).first().isVisible(), 60000), 'đợt 1 kéo tới')
  await shot(page, 'wave')
  // Cards come with every other wave, and the battle waits for the choice.
  const offer = page.getByRole('dialog', { name: /chọn một thẻ/ })
  const take = async (nr) => {
    const card = offer.getByRole('button').nth(nr)
    await until(async () => card.isEnabled(), 5000)
    const name = (await card.innerText()).split('\n')[0]
    await card.click()
    return name
  }
  await offer.waitFor()
  check((await offer.getByRole('button').count()) === 3, 'đợt 1 có ba thẻ để chọn')
  await noSideScroll(page, 'chọn thẻ')
  await shot(page, 'cards')
  const clock = () => page.getByText(/^\d+:\d\d$/).first().innerText()
  const stood = await clock()
  await page.waitForTimeout(2500)
  check((await clock()) === stood, 'trận chờ tới khi chọn xong')
  const took = await take(1)
  check(await until(async () => !(await offer.count())), `lấy thẻ ${took} thì trận chạy tiếp`)
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('button', { name: /Tốc độ trận: thường/ }).click()
  await shot(page, 'menu-fast')
  await page.getByRole('button', { name: 'Đóng', exact: true }).click()
  check(await until(async () => page.getByRole('img', { name: 'Đang chạy nhanh gấp đôi' }).isVisible()), 'chỉnh trận chạy nhanh gấp đôi')
  // Nobody defends: it ends by itself, with a record.
  for (let i = 0; i < 400 && !(await page.getByTestId('result').count()); i++) {
    if (await offer.count()) {
      if (i) await shot(page, 'cards-more')
      await take(0).catch(() => undefined)
    }
    await page.waitForTimeout(700)
  }
  await page.getByTestId('result').waitFor({ timeout: 5000 })
  check((await page.getByRole('list', { name: 'Thẻ đang có' }).count()) === 1, 'hết trận thấy các thẻ đã lấy')
  check(/Đợt \d+/.test(await page.getByTestId('result').innerText()) && await page.getByText('Kỷ lục mới!').isVisible(), 'thành sập thì báo số đợt và kỷ lục')
  await shot(page, 'wave-over')
  await page.getByRole('button', { name: 'Chọn màn' }).click()
  check(await until(async () => page.getByText(/Kỷ lục: đợt \d+/).isVisible()), 'trang đầu nhớ kỷ lục')
  await page.getByText('Huy chương', { exact: true }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${SHOTS ?? '/tmp'}/huy-chuong.png`, fullPage: true })
  await page.close()
}

/** Every picture of looking for the sheet: nothing there, one corner of it, and the whole of it. */
async function look() {
  const page = await open(await phoneSet(), 'quét giấy', PAGE)
  await page.getByRole('button', { name: 'Trận tự do' }).click()
  await film(page)
  await go(page, [-0.25, 0.75, 0.9], [0.6, 1.2, -2], 0.3)
  await page.getByRole('button', { name: 'Đấu với máy' }).click()
  await page.getByText('Đưa tờ giấy vào khung').waitFor()
  await shot(page, 'scan-empty')
  await fits(page, 'quét giấy', check, (name) => shot(page, name), { aims: false })
  check(await page.getByText('Vẫn chưa thấy tờ giấy').waitFor({ timeout: 12000 }).then(() => true, () => false), 'lâu không thấy giấy thì nói rõ cần làm gì')
  await go(page, [-0.1, 0.75, 1.9], [0, 0.4, -0.3], 1)
  await shot(page, 'scan-far')
  const from = Date.now()
  await go(page, [-0.1, 0.75, 0.5], [0, 0, 0], 1.5)
  for (let i = 0; i < 12 && !(await page.locator('[data-phase="build"]').count()); i++) { await shot(page, `scan-${i}`); await page.waitForTimeout(60) }
  await page.locator('[data-phase="build"]').waitFor()
  check(Date.now() - from < 6000, `đưa máy vào giấy rồi giữ yên là vào trận: ${((Date.now() - from) / 1000).toFixed(1)} giây`)
  await shot(page, 'scan-in')
  await page.close()
}

async function two() {
  const ctx = await phoneSet()
  const host = await open(ctx, 'chủ phòng', PAGE)
  await host.getByLabel('Tên của bạn').fill('Tí')
  await host.getByRole('button', { name: 'Tạo phòng đấu' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  const guest = await open(ctx, 'khách', `${PAGE}?phong=${code}`)
  await guest.getByLabel('Tên của bạn').fill('Sửu')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  const knocked = Date.now()
  await host.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  check(Date.now() - knocked < 3000, `vào phòng mất ${((Date.now() - knocked) / 1000).toFixed(1)} giây`)
  await guest.getByRole('list', { name: 'Người trong phòng' }).getByText('Tí').waitFor()
  check(true, 'hai máy thấy nhau trong phòng')
  await noSideScroll(host, 'phòng đấu')
  const road = (page, text) => page.getByTestId('net-road').getByText(text).waitFor({ timeout: 15000 }).then(() => true, () => false)
  check((await road(host, /nối thẳng hai máy/)) && (await road(guest, /nối thẳng hai máy/)), 'hai máy tự chuyển sang nối thẳng')
  await shot(host, 'road-direct')
  await host.getByRole('button', { name: 'Internet' }).click()
  check((await road(host, /đi qua Internet/)) && (await road(guest, /đi qua Internet/)), 'chủ phòng chọn Internet thì cả hai đi vòng qua máy chủ')
  check((await host.getByRole('button', { name: 'Internet' }).getAttribute('aria-pressed')) === 'true', 'nút Internet sáng lên')
  await host.bringToFront()
  await host.waitForTimeout(500)
  await shot(host, 'road-net')
  await host.reload()
  await guest.getByText(/Mất kết nối|Đang nối/).first().waitFor({ timeout: 4000 }).catch(() => undefined)
  check((await road(host, /đi qua Internet/)) && (await until(async () => (await host.getByRole('list', { name: 'Người trong phòng' }).getByRole('listitem').count()) === 2)), 'chủ phòng tải lại trang: lựa chọn còn đó, khách tự quay lại')
  await host.getByRole('button', { name: 'Cùng Wi-Fi' }).click()
  check(await road(guest, /nối thẳng hai máy/), 'chọn Cùng Wi-Fi thì nối thẳng lại')
  await shot(guest, 'room')
  await film(host)
  await film(guest)
  await host.getByRole('button', { name: 'Vào trận' }).click()
  await scan(host, 1)
  check(await host.getByText('Sửu chưa vào trận').isVisible(), 'chủ phòng vào trước thì được báo đang chờ ai')
  await shot(host, 'waiting')
  await guest.getByRole('button', { name: 'Vào trận' }).click()
  await scan(guest, -1)
  await Promise.all([host.getByTestId('gold').waitFor(), guest.getByTestId('gold').waitFor()])
  check(await until(async () => (await gold(guest)) > 150 && (await gold(host)) > 150), 'đủ hai người thì vào trận trên cả hai máy')
  await buy(guest, 'Chuỳ gỗ')
  await buy(host, 'Ném lao')
  check(await until(async () => (await army(guest)) === 1 && (await army(host)) === 1), 'mỗi bên ra lính của mình')
  await guest.getByRole('button', { name: 'Tấn công' }).click()
  check(await until(async () => (await guest.getByRole('button', { name: 'Tấn công' }).getAttribute('aria-pressed')) === 'true'), 'lệnh của khách được chủ phòng nhận')
  await Promise.all([go(host, [-0.5, 0.45, 0.45], [0, 0, 0], 5), go(guest, [0.5, 0.45, -0.45], [0, 0, 0], 5)])
  // Or he is out of the picture before a finger gets to him.
  await guest.getByRole('button', { name: 'Giữ' }).click()
  check(await until(async () => /thả/.test(await drag(guest, [0.5, 0.42]))), 'khách kéo được lính của mình')
  await shot(host, 'host')
  await shot(guest, 'guest')
  await guest.getByRole('button', { name: 'Thoát' }).click()
  await host.getByText('Sửu chưa vào trận').waitFor()
  check(true, 'khách ra ngoài thì trận chờ')
  await guest.getByRole('button', { name: 'Rời phòng' }).click()
  await host.getByText('Chờ đối thủ vào phòng').waitFor()
  check(true, 'khách rời phòng thì chủ phòng chờ người mới')
  await ctx.close()
}

/** The maps that no battle of the campaign is fought on. */
async function maps() {
  for (const [name, id] of [['Đồi tuyết', 'tuyet'], ['Sa mạc', 'cat']]) {
    const page = await open(await phoneSet(), name, PAGE)
    await page.getByRole('button', { name: 'Trận tự do' }).click()
    await page.getByRole('button', { name: new RegExp(name) }).click()
    await noSideScroll(page, `chọn bản đồ ${name}`)
    await film(page)
    await page.getByRole('button', { name: 'Đấu với máy' }).click()
    await scan(page)
    await page.getByTestId('gold').waitFor()
    await until(async () => (await gold(page)) > 120)
    await buy(page, 'Chuỳ gỗ')
    check(await until(async () => (await army(page)) >= 1), `${name}: vào trận, lính ra sân`)
    await go(page, [-0.1, 0.62, 0.5], [0, 0, 0], 4)
    await shot(page, `map-${id}`)
    await go(page, [-0.35, 0.22, 0.4], [-0.05, 0.02, 0], 4)
    await shot(page, `map-${id}-near`)
    await page.close()
  }
}

/** The room switched off: a night sky behind the board, in the photo too, and still there the next time. */
async function sky() {
  const ctx = await phoneSet()
  const page = await open(ctx, 'tắt nền', PAGE)
  await page.getByRole('button', { name: 'Trận tự do' }).click()
  await film(page)
  await page.getByRole('button', { name: 'Đấu với máy' }).click()
  await scan(page)
  await page.getByTestId('gold').waitFor()
  const dark = async (png) => page.evaluate(async (url) => {
    const image = await createImageBitmap(await (await fetch(url)).blob())
    const c = new OffscreenCanvas(image.width, image.height)
    const g = c.getContext('2d')
    g.drawImage(image, 0, 0)
    // A strip near the top, between the buttons and the board: room or sky.
    const { data } = g.getImageData(image.width * 0.05, image.height * 0.2, image.width * 0.7, image.height * 0.06)
    let sum = 0
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2]
    return sum / (data.length / 4) / 3
  }, png)
  const seen = async () => dark(`data:image/png;base64,${(await page.screenshot()).toString('base64')}`)
  await page.getByRole('button', { name: 'Bỏ qua' }).click()
  await go(page, [0.1, 0.4, 0.75], [0, 0.05, 0], 4)
  const room = await seen()
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  const toggle = page.getByRole('switch', { name: /Tắt nền camera/ })
  check((await toggle.getAttribute('aria-checked')) === 'false', 'bảng tuỳ chọn có nút tắt nền, lúc đầu đang tắt')
  await shot(page, 'sky-menu')
  await toggle.click()
  await noSideScroll(page, 'bảng tuỳ chọn có nút tắt nền')
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.waitForTimeout(1500)
  await shot(page, 'sky')
  const night = await seen()
  check(room > 90 && night < 60, `tắt nền thì căn phòng biến mất (độ sáng ${Math.round(room)} → ${Math.round(night)})`)
  await page.getByRole('button', { name: 'Chụp ảnh' }).click()
  const photo = page.getByRole('img', { name: 'Ảnh vừa chụp' })
  await photo.waitFor()
  check((await dark(await photo.getAttribute('src'))) < 60, 'ảnh chụp cũng là trời đêm')
  await shot(page, 'sky-photo')
  await page.getByRole('button', { name: 'Chơi tiếp' }).click()
  await go(page, [-0.35, 0.16, 0.5], [0.1, 0.06, 0], 4)
  await shot(page, 'sky-low')
  await go(page, [0, 1.1, 0.35], [0, 0, 0], 4)
  await shot(page, 'sky-above')
  // Smoothed edges or not, in the middle of a battle: another canvas, the same battle, and no new scan.
  const look = () => page.locator('[data-phase] > canvas').last().evaluate((c) => c.getContext('webgl2').getContextAttributes().antialias)
  const pick = async (name) => {
    await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
    await page.getByRole('group', { name: 'Đồ hoạ game' }).getByRole('button', { name }).click()
    if (name === 'Nhẹ') await shot(page, 'graphics-menu')
    await page.getByRole('button', { name: 'Đóng' }).click()
    await page.waitForTimeout(1200)
    return look()
  }
  const first = await look()
  const light = await pick('Nhẹ')
  await shot(page, 'graphics-light')
  const fine = await pick('Nét nhất')
  await shot(page, 'graphics-fine')
  check(first && !light && fine, `đổi đồ hoạ giữa trận: khử răng cưa đổi theo (${[first, light, fine].join(' → ')})`)
  check(await page.locator('[data-phase="build"]').count() === 1 && /^\d+:\d\d$/.test(await page.getByText(/^\d+:\d\d$/).first().innerText()), 'đổi đồ hoạ xong trận vẫn đi tiếp, không phải quét lại')
  await pick('Đẹp')
  // Kept for the next battle, but the sheet is looked for in the room as it is.
  await page.reload()
  await page.getByRole('button', { name: 'Trận tự do' }).click()
  await film(page)
  await page.getByRole('button', { name: 'Đấu với máy' }).click()
  await page.locator('[data-phase="scan"]').waitFor()
  check((await page.getByTestId('sky').evaluate((el) => getComputedStyle(el).opacity)) === '0', 'lúc quét giấy vẫn thấy căn phòng')
  await scan(page)
  check(await until(async () => (await page.getByTestId('sky').evaluate((el) => getComputedStyle(el).opacity)) === '1'), 'quét xong thì trời đêm hiện lại, không phải chọn lần nữa')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('switch', { name: /Tắt nền camera/ }).click()
  await page.getByRole('button', { name: 'Đóng' }).click()
  check(await until(async () => (await seen()) > 90), 'bật nền lại thì thấy căn phòng')
  await page.close()
}

/** Two in one castle against the waves. */
async function duo() {
  const ctx = await phoneSet()
  const host = await open(ctx, 'chủ phòng', PAGE)
  await host.getByLabel('Tên của bạn').fill('Tí')
  await host.getByRole('button', { name: 'Tạo phòng đấu' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  await host.getByRole('button', { name: 'Cùng giữ thành' }).click()
  const guest = await open(ctx, 'khách', `${PAGE}?phong=${code}`)
  await guest.getByLabel('Tên của bạn').fill('Sửu')
  await guest.getByRole('button', { name: 'Vào phòng' }).click()
  await host.getByRole('list', { name: 'Người trong phòng' }).getByText('Sửu').waitFor()
  await noSideScroll(host, 'phòng cùng giữ thành')
  await host.screenshot({ path: `${SHOTS ?? '/tmp'}/duo-lobby.png`, fullPage: true })
  await film(host)
  await film(guest)
  await host.getByRole('button', { name: 'Vào trận' }).click()
  await scan(host, 1)
  await guest.getByRole('button', { name: 'Vào trận' }).click()
  await scan(guest, 1)
  await Promise.all([host.getByTestId('gold').waitFor(), guest.getByTestId('gold').waitFor()])
  // Nothing can be bought while it still counts down.
  await until(async () => (await gold(guest)) > 350 && (await gold(host)) > 350, 20000)
  await buy(host, 'Ném lao')
  await buy(guest, 'Chuỳ gỗ')
  check(await until(async () => (await army(host)) >= 2 && (await army(guest)) >= 2, 30000), 'hai người mua lính vào cùng một đạo quân')
  await Promise.all([go(host, [-0.5, 0.45, 0.45], [0, 0, 0], 5), go(guest, [-0.5, 0.45, -0.45], [0, 0, 0], 5)])
  const mine = host.getByRole('dialog', { name: /chọn một thẻ/ })
  const theirs = guest.getByRole('dialog', { name: /Tí đang chọn thẻ/ })
  await Promise.all([mine.waitFor({ timeout: 90000 }), theirs.waitFor({ timeout: 90000 })])
  check(await theirs.getByRole('button').first().isDisabled(), 'chủ phòng chọn thẻ trước, khách thấy và chờ')
  await shot(guest, 'duo-wait')
  await shot(host, 'duo-pick')
  const card = mine.getByRole('button').first()
  await until(async () => card.isEnabled(), 5000)
  await card.click()
  check(await until(async () => !(await mine.count()) && !(await theirs.count())), 'chọn xong thì cả hai máy chạy tiếp')
  const next = guest.getByRole('dialog', { name: /chọn một thẻ/ })
  await next.waitFor({ timeout: 120000 })
  const second = next.getByRole('button').first()
  await until(async () => second.isEnabled(), 5000)
  await second.click()
  check(await until(async () => !(await next.count())), 'lượt sau tới khách chọn')
  for (let i = 0; i < 200 && !(await host.getByTestId('result').count()); i++) {
    for (const d of [mine, next]) if (await d.count()) await d.getByRole('button').first().click({ timeout: 3000 }).catch(() => undefined)
    await host.waitForTimeout(700)
  }
  check(/Đợt \d+/.test(await host.getByTestId('result').innerText()), 'thành sập thì báo số đợt')
  await shot(host, 'duo-over')
  await guest.getByRole('button', { name: 'Đánh lại' }).click()
  check(await until(async () => !(await host.getByTestId('result').count())), 'khách bấm đánh lại thì cả hai vào trận mới')
  await ctx.close()
}

try {
  if (WHO === 'one' || WHO === 'both') await alone()
  if (WHO === 'campaign' || WHO === 'both') await campaign()
  if (WHO === 'puzzle' || WHO === 'both') await puzzle()
  if (WHO === 'waves' || WHO === 'both') await waves()
  if (WHO === 'maps' || WHO === 'both') await maps()
  if (WHO === 'sky' || WHO === 'both') await sky()
  if (WHO === 'look' || WHO === 'both') await look()
  if (WHO === 'duo' || WHO === 'both') await duo()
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
