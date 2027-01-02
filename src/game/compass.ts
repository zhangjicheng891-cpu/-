import { wrapAngle } from './math.ts'

/** Camera forward is (−sin yaw, −cos yaw). A marker straight ahead returns 0. */
export function markerAngle(dx: number, dz: number, yaw: number): number {
  const targetYaw = Math.atan2(-dx, -dz)
  return wrapAngle(targetYaw - yaw)
}

export function headingDegrees(yaw: number): number {
  return ((-yaw * 180) / Math.PI + 360) % 360
}

/** HUD arrow for a relative marker angle. Straight ahead is ↑. */
export function markerArrow(angle: number): '↑' | '←' | '→' | '↓' {
  const rel = ((angle * 180) / Math.PI + 540) % 360 - 180
  if (Math.abs(rel) <= 18) return '↑'
  if (Math.abs(rel) >= 162) return '↓'
  return rel > 0 ? '→' : '←'
}
