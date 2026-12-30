import './style.css'
import { loadCc0Assets } from './game/cc0.ts'
import { loadCityCore } from './game/city.ts'
import { Game } from './game/game.ts'

const canvasEl = document.querySelector<HTMLCanvasElement>('#view')
if (!canvasEl) throw new Error('missing canvas')
const canvas: HTMLCanvasElement = canvasEl

const loadingText = document.querySelector('#loading-text')

async function boot(): Promise<void> {
  if (loadingText) loadingText.textContent = '正在装载船坞与工具…'
  const city = await loadCityCore((text) => {
    if (loadingText) loadingText.textContent = text
  })
  if (loadingText) loadingText.textContent = '正在装载鱼类与海藻…'
  const cc0 = await loadCc0Assets((text) => {
    if (loadingText) loadingText.textContent = text
  })
  new Game(canvas, city, cc0)
}

void boot()
