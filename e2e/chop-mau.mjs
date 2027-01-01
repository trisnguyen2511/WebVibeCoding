// Plays a round of Chộp Màu in real browsers: N phones lying on one table.
// Without Supabase the phones talk over a BroadcastChannel, so they are N tabs of ONE browser (each tab is a player).
//   npx next start -p 3100 &
//   BASE=http://localhost:3100 PLAYERS=4 SHOTS=./e2e-shots npm run e2e:chop-mau     # PLAYERS=2..8, EXTRAS=0..8 spare phones, THEME=light
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const PLAYERS = Math.min(8, Math.max(2, Number(process.env.PLAYERS ?? 4)))
const EXTRAS = Math.min(8, Math.max(0, Number(process.env.EXTRAS ?? 0)))
const SHOTS = process.env.SHOTS
const THEME = process.env.THEME ?? 'dark'
if (SHOTS) mkdirSync(SHOTS, { recursive: true })

const NAMES = ['Tí', 'Sửu', 'Dần', 'Mẹo', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi']
const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'vi-VN', deviceScaleFactor: SHOTS ? 2 : 1 })
await ctx.addInitScript((t) => localStorage.setItem('theme', t), THEME)
const phones = []

async function open(who) {
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|503|supabase/i.test(m.text())) problems.push(`${who} console: ${m.text().slice(0, 200)}`) })
  phones.push(page)
  return page
}
let n = 0
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }) }
const each = (fn) => Promise.all(phones.map(fn))
const noSideScroll = async (page, where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${where}: không tràn ngang`)
/** A very fast player: every colour on this phone gets a finger a few times a second. */
const startTapping = (page) => page.evaluate(() => {
  window.__taps = setInterval(() => {
    document.querySelectorAll('[data-phase="play"] button:not([aria-label="Ô nhiễu"])').forEach((b) => {
      if (Math.random() < 0.6) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))
    })
  }, 180)
})
const stopTapping = (page) => page.evaluate(() => clearInterval(window.__taps))

try {
  console.log(`\nChộp Màu, ${PLAYERS} người${EXTRAS ? ` + ${EXTRAS} máy phụ` : ''}, ${THEME}`)
  const host = await open('host')
  await host.goto(`${BASE}/tools/chop-mau`)
  await noSideScroll(host, 'trang đầu')
  await shot(host, 'home')
  check(await host.getByRole('button', { name: 'Tạo phòng mới' }).isDisabled(), 'chưa có tên thì chưa tạo được phòng')
  await host.getByLabel('Tên của bạn').fill(NAMES[0])
  await host.getByRole('button', { name: 'Tạo phòng mới' }).click()
  const code = (await host.getByTestId('room-code').innerText()).trim()
  check(/^\d{4}$/.test(code), `mã phòng 4 số (${code})`)
  check(await host.getByRole('button', { name: /Cần ít nhất 2 người/ }).isDisabled(), 'một mình thì chưa bắt đầu được')

  for (let i = 1; i < PLAYERS; i++) {
    const p = await open(NAMES[i])
    await p.goto(`${BASE}/tools/chop-mau?code=${code}`)
    await p.getByLabel('Tên của bạn').fill(NAMES[i])
    await p.getByRole('button', { name: 'Vào phòng' }).click()
    await p.getByTestId('room-code').waitFor()
  }
  const players = [...phones]
  // Spare phones: no name, no colour, straight onto the table.
  for (let i = 0; i < EXTRAS; i++) {
    const p = await open(`máy phụ ${i + 1}`)
    await p.goto(`${BASE}/tools/chop-mau?code=${code}`)
    await p.getByRole('button', { name: /Làm máy phụ/ }).click()
    await p.getByTestId('my-role').filter({ hasText: `Máy phụ ${i + 1}` }).waitFor()
  }
  const spares = phones.slice(PLAYERS)
  await host.getByRole('button', { name: `Bắt đầu · ${PLAYERS} người${EXTRAS ? ` + ${EXTRAS} máy phụ` : ''}` }).waitFor()
  if (EXTRAS) {
    check((await spares[0].getByTestId('my-color').count()) === 0, 'máy phụ không có màu')
    await noSideScroll(spares[0], 'phòng chờ máy phụ')
    await shot(spares[0], 'lobby-spare')
    await shot(host, 'lobby-host-with-spares')
  }
  const colors = await Promise.all(players.map((p) => p.getByTestId('my-color').innerText()))
  check(new Set(colors).size === PLAYERS, `mỗi máy một màu riêng (${colors.join(', ')})`)
  await each((p, i) => noSideScroll(p, `phòng chờ máy ${i + 1}`))
  await shot(host, 'lobby-host')
  await shot(phones[1], 'lobby-guest')

  // A guest swaps to a free colour — when the table is full there is none left to take.
  const guest = phones[1]
  if (PLAYERS < 8) {
    const free = guest.locator('button[aria-label*="·"]:not([disabled])').last()
    const wanted = (await free.getAttribute('aria-label')) ?? ''
    await free.click()
    await guest.getByTestId('my-color').filter({ hasText: wanted }).waitFor()
    check(true, `đổi sang màu trống (${wanted})`)
  } else check((await guest.locator('button[aria-label*="·"]:not([disabled])').count()) === 0, 'đủ 8 người thì không còn màu trống để đổi')
  const guestColor = await guest.getByTestId('my-color').innerText()

  await host.getByRole('button', { name: '30 giây' }).click()
  await host.getByRole('button', { name: /Bắt đầu/ }).click()
  await each((p) => p.locator('[data-phase="countdown"]').waitFor())
  check(true, 'mọi máy cùng đếm ngược')
  await host.waitForTimeout(600)
  await shot(phones[1], 'countdown')
  if (EXTRAS) await shot(spares[0], 'countdown-spare')
  await each((p) => p.locator('[data-phase="play"]').waitFor({ timeout: 9000 }))
  const tiles = await each((p) => p.locator('[data-phase="play"] button:not([aria-label="Ô nhiễu"])').count())
  check(tiles.reduce((a, b) => a + b, 0) === PLAYERS, `lúc bắt đầu có đúng ${PLAYERS} ô màu trên bàn (${tiles.join('+')})`)
  await shot(phones[0], 'play-1')
  await shot(phones[1], 'play-2')

  await each(startTapping)
  await host.waitForTimeout(6000)
  await shot(phones[0], 'play-mid-1')
  await shot(phones[PLAYERS - 1], 'play-mid-2')
  const seen = await each((p) => p.locator('[data-phase="play"] button:not([aria-label="Ô nhiễu"])').count())
  check(seen.reduce((a, b) => a + b, 0) === PLAYERS, `giữa ván vẫn đủ ${PLAYERS} ô màu (${seen.join('+')})`)
  if (EXTRAS) {
    // Sooner or later a colour lands on every spare phone.
    await Promise.all(spares.map((p) => p.locator('[data-phase="play"] button:not([aria-label="Ô nhiễu"])').first().waitFor({ timeout: 15000 })))
    check(true, 'màu nhảy tới cả máy phụ')
    await shot(spares[0], 'play-spare')
  }

  await each((p) => p.getByTestId('winner').waitFor({ timeout: 40000 }))
  await each(stopTapping)
  await host.getByRole('button', { name: 'Chơi ván nữa' }).waitFor()
  await host.waitForTimeout(1500)
  const boards = await each((p) => p.locator('[data-testid^="score-"]').evaluateAll((els) => els.map((e) => `${e.dataset.testid}=${e.textContent}`).join(' ')))
  check(boards.every((b) => b === boards[0]), `mọi máy ra cùng một bảng điểm (${boards[0]})`)
  const total = boards[0].split(' ').reduce((sum, x) => sum + Number(x.split('=')[1]), 0)
  check(total > PLAYERS * 5, `có điểm thật (${total} điểm cả bàn)`)
  check(boards[0].split(' ').length === PLAYERS, `bảng điểm chỉ có ${PLAYERS} người chơi, không có máy phụ`)
  if (EXTRAS) await shot(spares[0], 'result-spare')
  await each((p, i) => noSideScroll(p, `kết quả máy ${i + 1}`))
  await shot(phones[0], 'result-host')
  await shot(phones[1], 'result-guest')

  // Once more, then the host calls it off during the countdown.
  await host.getByRole('button', { name: 'Chơi ván nữa' }).click()
  await each((p) => p.locator('[data-phase="countdown"]').waitFor())
  await host.getByRole('button', { name: 'Huỷ ván' }).click()
  await each((p) => p.getByTestId('room-code').waitFor())
  check(true, 'huỷ ván thì mọi máy về phòng chờ')
  check((await host.getByText('🏆').count()) >= 1, 'phòng chờ nhớ số ván đã thắng')

  // A reload keeps the seat; leaving empties it.
  await guest.reload()
  await guest.getByTestId('room-code').waitFor()
  check((await guest.getByTestId('my-color').innerText()) === guestColor, 'tải lại trang vẫn giữ chỗ và màu')
  if (EXTRAS) {
    // A player hands the colour back and becomes a spare phone; the host takes a spare phone off the table.
    await guest.getByRole('button', { name: /Chuyển máy này thành máy phụ/ }).click()
    await guest.getByTestId('my-role').waitFor()
    await host.getByText(`${PLAYERS - 1}/8`).waitFor()
    check(true, 'người chơi chuyển máy mình thành máy phụ')
    await guest.getByRole('button', { name: /vào chơi với một màu/ }).click()
    await guest.getByTestId('my-color').waitFor()
    await host.getByText(`${PLAYERS}/8`).waitFor()
    check(true, 'máy phụ đổi ý vào chơi lại, có màu')
    await host.getByRole('button', { name: /^Bỏ Máy phụ 1/ }).click()
    await spares[0].getByText('Chủ phòng đã mời bạn ra khỏi phòng.').waitFor()
    check(true, 'chủ phòng bỏ được một máy phụ')
  }
  if (PLAYERS > 2) {
    await phones[PLAYERS - 1].getByRole('button', { name: 'Rời phòng' }).click()
    await host.getByText(`${PLAYERS - 1}/8`).waitFor()
    check(true, 'rời phòng thì chủ phòng thấy ngay')
  }
  await host.getByRole('button', { name: 'Đóng phòng' }).click()
  await guest.getByText('Chủ phòng đã đóng phòng.').waitFor()
  check(true, 'chủ đóng phòng thì khách được báo')
} catch (e) {
  problems.push(`dừng giữa chừng: ${e.message.split('\n')[0]}`)
  if (SHOTS) await Promise.all(phones.map((p, i) => p.screenshot({ path: `${SHOTS}/fail-${i + 1}.png` }).catch(() => undefined)))
} finally {
  await browser.close()
}

if (problems.length) {
  console.log(`\n${problems.length} lỗi:`)
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nỔn hết.')
