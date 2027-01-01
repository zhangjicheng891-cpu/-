import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const url = process.env.PLAY_URL || 'http://127.0.0.1:4173/'
const chrome = process.env.CHROME || '/usr/bin/google-chrome'
const outDir = path.resolve('docs/screenshots-v9')
fs.mkdirSync(outDir, { recursive: true })

const shots = [
  ['title', '01-title.jpg', { width: 1440, height: 900 }],
  ['gate', '02-paifang.jpg', { width: 1440, height: 900 }],
  ['hall', '03-hall-dougong.jpg', { width: 1440, height: 900 }],
  ['palace', '04-palace-interior.jpg', { width: 1440, height: 900 }],
  ['market', '05-market-brush.jpg', { width: 1440, height: 900 }],
  ['bells', '06-bells.jpg', { width: 1440, height: 900 }],
  ['mirrors', '07-mirror-beam.jpg', { width: 1440, height: 900 }],
  ['restore', '08-restore.jpg', { width: 1440, height: 900 }],
  ['journal', '09-journal.jpg', { width: 1440, height: 900 }],
  ['mobile', '10-mobile-landscape.jpg', { width: 844, height: 390 }],
]

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
})
const page = await browser.newPage()
const errors = []
page.on('pageerror', (err) => errors.push(String(err)))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
page.on('response', (res) => {
  if (res.status() >= 400) errors.push(`${res.status()} ${res.url()}`)
})

await page.goto(url, { waitUntil: 'networkidle0', timeout: 120000 })
await page.waitForFunction(() => window.__LANCHENG__ && window.__LANCHENG__.getState().frames > 10, { timeout: 120000 })

const telemetry = []
for (const [name, file, viewport] of shots) {
  await page.setViewport(viewport)
  const before = await page.evaluate(() => window.__LANCHENG__.getState().frames)
  await page.evaluate((shot) => {
    window.__LANCHENG__.shot(shot)
  }, name)
  await page.waitForFunction((start) => window.__LANCHENG__.getState().frames > start + 12, { timeout: 30000 }, before)
  await page.screenshot({ path: path.join(outDir, file), type: 'jpeg', quality: 86 })
  const mid = await page.evaluate(() => window.__LANCHENG__.getState().frames)
  await page.waitForFunction((start) => window.__LANCHENG__.getState().frames > start + 6, { timeout: 30000 }, mid)
  const state = await page.evaluate(() => window.__LANCHENG__.getState())
  telemetry.push({ name, triangles: state.triangles, calls: state.calls })
  console.log('shot', file, state.triangles, state.calls)
}

await browser.close()
fs.writeFileSync(path.join(outDir, 'telemetry.json'), JSON.stringify({ telemetry, errors }, null, 2))
if (errors.length) {
  console.error('CAPTURE ERRORS', errors)
  process.exit(1)
}
console.log('CAPTURE OK')
