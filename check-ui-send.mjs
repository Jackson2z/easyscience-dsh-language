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
await editable.fill('先只比较夜间数据。')
await page.keyboard.press('Enter')
await page.waitForTimeout(6000)

const textarea = page.locator('textarea').last()
if (await textarea.count() === 0) {
  console.log('NO_PANEL')
  await browser.close()
  process.exit(1)
}
console.log('PANEL_ORIGINAL', JSON.stringify(await textarea.inputValue()))
await textarea.fill('Compare only nighttime data.')
const send = page.getByRole('button', { name: '发送英文' })
const count = await send.count()
console.log('SEND_BUTTONS', count)
for (let index = count - 1; index >= 0; index -= 1) {
  if (await send.nth(index).isVisible()) {
    await send.nth(index).click()
    console.log('SENT', index)
    break
  }
}
await page.waitForTimeout(45000)
const text = await page.locator('body').innerText()
console.log('TAIL', text.slice(-1500))
await page.screenshot({ path: '/tmp/es-sent.png' })
await browser.close()
