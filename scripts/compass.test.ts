import assert from 'node:assert/strict'
import { headingDegrees, markerAngle, markerArrow } from '../src/game/compass.ts'

const gate = { x: 0, z: 12 }
const dock = { x: 0, z: 42 }

// Facing the 牌坊 from the dock: yaw 0 looks toward −Z, gate is straight ahead.
const fromDock = markerAngle(gate.x - 0, gate.z - 42, 0)
assert.ok(Math.abs(fromDock) < 1e-6, `gate ahead should be 0, got ${fromDock}`)
assert.equal(markerArrow(fromDock), '↑')
assert.equal(Math.round(headingDegrees(0)), 0)

// Facing the dock from the gate: yaw π looks toward +Z, dock is straight ahead.
const fromGate = markerAngle(dock.x - 0, dock.z - 12, Math.PI)
assert.ok(Math.abs(fromGate) < 1e-6, `dock ahead should be 0, got ${fromGate}`)
assert.equal(markerArrow(fromGate), '↑')
assert.equal(Math.round(headingDegrees(Math.PI)), 180)

// A marker behind the camera is ±π, not 0. Facing the gate, the dock is behind.
const behind = markerAngle(dock.x - 0, dock.z - 42, 0)
assert.ok(Math.abs(Math.abs(behind) - Math.PI) < 1e-6, `dock behind should be π, got ${behind}`)
assert.equal(markerArrow(behind), '↓')

// Facing south (yaw π) at the dock looks at the junk, away from the gate.
const southAtDock = markerAngle(gate.x - 0, gate.z - 42, Math.PI)
assert.ok(Math.abs(Math.abs(southAtDock) - Math.PI) < 1e-6, `gate behind when facing south, got ${southAtDock}`)
assert.equal(markerArrow(southAtDock), '↓')

// From the bell tower looking north, the gate is behind, not ahead.
const bellsYaw = Math.atan2(-(28.0 - 27.8), -(-41.2 - -36.2))
const gateFromBells = markerAngle(0 - 27.8, 12 - -36.2, bellsYaw)
assert.ok(Math.abs(gateFromBells) > 1.2, `gate should not be ahead from bells looking north, got ${gateFromBells}`)
assert.notEqual(markerArrow(gateFromBells), '↑')

console.log('compass.test OK')
