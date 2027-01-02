import puppeteer from 'puppeteer-core'

const url = process.env.PLAY_URL || 'http://127.0.0.1:4173/'
const chrome = process.env.CHROME || '/usr/bin/google-chrome'

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--window-size=1280,720'],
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

await page.setViewport({ width: 1280, height: 720 })
await page.goto(url, { waitUntil: 'networkidle0', timeout: 120000 })
await page.waitForFunction(() => window.__LANCHENG__ && window.__LANCHENG__.getState().frames > 8, { timeout: 120000 })

const result = await page.evaluate(async () => {
  const api = window.__LANCHENG__
  api.start()
  api.skipIntro()
  const started = api.getState().frames
  const waitUntil = Date.now() + 4000
  while (api.getState().frames < started + 4 && Date.now() < waitUntil) {
    await new Promise((r) => setTimeout(r, 50))
  }
  for (const tool of ['compass', 'brush', 'rubbing', 'lantern']) {
    api.setTool(tool)
    const before = api.getState().frames
    const deadline = Date.now() + 4000
    while (api.getState().frames < before + 3 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50))
    }
    const hands = api.getState().handCount
    if (hands !== 1) throw new Error(`viewmodel hands for ${tool} = ${hands}`)
  }
  api.brushAll()
  api.rubAll()
  api.collectFragments()

  const gateTarget = [0, 2, 4]
  for (let i = 0; i < 3; i++) {
    api.aimGate(i)
    let guard = 0
    while ((((api.getState().save.puzzles.gate[i] % 8) + 8) % 8) !== gateTarget[i] && guard < 10) {
      api.clickWorld()
      guard += 1
    }
  }
  if (!api.getState().save.puzzles.gateSolved) throw new Error('gate rings were not solved by in-world clicks')

  await api.ensureDistrict('tower')
  for (const idx of [4, 0, 3, 1, 2]) {
    api.aimBell(idx)
    api.clickWorld()
  }
  if (!api.getState().save.puzzles.bellsSolved) throw new Error('bells were not solved by in-world clicks')

  const wrap = (a) => {
    let x = a
    while (x > Math.PI) x -= Math.PI * 2
    while (x < -Math.PI) x += Math.PI * 2
    return x
  }
  await api.ensureDistrict('palace')
  for (let i = 0; i < 3; i++) {
    api.aimMirror(i)
    const target = [0, 0.55, -0.35][i]
    let guard = 0
    while (Math.abs(wrap(api.getState().save.puzzles.mirrors[i]) - target) > 0.18 && guard < 80) {
      const before = api.getState().save.puzzles.mirrors[i]
      api.clickWorld()
      if (api.getState().save.puzzles.mirrors[i] === before) throw new Error(`mirror ${i} click missed`)
      guard += 1
    }
  }
  if (!api.getState().save.puzzles.mirrorsSolved) throw new Error('mirrors were not solved by in-world clicks')

  api.openRestore()
  api.restoreDrag(120)
  api.restoreOne('ding')

  await api.ensureDistrict('palace')
  api.teleport(0, -12, -60, 0, 0.2)
  await new Promise((r) => setTimeout(r, 500))
  const mid = api.getState()
  api.finish()
  await new Promise((r) => setTimeout(r, 400))
  const end = api.getState()
  return { ...end, triangles: mid.triangles, calls: mid.calls }
})

await browser.close()

const failed = []
if (result.mode !== 'victory') failed.push(`mode=${result.mode}`)
if (!result.save.puzzles.gateSolved) failed.push('gate')
if (!result.save.puzzles.bellsSolved) failed.push('bells')
if (!result.save.puzzles.mirrorsSolved) failed.push('mirrors')
if (!result.save.restored.includes('ding')) failed.push('restore')
if (result.save.rubbings.length < 6) failed.push('rubbings')
if (!result.save.ended) failed.push('ended')
if (errors.length) failed.push(`console:${errors.slice(0, 8).join(' | ')}`)

if (failed.length) {
  console.error('PLAYTHROUGH FAIL', failed, result)
  process.exit(1)
}
console.log('PLAYTHROUGH OK', {
  mode: result.mode,
  rubbings: result.save.rubbings.length,
  restored: result.save.restored,
  triangles: result.triangles,
  calls: result.calls,
})
