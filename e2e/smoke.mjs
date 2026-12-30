// Opens every tool page on a phone and on a desktop, in both themes, and fails on anything a person would
// notice at once: a crash, a console error, a page that scrolls sideways, an answer that is wrong.
//   npm run build && npx next start -p 3100 &
//   BASE=http://localhost:3100 SHOTS=./e2e-shots npm run e2e:smoke
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:3100'
const SHOTS = process.env.SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })

// The registry is TypeScript; its slugs are all this needs.
const slugs = Array.from(readFileSync(new URL('../lib/tools-registry.ts', import.meta.url), 'utf8').matchAll(/slug: '([a-z-]+)'/g), (m) => m[1])
// Games that live behind the Board Games hub have their own pages too.
const nested = Array.from(readFileSync(new URL('../lib/board-games-registry.ts', import.meta.url), 'utf8').matchAll(/href: '(\/tools\/[a-z-]+)'/g), (m) => m[1])
const pages = Array.from(new Set(['/', '/settings', '/offline', ...slugs.map((s) => `/tools/${s}`), ...nested]))
const VIEWS = [{ name: 'phone', width: 390, height: 844 }, { name: 'desktop', width: 1280, height: 800 }]
// Pages that talk to a backend complain when it is not configured; that is not what this run is about.
const QUIET = /favicon|sw\.js|supabase|Failed to load resource|ERR_|net::|WebSocket|hydrat/i

const problems = []
const check = (ok, what) => { if (!ok) problems.push(what); console.log(ok ? '  ok ' : '  FAIL', what) }
const browser = await chromium.launch()

try {
  for (const view of VIEWS) {
    for (const theme of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
      await ctx.addInitScript((t) => localStorage.setItem('theme', t), theme)
      const page = await ctx.newPage()
      page.setDefaultTimeout(20000)
      let where = ''
      // Without NEXT_PUBLIC_SUPABASE_* the two pages that pair devices cannot start; set them to test those for real.
      page.on('pageerror', (e) => { if (!/supabaseUrl is required/.test(e.message)) problems.push(`${where}: ${e.message}`) })
      page.on('console', (m) => { if (m.type() === 'error' && !QUIET.test(m.text())) problems.push(`${where} console: ${m.text().slice(0, 200)}`) })
      console.log(`\n${view.name}, ${theme}`)
      for (const path of pages) {
        where = `${view.name}/${theme} ${path}`
        const before = problems.length
        // The home page sends people back to the tool they last used: start each visit with a clean history.
        await page.evaluate(() => { try { localStorage.removeItem('wv-tool-history') } catch { /* about:blank */ } })
        const response = await page.goto(BASE + path, { waitUntil: 'load' })
        await page.waitForTimeout(350)
        const title = await page.locator('h1').first().innerText().catch(() => '')
        const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        if (response?.status() !== 200) problems.push(`${where}: HTTP ${response?.status()}`)
        if (!title.trim()) problems.push(`${where}: no heading`)
        if (sideways > 0) problems.push(`${where}: scrolls sideways by ${sideways}px`)
        if (SHOTS && view.name === 'phone' && theme === 'dark') await page.screenshot({ path: `${SHOTS}/${path.replace(/\W+/g, '_') || 'home'}.png` })
        console.log(problems.length === before ? '  ok ' : '  FAIL', path, `(${title.trim().slice(0, 30)})`)
      }
      await ctx.close()
    }
  }

  // The search box must still answer: one question of each kind, with the answer a person expects.
  console.log('\nsearch box')
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/')
  const box = page.getByLabel('Search tools')
  const answers = [
    ['15% * 2tr', '300'], ['5 inch sang cm', '12.7 cm'], ['lương 30tr', 'Net '], ['vay 100tr 12% 12 tháng', '8.884.879đ'], ['0xff', '255'],
    ['1.250.000 bằng chữ', 'Một triệu hai trăm năm mươi nghìn đồng'], ['bỏ dấu Tiếng Việt', 'Tieng Viet'], ['#7c3aed', '#7C3AED'], ['tết', 'Tết '],
  ]
  for (const [question, expected] of answers) {
    await box.fill(question)
    const row = page.locator('button:has(span.text-lg)').first()
    const text = await row.innerText({ timeout: 5000 }).catch(() => '')
    check(text.includes(expected), `"${question}" → ${expected}`)
  }
  await box.fill('json')
  check(await page.locator('a[href="/tools/json-tools"]').first().isVisible(), 'searching "json" finds JSON Tools')
  await ctx.close()
} finally {
  await browser.close()
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  process.exit(1)
}
console.log(`\nAll good: ${pages.length} pages × ${VIEWS.length} sizes × 2 themes.`)
