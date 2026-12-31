// Avatares de «ver en grupo»: node --conditions=browser src/fluxer/fluxerGroupAvatars.check.mjs
// Solo se pregunta al Hub por el grupo en el que se está, una vez por cambio.
import assert from 'node:assert/strict'
import { stubUnloadable } from '../../scripts/stubUnloadable.mjs'

stubUnloadable()
const timers = []
globalThis.setTimeout = (fn, ms) => timers.push({ fn, ms })
globalThis.clearTimeout = (id) => { if (id) timers[id - 1] = null }
const { createGroupAvatars } = await import('./fluxerGroupAvatars.js')
const settle = () => new Promise((r) => setImmediate(r))

const asked = []
let answer = { avatars: [{ name: 'Ana', avatar_url: 'http://hub/a.png' }] }
let changes = 0
const avatars = createGroupAvatars(() => changes++, async (body) => { asked.push(body); return answer })

// Sin grupo no se pregunta nada.
avatars.show(null, ['Ana'])
avatars.show('g1', [])
assert.equal(asked.length, 0)

avatars.show('g1', ['Ana', 'Luis'])
avatars.show('g1', ['Luis', 'Ana'])
await settle()
assert.deepEqual(asked, [{ group_id: 'g1', names: ['Ana', 'Luis'] }])
assert.equal(changes, 1)
assert.equal(avatars.avatar('ana ').url, 'http://hub/a.png')
assert.equal(avatars.avatar('Luis').url, null)

// Luis aún no lo había dicho: se vuelve a mirar a los 10 s, y ya no más.
assert.equal(timers.length, 1)
assert.equal(timers[0].ms, 10000)
answer = { avatars: [{ name: 'Ana', avatar_url: 'http://hub/a.png' }, { name: 'Luis', avatar_url: null }] }
timers[0].fn()
await settle()
assert.equal(asked.length, 2)
assert.equal(timers.length, 1)

// Sin conexión quedan las iniciales, con dos intentos más y nada más.
answer = null
avatars.show('g2', ['Ana'])
await settle()
assert.equal(avatars.avatar('Ana').url, null)
timers[1].fn()
await settle()
timers[2].fn()
await settle()
assert.equal(asked.length, 5)
assert.equal(timers.length, 3)

// Al cerrar, lo que llegue tarde no cuenta.
answer = { avatars: [{ name: 'Ana', avatar_url: 'http://hub/a.png' }] }
const before = changes
avatars.show('g3', ['Ana'])
avatars.stop()
await settle()
assert.equal(changes, before)
