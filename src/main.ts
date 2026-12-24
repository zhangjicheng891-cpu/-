import './style.css'
import { Game } from './game/game.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#view')
if (!canvas) throw new Error('missing canvas')
new Game(canvas)
