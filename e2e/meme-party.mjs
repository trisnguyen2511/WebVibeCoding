// Plays a whole match of Meme Khó Đỡ in real browsers: N phones + one TV.
//   MEME_PARTY_STORE=memory npx next start -p 3100 &
//   BASE=http://localhost:3100 PLAYERS=4 SHOTS=./e2e-shots npm run e2e:meme-party
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const PLAYERS = Number(process.env.PLAYERS ?? 4)
const SHOTS = process.env.SHOTS
const THEME = process.env.THEME ?? 'dark'
const STORY = process.env.STORY === '1'
const HAND = Number(process.env.HAND ?? 6)
const ROUNDS = Number(process.env.ROUNDS ?? 4)
if (SHOTS) mkdirSync(SHOTS, { recursive: true })

const NAMES = ['Tư Hết Tiền', 'Bé Ba Báo Đời', 'Mỏ Hỗn', 'Út Lì', 'Trùm Cuối', 'Cục Nợ', 'Sáu Bảnh Tỏn', 'Chúa Tể Ngủ Nướng']
const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch()
const phones = []

async function open(viewport, who, touch) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, locale: 'vi-VN' })
  await ctx.addInitScript((t) => localStorage.setItem('theme', t), THEME)
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|503/.test(m.text())) problems.push(`${who} console: ${m.text().slice(0, 200)}`) })
  return page
}
let n = 0
async function shot(page, name, fullPage = false) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png`, fullPage })
}
const each = (fn) => Promise.all(phones.map(fn))
const noSideScroll = async (page, where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where}: không tràn ngang`)

