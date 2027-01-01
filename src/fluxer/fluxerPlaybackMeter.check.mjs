import assert from 'node:assert/strict'
import { createMeter } from './fluxerPlaybackMeter.js'

const run = (meter, seconds, over = {}, at = { pos: 0 }) => {
  for (let i = 0; i < seconds * 2; i++) {
    const still = over.buffering || over.paused || over.starting
    if (!still) at.pos += 500
    meter.tick(500, { position: at.pos, duration: 7200000, ahead: 20000, speed: 1, paused: false, buffering: false, starting: false, ...over })
  }
  return at
}
// Arranca, se ve, se corta 4 s y sigue.
let m = createMeter()
let at = run(m, 3, { starting: true })
run(m, 40, {}, at)
run(m, 4, { buffering: true }, at)
run(m, 30, {}, at)
run(m, 10, { paused: true }, at)
let r = m.result()
assert.equal(r.start_ms, 3500)
assert.equal(r.stall_count, 1)
assert.deepEqual(r.stalls, [[43, 4000]])
assert.equal(r.paused_s, 10)
assert.equal(r.watched_s, 69)
assert.ok(m.worthSending())
assert.deepEqual(r.samples.map((s) => s.slice(1)), [[null, 20], [null, 20]])
// Un salto que carga no es un corte.
m = createMeter()
at = run(m, 10)
at.pos += 600000
run(m, 5, { buffering: true }, at)
run(m, 5, {}, at)
assert.equal(m.result().stall_count, 0)
assert.equal(m.worthSending(), false)
// No llegó a empezar y esperó: se cuenta.
m = createMeter()
run(m, 12, { starting: true })
assert.ok(m.worthSending())
assert.equal(m.result().start_ms, undefined)
// Se fue mientras cargaba: esa parada cuenta.
m = createMeter()
at = run(m, 10)
run(m, 6, { buffering: true }, at)
assert.equal(m.result().stall_ms, 6000)
console.log('fluxerPlaybackMeter: bien')
