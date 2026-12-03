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
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(error => console.log('GOTO', error.message.slice(0, 200)))
await page.waitForTimeout(12000)
console.log('TITLE', await page.title())
console.log('TEXT', (await page.locator('body').innerText().catch(() => '')).slice(0, 1200))
await page.screenshot({ path: '/tmp/es-ui.png' })
await browser.close()
