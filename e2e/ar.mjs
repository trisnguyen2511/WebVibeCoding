// Plays AR Xây Nhà with the real motion-tracking engine, a pretend room and the sheet the app itself hands out:
// scan the sheet, walk around the house, look up and build, look back at the sheet and read how far things drifted.
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:ar     # SLOW=1 on a computer with a GPU
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const SHOTS = process.env.SHOTS
/** Without a GPU the engine gets some 7 pictures a second instead of 30: walking slower makes up for it. */
const SLOW = Number(process.env.SLOW ?? 2)
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const PAGE = `${BASE}/tools/games/ar/xay-nha`

const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'vi-VN', serviceWorkers: 'block' })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
page.on('pageerror', (e) => problems.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|503|supabase/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 300)}`) })
let n = 0
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }) }
const file = (path, type) => ({ contentType: type, body: readFileSync(new URL(path, import.meta.url)) })
await page.route('**/__fake/room.js', (r) => r.fulfill(file('./ar-room.js', 'text/javascript')))
await page.route('**/__fake/three.*.js', (r) => r.fulfill(file(`../node_modules/three/build/${r.request().url().split('/').pop()}`, 'text/javascript')))
const noSideScroll = async (where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where}: không tràn ngang`)
const go = (eye, at, seconds) => page.evaluate(([e, a, s]) => window.__go(e, a, s), [eye, at, seconds * SLOW])
const blocks = async () => page.evaluate(() => JSON.parse(localStorage.getItem('wv-ar-xay-nha')).blocks.length / 2)

