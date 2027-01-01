import assert from 'node:assert'
import { menuSound, soundAt } from './fluxerMenuSound.js'

assert.equal(soundAt(menuSound(null), 0), 'step0')
assert.equal(soundAt(menuSound({ name: 'raro' }), 6), 'step1')
const bells = menuSound({ name: 'christmas' })
assert.equal([7, 8, 9, 10].map((i) => soundAt(bells, i)).join(), 'bell4,bell0,bell1,bell2')
assert.equal(soundAt(bells, bells.order.length), 'bell2')
assert.equal(soundAt(menuSound({ name: 'none' }), 3), '')
assert.equal(soundAt(menuSound({ name: 'normal', file: 'https://x/y.mp3' }), 9), 'https://x/y.mp3')
console.log('ok')
