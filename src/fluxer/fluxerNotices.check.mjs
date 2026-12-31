// Avisos de la cuenta: node --conditions=browser src/fluxer/fluxerNotices.check.mjs
// «Más tarde» (o irse solo) lo deja para otra vez, hasta tres; «Descartar» lo da por visto.
import assert from 'node:assert/strict'
import { stubUnloadable } from '../../scripts/stubUnloadable.mjs'

stubUnloadable()
const { noticesFor, settleNotice } = await import('./fluxerNotices.js')
const now = Date.now()
const me = {
  server: { status: 'incident', name: 'Amber' },
  plan: { status: 'active', ends_at: new Date(now + 2 * 864e5).toISOString() },
  notices: [],
  app_notices: [
    { key: 'maintenance-7', global_id: null, title: 'M', body: 'b' },
    { key: 'global-9:0', global_id: 9, title: 'G', body: null },
  ],
}
const fresh = () => ({ planDay: null, maintenances: [], incidentAt: 0, times: {} })

let seen = fresh()
const all = noticesFor(me, seen, now)
assert.equal(all.length, 4)
assert.equal(noticesFor(me, seen, now).length, 4, 'enseñarlos no los da por vistos')
all.forEach((n) => assert.equal(settleNotice(seen, n, 'discard', now), true))
assert.deepEqual(noticesFor(me, seen, now).map((n) => n.acknowledge), [9], 'el global lo apunta el Hub')

seen = fresh()
for (const n of all) {
  assert.equal(settleNotice(seen, n, 'timeout', now), false)
  assert.equal(settleNotice(seen, n, 'cancel', now), false)
}
assert.equal(noticesFor(me, seen, now).length, 4)
for (const n of all) assert.equal(settleNotice(seen, n, 'timeout', now), true)
assert.equal(noticesFor(me, seen, now).length, 1)
assert.deepEqual(seen.times, {})
assert.equal(all[3].text, 'G', 'sin texto, el título')
assert.deepEqual(noticesFor({}, fresh(), now), [])
console.log('ok')