try {
  await page.goto(`${BASE}/tools/games/ar`)
  await page.getByText('Nhiệm vụ hôm nay').waitFor()
  check((await page.locator('a[href^="/tools/games/ar/"]').count()) === 10, 'mục AR: bảy game chơi được, ba nhiệm vụ hôm nay')
  await noSideScroll('mục AR')
  await shot('hub')
  await page.getByRole('link', { name: /Xây Nhà Quanh Mình/ }).last().click()
  await page.getByRole('button', { name: 'Tải PDF để in' }).waitFor()
  await noSideScroll('trang đầu')
  await shot('home')

  const film = async () => {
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
  await film()

  await page.getByRole('button', { name: '50 cm' }).click()
  await page.getByRole('button', { name: 'Bắt đầu với nhà mẫu chưa nóc' }).click()
  await page.locator('[data-phase="scan"]').waitFor()
  check((await page.evaluate(() => window.__asked)) >= 2, 'xin quyền cảm biến ngay lúc bấm Bắt đầu')
  await page.getByText('Thấy tờ giấy rồi').waitFor()
  check(true, 'engine thật đã chạy và đọc được tờ giấy')
  await shot('scan')
  const round = async () => {
    for (let i = 0; i < 4 && !(await page.locator('[data-phase="build"]').count()); i++) {
      await go([0.3, 0.8, 0.55], [0, 0, 0], 3.5)
      await go([-0.3, 0.75, 0.6], [0, 0, 0], 3.5)
    }
    await page.locator('[data-phase="build"]').waitFor()
  }
  await round()
  check(true, 'quét xong, vào màn xây')
  await page.waitForTimeout(500)
  await shot('build-start')

  // Straight from the sheet, head back: the top of the wall is where a roof starts.
  await go([-0.2, 1.3, 0.3], [1.75, 1.8, 0.3], 5)
  await shot('look-up')
  const before = await blocks()
  await page.getByRole('button', { name: 'Đặt khối' }).dispatchEvent('pointerdown', { pointerId: 1 })
  await go([-0.2, 1.3, 0.3], [1.75, 1.8, -0.9], 2)
  await page.getByRole('button', { name: 'Đặt khối' }).dispatchEvent('pointerup', { pointerId: 1 })
  await page.waitForTimeout(300)
  await shot('roof')
  check((await blocks()) > before, `ngước lên, giữ nút Đặt và lia máy thì xây được nóc (${before} → ${await blocks()})`)
  await page.getByRole('button', { name: 'Hoàn tác' }).click()

  // A lamp post ready made, and a wall in one sweep, inside the house.
  const empty = await blocks()
  await page.getByRole('button', { name: 'Đồ sẵn' }).click()
  await page.getByRole('button', { name: 'Cột đèn' }).click()
  await go([-0.2, 1.3, 0.6], [0.5, 0, -0.5], 3)
  await shot('stamp')
  await page.getByRole('button', { name: 'Đặt Cột đèn' }).click()
  await page.waitForTimeout(300)
  check((await blocks()) === empty + 5, `đặt đồ dựng sẵn một chạm (${empty} → ${await blocks()})`)
  await page.getByRole('button', { name: 'Mèo', exact: true }).click()
  await page.getByRole('button', { name: 'Thả Mèo' }).click()
  await page.getByRole('button', { name: 'Chó', exact: true }).click()
  await page.getByRole('button', { name: 'Thả Chó' }).click()
  check(await page.getByText('Chó đã vào nhà').isVisible(), 'thả được thú nuôi')
  await page.waitForTimeout(3000)
  await shot('pets')
  await page.getByRole('button', { name: 'Tường', exact: true }).click()
  await page.getByRole('button', { name: 'Vàng', exact: true }).click()
  await go([-0.2, 1.3, 0.6], [-0.9, 0, -0.5], 3)
  const put = page.getByRole('button', { name: 'Đặt cả vùng' })
  await put.dispatchEvent('pointerdown', { pointerId: 1 })
  await go([-0.2, 1.3, 0.6], [0.1, 1.2, -0.9], 3)
  await page.waitForTimeout(400)
  const said = await page.getByText(/× .* khối/).innerText().catch(() => '')
  await shot('sweep')
  await put.dispatchEvent('pointerup', { pointerId: 1 })
  await page.waitForTimeout(300)
  check((await blocks()) > empty + 7, `giữ rồi lia máy thì dựng cả bức tường (${said}; ${await blocks()} khối)`)
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('button', { name: 'Ban đêm' }).click()
  await page.waitForTimeout(500)
  await shot('night')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  const menu = page.getByRole('dialog')
  await menu.getByLabel('Tên nhà').fill('Nhà thử')
  await menu.getByRole('button', { name: 'Cất lại' }).click()
  check(await menu.getByText('Nhà thử', { exact: true }).isVisible(), 'cất được nhà để xây nhà khác')
  await shot('shelf')
  await page.getByRole('button', { name: 'Trở lại ban ngày' }).click()
  await page.getByRole('button', { name: 'Hoàn tác' }).click()
  await page.getByRole('button', { name: 'Hoàn tác' }).click()
  await page.waitForTimeout(300)
  check((await blocks()) === empty, 'hoàn tác lấy lại cả mảng một lần')
  await page.getByRole('button', { name: 'Từng khối' }).click()

  // Out of the house and around it, never looking at the sheet.
  const start = await blocks()
  await go([2.6, 1.5, 2.6], [0, 0.5, 0], 6)
  await shot('outside')
  await page.getByRole('button', { name: 'Đặt khối' }).dispatchEvent('pointerdown', { pointerId: 1 }).catch(() => undefined)
  await page.getByRole('button', { name: 'Đặt khối' }).dispatchEvent('pointerup', { pointerId: 1 })
  await page.waitForTimeout(300)
  // Depends on the engine keeping up with the walk, so told, not judged: too few pictures a second and it thinks we never left.
  console.log(`      ra ngoài nhà rồi đặt khối: ${start} → ${await blocks()}`)
  await go([-2.6, 1.5, 2.6], [-3.4, 1.6, -1], 8)
  // Back to the sheet: the game must notice, say how far off it was, and correct it.
  await go([0.1, 0.9, 0.6], [0, 0, 0], 5)
  await page.waitForTimeout(1500)
  await shot('return')
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  const row = await page.getByRole('dialog').locator('li').last().innerText()
  const off = Number(/([\d.]+) cm/.exec(row)?.[1])
  // How much depends on how many pictures a second this computer manages, so the number is printed, not judged.
  check(Number.isFinite(off), `rời giấy rồi nhìn lại thì báo độ lệch: ${row.replace(/\s+/g, ' ')}`)
  console.log('     ', await page.getByRole('dialog').getByText('mất bám').innerText())
  const pick = (who, rate) => page.getByRole('group', { name: `${who}, hình mỗi giây` }).getByRole('button', { name: rate, exact: true }).click()
  await pick('Camera', '60')
  await pick('Camera', '30')
  const asked = await page.evaluate(() => window.__filmed)
  check(asked.width.ideal === 480 && asked.height.ideal === 640 && asked.frameRate.ideal === 30, 'đổi camera 60 rồi 30 hình/giây, giữ nguyên cỡ hình')
  await pick('Game', '30')
  check((await page.evaluate(() => JSON.parse(localStorage.getItem('wv-ar-fps')))).game === 30, 'nhớ lựa chọn hình mỗi giây')
  await pick('Game', 'Cao nhất')
  await shot('menu')
  await page.getByRole('button', { name: 'Đóng', exact: true }).click()
  // The whole house as a model next to the sheet, built on from above, and back.
  await page.getByRole('button', { name: 'Thu nhỏ' }).click()
  await go([0.1, 0.55, 0.62], [0.02, 0.03, 0], 2)
  await page.waitForTimeout(1500)
  await shot('toy')
  const small = await blocks()
  await page.getByRole('button', { name: 'Đặt khối' }).dispatchEvent('pointerdown', { pointerId: 1 })
  await page.getByRole('button', { name: 'Đặt khối' }).dispatchEvent('pointerup', { pointerId: 1 })
  await page.waitForTimeout(400)
  check((await blocks()) > small, 'thu nhỏ rồi vẫn xây được')
  // The house builds itself again, and the film of it comes by itself.
  await page.getByRole('button', { name: 'Tuỳ chọn' }).click()
  await page.getByRole('button', { name: 'Quay nhà tự mọc' }).click()
  await page.waitForTimeout(1800)
  await shot('grow-early')
  await page.waitForTimeout(3500)
  await shot('grow-late')
  await page.getByText('Video chỉ nằm trên máy này').waitFor({ timeout: 60000 })
  check(true, 'nhà tự mọc lên, xong là có video')
  await shot('grow-film')
  await page.getByRole('button', { name: 'Chơi tiếp' }).click()
  check(await page.getByRole('button', { name: 'Đặt khối' }).isVisible(), 'nhà mọc xong thì xây tiếp được')
  await page.waitForTimeout(600)
  await shot('grown')
  await page.getByRole('button', { name: 'Vào trong nhà' }).click()
  await page.waitForTimeout(2500)
  await shot('life-size')
  // A night watch: they come, some are chased off, then nobody minds the fire any more.
  await page.getByRole('button', { name: 'Canh đêm' }).click()
  const foes = async () => Number(/\d+/.exec(await page.getByTestId('foes').innerText())?.[0])
  const all = await foes()
  check(all === 7 && (await page.getByRole('button', { name: 'Đặt khối' }).count()) === 0, `canh đêm: ${all} con sắp tới, nút xây nhường chỗ`)
  await noSideScroll('canh đêm')
  for (let i = 0; i < 90 && (await foes()) === all; i++) {
    // At all corners of the screen: whoever is near one of these spots is hit.
    for (const [x, y] of [[0.5, 0.45], [0.3, 0.4], [0.7, 0.4], [0.5, 0.35], [0.2, 0.5], [0.8, 0.5]]) await page.mouse.click(390 * x, 844 * y)
    if (i === 12) await shot('night')
    await page.waitForTimeout(400)
  }
  check((await foes()) < all, 'chạm vào quái thì xua được')
  await shot('night-hit')
  await page.getByTestId('night-over').waitFor({ timeout: 240000 })
  await shot('night-over')
  check(/Lửa tắt/.test(await page.getByTestId('night-over').innerText()), 'bỏ mặc thì lửa tắt')
  await page.getByRole('button', { name: 'Xây thêm' }).click()
  check(await page.getByRole('button', { name: 'Đặt khối' }).isVisible(), 'hết đêm thì xây tiếp được')
  await page.getByRole('button', { name: 'Thoát' }).click()
  await page.getByRole('button', { name: /Xây tiếp/ }).waitFor()
  check(await page.getByText('Nhà thử', { exact: true }).isVisible(), 'thoát ra vẫn giữ công trình, thấy cả nhà đã cất')
  await page.getByText('Nhà thử', { exact: true }).scrollIntoViewIfNeeded()
  await shot('kept')
  // A friend's link: a small brick hut with a lamp on top. What stands here now goes to the shelf.
  await page.goto(`${BASE}/tools/games/ar/xay-nha?nha=Ch%C3%B2i%20g%E1%BA%A1ch~25~-1.0.-1.3.4.3~E4AE4E4AE4J9A4MA4`)
  await page.getByRole('button', { name: 'Nhận nhà' }).waitFor()
  await shot('gift')
  await page.getByRole('button', { name: 'Nhận nhà' }).click()
  check(await page.getByRole('button', { name: 'Xây tiếp (26 khối)' }).isVisible() && await page.getByText('Nhà đang xây dở').isVisible(), 'nhận nhà bạn gửi, nhà cũ vào kho')
  await shot('received')
  await film()
  await page.getByRole('button', { name: 'Xây tiếp (26 khối)' }).click()
  await page.getByText('Thấy tờ giấy rồi').waitFor()
  // A small hut is up in no time, so the button is watched for while the sheet is still being read.
  const rose = page.getByRole('button', { name: 'Dựng xong luôn' }).waitFor({ timeout: 90000 }).then(() => true, () => false)
  await round()
  check(await rose, 'nhà bạn gửi tự mọc lên khi mở lần đầu')
  await page.waitForTimeout(700)
  await shot('gift-grows')
  await page.getByRole('button', { name: 'Đặt khối' }).waitFor()
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.split('\n')[0]}`)
  await shot('fail')
  const trouble = page.getByTestId('trouble')
  if (await trouble.count()) problems.push(`màn lỗi: ${await trouble.innerText()}`)
} finally {
  await browser.close()
}

if (problems.length) {
  console.log(`\n${problems.length} lỗi:`)
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nỔn hết.')
