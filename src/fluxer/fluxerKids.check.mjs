// Cuentas Fluxer Kids: node --conditions=browser src/fluxer/fluxerKids.check.mjs
// Lo que dice el Hub enciende el modo niños con el PIN de adulto, solo en esa
// cuenta, y el menú de cuentas pide el PIN una vez.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { stubUnloadable } from '../../scripts/stubUnloadable.mjs'

stubUnloadable()
const storage = fileURLToPath(new URL('../services/storage.js', import.meta.url))
registerHooks({
  load(url, ctx, next) {
    if (url.startsWith('file:') && fileURLToPath(url) === storage) {
      return { format: 'module', shortCircuit: true, source: 'export const getFromStorage = async () => null; export const saveToStorage = async () => true; export const removeFromStorage = async () => true' }
    }
    return next(url, ctx)
  },
})

const settings = await import('../state/settings.js')
const { applyKids, isKidsAccount, takeAdultUnlock, unlockAdult } = await import('./fluxerKids.js')

// Cuenta normal: nada cambia y el menú se abre.
applyKids({ kids: null }, 'srv:mama')
assert.equal(isKidsAccount(), false)
assert.equal(settings.get('kidsModeEnabled'), false)
assert.equal(takeAdultUnlock(), true)

// Cuenta Kids: modo niños con su PIN.
applyKids({ kids: { max_age: 12, pin_hash: 'abc' } }, 'srv:peque')
assert.equal(isKidsAccount(), true)
assert.equal(settings.get('kidsModeEnabled'), true)
assert.equal(settings.get('kidsPinHash'), 'abc')
assert.equal(takeAdultUnlock(), false)
unlockAdult()
assert.equal(takeAdultUnlock(), true)
assert.equal(takeAdultUnlock(), false, 'el desbloqueo vale una vez')

// Sin PIN en la web: modo niños igual, sin PIN guardado.
applyKids({ kids: { max_age: 7, pin_hash: null } }, 'srv:peque')
assert.equal(settings.get('kidsModeEnabled'), true)
assert.equal(settings.get('kidsPinHash'), '')

// La cuenta deja de ser Kids (o entra la de un adulto): vuelta a la app normal.
applyKids({ kids: null }, 'srv:mama')
assert.equal(isKidsAccount(), false)
assert.equal(settings.get('kidsModeEnabled'), false)

console.log('fluxerKids ok')
