const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright')

const url = process.argv[2]
const executablePath = process.env.PLAYWRIGHT_CHROMIUM ?? chromium.executablePath()
const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('console', (message) => {
  const text = message.text()
  if (message.type() === 'error' || text.includes('dsh-language') || text.includes('esh-language')) {
    console.log('CONSOLE', message.type(), text.slice(0, 300))
  }
})
page.on('pageerror', error => console.log('PAGEERROR', error.message.slice(0, 300)))
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 })
await page.waitForTimeout(10000)

const editable = page.locator('[contenteditable="true"]').first()
const count = await editable.count()
console.log('EDITABLE', count)
if (count === 0) {
  console.log('TEXT', (await page.locator('body').innerText()).slice(0, 1200))
  await browser.close()
  process.exit(1)
}
await editable.click()
await editable.fill('先只比较夜间数据。')
await page.keyboard.press('Enter')
await page.waitForTimeout(6000)

const text = await page.locator('body').innerText()
console.log('TEXT', text.slice(0, 1600))
await page.screenshot({ path: '/tmp/es-review.png' })

const cancel = page.getByRole('button', { name: '取消' })
if (await cancel.count() > 0) {
  console.log('PANEL_PRESENT')
  await cancel.first().click()
  await page.waitForTimeout(1500)
  const restored = await page.locator('[contenteditable="true"]').first().innerText().catch(() => '')
  console.log('RESTORED', JSON.stringify(restored.slice(0, 200)))
  await page.screenshot({ path: '/tmp/es-review-cancelled.png' })
} else {
  console.log('PANEL_ABSENT')
}
await browser.close()
