const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright')

const url = process.argv[2]
const executablePath = process.env.PLAYWRIGHT_CHROMIUM ?? chromium.executablePath()
const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('pageerror', error => console.log('PAGEERROR', error.message.slice(0, 300)))
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 })
await page.waitForTimeout(10000)

const editable = page.locator('[contenteditable="true"]').first()
await editable.click()
await editable.fill('请只回答一句：一加一等于几？')
await page.keyboard.press('Enter')
console.log('SENT')

const toggle = page.getByRole('button', { name: '英文原文' })
let appeared = false
for (let index = 0; index < 60; index += 1) {
  await page.waitForTimeout(1000)
  if (await toggle.count() > 0) {
    appeared = true
    break
  }
}
console.log('TRANSLATED', appeared)
const text = await page.locator('body').innerText()
console.log('TAIL', text.slice(-900))
await page.screenshot({ path: '/tmp/es-answer-zh.png' })
if (appeared) {
  await toggle.last().click()
  await page.waitForTimeout(800)
  const original = await page.locator('body').innerText()
  console.log('ORIGINAL_TAIL', original.slice(-600))
  await page.screenshot({ path: '/tmp/es-answer-en.png' })
}
await browser.close()