try {
  const host = await open({ width: 390, height: 844 }, 'host', true)
  phones.push(host)
  await host.goto(`${BASE}/tools/meme-party`)
  // The name filled in by React means the page is live, not just the server's HTML.
  await host.getByRole('button', { name: 'Gợi ý tên vui' }).click()
  await host.waitForFunction(() => document.querySelector('#mk-name').value !== '')
  await host.waitForTimeout(400)
  await shot(host, 'home', true)
  await noSideScroll(host, 'trang đầu')
  await host.getByRole('button', { name: /Xem kho meme/ }).click()
  const library = host.getByRole('dialog', { name: /^Kho meme: \d+ lá/ })
  const total = Number((await library.getAttribute('aria-label')).match(/\d+/)[0])
  let seen = 0
  for (const tab of await library.getByRole('group', { name: 'Gói meme' }).getByRole('button').all()) {
    await tab.click()
    seen += await library.locator('figure').count()
  }
  check(seen === total, `kho meme đủ ${total} lá`)
  await host.waitForTimeout(700)
  await shot(host, 'library')
  await noSideScroll(host, 'kho meme')
  await library.locator('figure').nth(2).click()
  await host.getByText(/^3\/\d+$/).waitFor()
  await host.waitForTimeout(400)
  await shot(host, 'library-card')
  await host.keyboard.press('Escape')
  check(await host.getByRole('dialog').count() === 1, 'Escape chỉ đóng lá đang xem')
  await library.getByLabel('Đóng').click()
  await host.getByLabel('Tên của bạn').fill(NAMES[0])
  await host.getByRole('button', { name: 'Tạo phòng mới' }).click()
  await host.waitForURL(/play\?code=\d{4}/)
  const code = new URL(host.url()).searchParams.get('code')
  // A new room starts with its settings: type both numbers, nudge one with the button, drop a meme pack.
  await host.getByRole('dialog', { name: 'Cài đặt trận' }).waitFor()
  await host.waitForTimeout(500)
  await shot(host, 'settings-new')
  await host.locator('#mk-hand').fill(String(HAND))
  await host.locator('#mk-rounds').fill(String(ROUNDS - 1))
  await host.getByRole('button', { name: 'Thêm số ván' }).click()
  await host.getByRole('button', { name: 'Bỏ chọn hết' }).click()
  check(await host.getByRole('button', { name: 'Chọn ít nhất 1 gói meme' }).isDisabled(), 'phải chọn ít nhất 1 gói meme')
  await host.getByRole('checkbox', { name: /Bựa/ }).click()
  await host.getByRole('button', { name: /Xem kho meme/ }).click()
  check(await library.getByRole('button', { name: /Bựa/ }).getAttribute('aria-pressed') === 'true', 'kho meme mở đúng gói đang chọn')
  await library.getByLabel('Đóng').click()
  await host.getByRole('checkbox', { name: /Meme Việt/ }).click()
  await host.waitForTimeout(300)
  await shot(host, 'settings-packs')
  await noSideScroll(host, 'cài đặt')
  await host.getByRole('button', { name: 'Xong' }).click()
  await host.getByText(`${ROUNDS} ván · mỗi người ${HAND} lá`).waitFor()
  await host.reload()
  await host.getByText('Meme Việt, 🤪 Bựa').waitFor()
  check(await host.getByRole('dialog').count() === 0, 'tải lại thì không mở cài đặt nữa')

  const tv = await open({ width: 1280, height: 720 }, 'tv', false)
  if (process.env.OLD_TV === '1') { // a TV browser around Chrome 94: no dvh, no container units
    await tv.route('**/*.css', async (route) => {
      const res = await route.fetch()
      await route.fulfill({ response: res, body: (await res.text()).replace(/\d+dvh/g, '1nope').replace(/container-type/g, 'x-nope') })
    })
  }
  await tv.goto(`${BASE}/tools/meme-party/screen?code=${code}`)
  await tv.getByText('Quét mã để vào').waitFor()

  for (let i = 1; i < PLAYERS; i++) {
    const p = await open(i === 1 ? { width: 360, height: 640 } : { width: 390, height: 844 }, NAMES[i], true)
    phones.push(p)
    await p.goto(`${BASE}/tools/meme-party?code=${code}`)
    await p.getByLabel('Tên của bạn').fill(NAMES[i])
    await p.getByRole('button', { name: 'Vào chơi' }).click()
    await p.getByText('phát bài...').waitFor()
  }
  await host.getByText(`${PLAYERS}/8`).waitFor()
  await host.getByRole('button', { name: /ván .*Đổi|ván/ }).first().click()
  await host.locator('#mk-rounds').waitFor()
  if (STORY) await host.getByRole('button', { name: /Kịch bản/ }).click()
  await host.waitForTimeout(400)
  await shot(host, 'settings')
  await host.getByRole('button', { name: 'Xong' }).click()
  if (!STORY) {
    await phones[1].getByLabel('Tình huống của bạn').fill('Tèo hứa trả nợ lần thứ 9, lần này có thề')
    await phones[1].getByRole('button', { name: 'Thêm' }).click()
    await phones[1].getByLabel('Xoá câu này').waitFor()
  }
  await host.waitForTimeout(1600)
  await shot(host, 'lobby', true)
  await shot(tv, 'tv-lobby')
  await noSideScroll(host, 'phòng chờ')
  await host.getByRole('button', { name: 'Phát bài, vô ván!' }).click()

  const gone = []
  for (let r = 0; r < ROUNDS; r++) {
    console.log(`ván ${r + 1}`)
    await each((p) => p.getByRole('button', { name: 'Sẵn sàng!' }).waitFor())
    // One card fewer every round, and new hands for all once they run out.
    const left = HAND - (r % HAND)
    const sizes = await each((p) => p.getByRole('group', { name: 'Bài trên tay' }).locator('figure').count())
    check(sizes.every((s) => s === left), `mỗi người ${left} lá`)
    check(await host.getByText(r % HAND ? `Còn ${left} lá trên tay` : `${left} lá bài của bạn`).count() === 1, 'tiêu đề đúng số lá')
    if (r % HAND) check(!(await phones[1].getByRole('group', { name: 'Bài trên tay' }).innerText()).includes(gone[1]), 'lá đã đánh không còn trên tay')
    if (r === 1) { await host.waitForTimeout(900); await shot(host, 'deal-kept'); await shot(tv, 'tv-kept') }
    if (r === 0) {
      await host.waitForTimeout(900)
      await shot(host, 'deal')
      await phones[1].getByRole('button', { name: 'Đổi bài' }).click()
      await phones[1].getByRole('button', { name: 'Đổi bài' }).waitFor({ state: 'detached' })
      check(true, 'đổi bài một lần')
    }
    await host.getByRole('button', { name: 'Sẵn sàng!' }).click()
    if (r === 0) { await host.waitForTimeout(1700); await shot(host, 'deal-waiting'); await shot(tv, 'tv-deal') }
    await Promise.all(phones.slice(1).map((p) => p.getByRole('button', { name: 'Sẵn sàng!' }).click()))
    await each((p) => p.getByText(/^Lá nào (nói thay lòng|trật lất)|chữ sẽ bị tráo/).waitFor())
    if (r === 0) { await host.waitForTimeout(800); await shot(host, 'pick'); await shot(phones[1], 'pick-small') ; await noSideScroll(phones[1], 'chọn bài 360px') }
    const lock = async (p, i) => {
      const hand = p.getByRole('group', { name: 'Bài trên tay' })
      const front = hand.locator('button[aria-current=true]')
      if (r === 0 && i === 0) {
        // Swipe left: the next card comes to the middle. Then the same card, large.
        const before = await front.getAttribute('aria-label')
        const box = await hand.boundingBox()
        await p.mouse.move(box.x + box.width * 0.6, box.y + 90)
        await p.mouse.down()
        await p.mouse.move(box.x + box.width * 0.6 - 60, box.y + 92, { steps: 6 })
        await shot(p, 'swiping')
        await p.mouse.move(box.x + box.width * 0.6 - 115, box.y + 92, { steps: 6 })
        await p.mouse.up()
        const after = await front.getAttribute('aria-label')
        check(before !== after && await p.getByRole('dialog').count() === 0, 'vuốt thì đổi lá, không mở nhầm')
        await p.waitForTimeout(400)
        await front.click()
        await p.waitForTimeout(600)
        await shot(p, 'viewer')
        await p.getByRole('dialog').getByRole('button', { name: 'Khoá lá này' }).click()
        return
      }
      if (i === 1 && r < 2) await p.getByRole('switch', { name: 'Chữ dưới hình' }).click() // off in the first round, back on in the second
      for (let k = 0; k < (i + r) % 3; k++) await p.getByRole('button', { name: 'Lá sau' }).click()
      if (r === 0 && i === 1) { await p.waitForTimeout(400); await shot(p, 'pick-plain') }
      const card = await front.getAttribute('aria-label')
      await p.getByRole('button', { name: 'Khoá lá này' }).click()
      gone[i] = card.replace(/^Lá \d+: /, '')
    }
    await lock(host, 0)
    if (r === 0) { await host.getByText('Đã khoá').waitFor(); await host.waitForTimeout(1700); await shot(host, 'locked'); await shot(tv, 'tv-pick') }
    await Promise.all(phones.slice(1).map((p, i) => lock(p, i + 1)))
    if (r === 0) { await tv.getByText('Chuẩn bị giơ bài').waitFor(); await shot(tv, 'tv-countdown'); await host.getByText('Chuẩn bị giơ bài').waitFor(); await shot(host, 'countdown') }
    await each((p) => p.getByRole('button', { name: 'Cười xong rồi' }).waitFor())
    if (r < 2) check(await phones[1].locator('figcaption').first().isVisible() === (r === 1), r ? 'bật lại chữ' : 'tắt chữ thì giơ lên không có chữ')
    if (r === 0) {
      await host.waitForTimeout(700)
      await shot(host, 'show')
      await host.getByRole('button', { name: 'Xoay' }).click()
      await host.waitForTimeout(500)
      await shot(host, 'show-turned')
      await host.getByRole('button', { name: 'Cả bàn' }).click()
      await host.waitForTimeout(700)
      await shot(host, 'show-table')
      await tv.waitForTimeout(500)
      await shot(tv, 'tv-show')
      if (process.env.REALTIME === '1') {
        await phones[1].getByRole('button', { name: 'Thả 😂' }).click()
        await tv.locator('.mk-fly').first().waitFor()
        check(true, 'emoji bay lên TV')
      }
      if (PLAYERS > 4) { await tv.waitForTimeout(6000); await shot(tv, 'tv-spotlight') }
    }
    await each((p) => p.getByRole('button', { name: 'Cười xong rồi' }).click())
    if (PLAYERS === 2) {
      await each((p) => p.getByRole('button', { name: 'Cười xỉu' }).waitFor())
      if (r === 0) await shot(host, 'duel')
      await host.getByRole('button', { name: 'Cười xỉu' }).click()
      await phones[1].getByRole('button', { name: 'Cười mỉm' }).click()
    } else {
      await each((p) => p.getByText(/^Lá nào (khó đỡ|trật lất) nhất\?/).waitFor())
      if (r === 0) { await host.waitForTimeout(400); await shot(host, 'vote'); await tv.waitForTimeout(1200); await shot(tv, 'tv-vote') }
      // Everyone votes for the first card they are offered: the host's, except the host.
      await each(async (p) => { await p.locator('figure').first().click(); await p.getByRole('button', { name: /^Vote cho/ }).click() })
    }
    await each((p) => p.getByText('Bảng điểm').waitFor())
    if (r === 0) { await host.waitForTimeout(900); await shot(host, 'result', true); await tv.waitForTimeout(700); await shot(tv, 'tv-result') }
    if (r === 1) { // reload in the middle: same seat, same place
      await phones[1].reload()
      await phones[1].getByText('Bảng điểm').waitFor()
      check(true, 'tải lại trang vẫn còn chỗ')
    }
    await host.getByRole('button', { name: r === ROUNDS - 1 ? 'Xem tổng kết' : 'Qua ván tiếp' }).click()
  }
  await each((p) => p.getByText('Album của trận').waitFor())
  await host.waitForTimeout(1200)
  await shot(host, 'final', true)
  await tv.getByText(/Vua Khó Đỡ|Đồng vô địch/).waitFor()
  await tv.waitForTimeout(800)
  await shot(tv, 'tv-final')
  await noSideScroll(host, 'tổng kết')
  const [file] = await Promise.all([host.waitForEvent('download').catch(() => null), host.evaluate(() => { navigator.canShare = undefined }).then(() => host.getByRole('button', { name: 'Lưu thành ảnh' }).first().click())])
  check(!!file, 'lưu ván thành ảnh')
  if (file && SHOTS) await file.saveAs(`${SHOTS}/${String(++n).padStart(2, '0')}-picture.jpg`)
  await host.getByRole('button', { name: 'Chơi trận nữa' }).click()
  await host.getByRole('button', { name: 'Phát bài, vô ván!' }).waitFor()
  if (PLAYERS > 2) {
    const leaver = phones[PLAYERS - 1]
    await leaver.getByRole('button', { name: 'Người chơi và rời phòng' }).click()
    await leaver.getByRole('button', { name: 'Rời phòng', exact: true }).click()
    await leaver.getByRole('button', { name: 'Rời phòng thiệt hả?' }).click()
    await leaver.getByRole('button', { name: 'Tạo phòng mới' }).waitFor()
    await host.getByText(`${PLAYERS - 1}/8`).waitFor()
    check(true, 'rời phòng')
  }
} catch (e) {
  problems.push(String(e).slice(0, 600))
  if (SHOTS) await Promise.all(phones.map((p, i) => p.screenshot({ path: `${SHOTS}/crash-${i}.png` }).catch(() => {})))
} finally {
  await browser.close()
}
console.log(problems.length ? `\n${problems.length} lỗi:\n- ${problems.join('\n- ')}` : '\nMọi thứ ổn')
process.exit(problems.length ? 1 : 0)
