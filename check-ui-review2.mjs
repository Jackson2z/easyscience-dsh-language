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
page.on('websocket', (socket) => {
  socket.on('framesent', (frame) => {
    const payload = String(frame.payload)
    if (payload.includes('eshLanguage')) console.log('WS_SENT', payload.slice(0, 300).replace(/token=[A-Za-z0-9_-]+/g, 'token=<redacted>'))
  })
  socket.on('framereceived', (frame) => {
    const payload = String(frame.payload)
    if (payload.includes('eshLanguage')) console.log('WS_RECV', payload.slice(0, 300).replace(/token=[A-Za-z0-9_-]+/g, 'token=<redacted>'))
  })
})
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 })
await page.waitForTimeout(10000)

const editable = page.locator('[contenteditable="true"]').first()
await editable.click()
await editable.fill('先只比较夜间数据。')
await page.keyboard.press('Enter')
await page.waitForTimeout(6000)

const buttons = page.getByRole('button', { name: '取消' })
const count = await buttons.count()
console.log('CANCEL_COUNT', count)
for (let index = 0; index < count; index += 1) {
  console.log('CANCEL_BTN', index, await buttons.nth(index).isVisible(), JSON.stringify(await buttons.nth(index).boundingBox()))
}
const text = await page.locator('body').innerText()
console.log('PANEL_PRESENT', text.includes('中文原文') && text.includes('发送英文'))
let clicked = false
for (let index = count - 1; index >= 0; index -= 1) {
  if (await buttons.nth(index).isVisible()) {
    await buttons.nth(index).click()
    clicked = true
    console.log('CLICKED', index)
    break
  }
}
console.log('CLICKED_ANY', clicked)
await page.waitForTimeout(3000)
console.log('AFTER_CANCEL_TEXT', (await page.locator('body').innerText()).slice(-600))
const restored = await page.locator('[contenteditable="true"]').first().innerText().catch(() => '')
console.log('RESTORED', JSON.stringify(restored.slice(0, 200)))
await page.screenshot({ path: '/tmp/es-review2.png' })
await browser.close()
