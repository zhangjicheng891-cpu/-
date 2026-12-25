import './style.css'
import { loadHeroAssets } from './game/assets.ts'
import { loadCc0Assets } from './game/cc0.ts'
import { Game } from './game/game.ts'

const canvasEl = document.querySelector<HTMLCanvasElement>('#view')
if (!canvasEl) throw new Error('missing canvas')
const canvas: HTMLCanvasElement = canvasEl

const loadingText = document.querySelector('#loading-text')

async function boot(): Promise<void> {
  if (loadingText) loadingText.textContent = '正在装载英雄模型…'
  const assets = await loadHeroAssets((text) => {
    if (loadingText) loadingText.textContent = text
  })
  if (loadingText) loadingText.textContent = '正在装载 CC0 高精度模型…'
  const cc0 = await loadCc0Assets((text) => {
    if (loadingText) loadingText.textContent = text
  })
  new Game(canvas, assets, cc0)
}

void boot()
