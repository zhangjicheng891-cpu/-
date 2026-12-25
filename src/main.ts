import './style.css'
import { loadHeroAssets } from './game/assets.ts'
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
  new Game(canvas, assets)
}

void boot()
