import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const url = process.env.PLAY_URL || 'http://127.0.0.1:4173/'
const chrome = process.env.CHROME || '/usr/bin/google-chrome'
const outDir = path.resolve('docs/screenshots-v13')
const alsoDir = path.resolve('docs/screenshots')
fs.mkdirSync(outDir, { recursive: true })
fs.mkdirSync(alsoDir, { recursive: true })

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
  ['eave', '11-roof-eave-from-below.jpg', { width: 1440, height: 900 }],
  ['bellclose', '12-bell-closeup.jpg', { width: 1440, height: 900 }],
  ['intro', '13-intro.jpg', { width: 1440, height: 900 }],
  ['journal', '14-journal-story.jpg', { width: 1440, height: 900 }],
  ['fauna', '15-fauna.jpg', { width: 1440, height: 900 }],
  ['tool-compass', '16-tool-compass.jpg', { width: 1440, height: 900 }],
  ['tool-brush', '17-tool-brush.jpg', { width: 1440, height: 900 }],
  ['tool-rubbing', '18-tool-rubbing.jpg', { width: 1440, height: 900 }],
  ['tool-lantern', '19-tool-lantern.jpg', { width: 1440, height: 900 }],
  ['hall-ext', '20-hall-exterior.jpg', { width: 1440, height: 900 }],
  ['belltower-ext', '21-bell-tower-exterior.jpg', { width: 1440, height: 900 }],
  ['pagoda-ext', '22-scripture-pagoda-exterior.jpg', { width: 1440, height: 900 }],
  ['palace-ext', '23-palace-exterior.jpg', { width: 1440, height: 900 }],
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
await page.waitForFunction(() => window.__LANCHENG__ && window.__LANCHENG__.getState().frames > 10, { timeout: 180000 })

const telemetry = []
for (const [name, file, viewport] of shots) {
  await page.setViewport(viewport)
  const before = await page.evaluate(() => window.__LANCHENG__.getState().frames)
  const district = {
    hall: 'market',
    palace: 'palace',
    market: 'market',
    bells: 'tower',
    mirrors: 'palace',
    eave: 'market',
    bellclose: 'tower',
    gate: 'gate',
    mobile: 'gate',
    title: 'gate',
    fauna: 'market',
    'tool-compass': 'market',
    'tool-brush': 'market',
    'tool-rubbing': 'market',
    'tool-lantern': 'market',
    'hall-ext': 'market',
    'belltower-ext': 'tower',
    'pagoda-ext': 'tower',
    'palace-ext': 'palace',
  }[name]
  if (district) {
    await page.evaluate((id) => window.__LANCHENG__.ensureDistrict(id), district)
  }
  await page.evaluate((shot) => {
    window.__LANCHENG__.shot(shot)
  }, name)
  await page.waitForFunction((start) => window.__LANCHENG__.getState().frames > start + 18, { timeout: 180000 }, before)
  const state = await page.evaluate(() => window.__LANCHENG__.getState())
  if (name !== 'title' && name !== 'intro' && name !== 'journal' && name !== 'restore' && state.handCount !== 1) {
    errors.push(`${file} handCount=${state.handCount}`)
  }
  const dest = path.join(outDir, file)
  await page.screenshot({ path: dest, type: 'jpeg', quality: 86 })
  fs.copyFileSync(dest, path.join(alsoDir, file))
  const mid = await page.evaluate(() => window.__LANCHENG__.getState().frames)
  await page.waitForFunction((start) => window.__LANCHENG__.getState().frames > start + 8, { timeout: 180000 }, mid)
  const after = await page.evaluate(() => window.__LANCHENG__.getState())
  telemetry.push({ name, file, triangles: after.triangles, calls: after.calls, handCount: after.handCount, tool: after.tool })
  console.log('shot', file, after.triangles, after.calls, 'hands', after.handCount)
}

await browser.close()
const payload = JSON.stringify({ telemetry, errors }, null, 2)
fs.writeFileSync(path.join(outDir, 'telemetry.json'), payload)
fs.writeFileSync(path.join(alsoDir, 'telemetry.json'), payload)
if (errors.length) {
  console.error('CAPTURE ERRORS', errors)
  process.exit(1)
}
console.log('CAPTURE OK')
