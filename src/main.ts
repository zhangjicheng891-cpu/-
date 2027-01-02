import './style.css'
import { loadCc0Assets } from './game/cc0.ts'
import { loadCityCore } from './game/city.ts'
import { Game } from './game/game.ts'

const canvasEl = document.querySelector<HTMLCanvasElement>('#view')
if (!canvasEl) throw new Error('missing canvas')
const canvas: HTMLCanvasElement = canvasEl

const loadingText = document.querySelector('#loading-text')
const loadingFill = document.querySelector<HTMLElement>('#loading-fill')
const loadingPct = document.querySelector('#loading-pct')

function setLoad(text: string, progress: number): void {
  if (loadingText) loadingText.textContent = text
  const pct = Math.max(0, Math.min(100, Math.round(progress * 100)))
  if (loadingFill) loadingFill.style.width = `${pct}%`
  if (loadingPct) loadingPct.textContent = `${pct}%`
}

async function boot(): Promise<void> {
  setLoad('正在装载船坞与工具…', 0.04)
  const city = await loadCityCore((text, progress) => setLoad(text, 0.04 + progress * 0.38))
  setLoad('正在装载鱼类与海藻…', 0.44)
  const cc0 = await loadCc0Assets((text, progress) => setLoad(text, 0.44 + progress * 0.24))
  setLoad('正在生成澜城…', 0.7)
  new Game(canvas, city, cc0)
}

void boot()
