// El inicio del Hub y las capas de ajustes: node --conditions=browser src/fluxer/fluxerHubHome.check.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

globalThis.__put = []
globalThis.__home = null
const js = (code) => ({ url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true })
registerHooks({
  resolve(spec, ctx, next) {
    if (/services\/i18n(\.js)?$/.test(spec)) return js('export default (s) => s')
    if (/services\/storage(\.js)?$/.test(spec)) return js('export const getFromStorage = async () => null; export const saveToStorage = async () => {}')
    if (/fluxerHub\.js$/.test(spec)) return js('export const activeOwner = () => "u"; export const appRequest = async (p, o = {}) => { if (o.method) globalThis.__put.push(o.body); return globalThis.__home }')
    if (spec.startsWith('.') && !/\.m?js$/.test(spec)) spec += '.js'
    return next(spec, ctx)
  },
})
const home = await import('./fluxerHubHome.js')
const { chosenOf, effectiveSettings, isLockedSetting } = await import('./fluxerSettings.js')

globalThis.__home = {
  settings: { a: 1 }, locked: { b: 2 }, platforms: ['Netflix'], all_style: { type: 'modern', details: true },
  rows: [
    { key: 'mb', kind: 'moonfin', moonfin_type: 'mediaBar' },
    { key: 'cw', kind: 'moonfin', moonfin_type: 'resume', style: { type: 'classic', details: true }, locks: { remove: true } },
    { key: 'top', kind: 'list', name: 'Top', config: { list: 'top' } },
  ],
  catalog: [{ key: 'plat', kind: 'platforms', name: 'Plataformas' }, { key: 'my', kind: 'moonfin', moonfin_type: 'libraryTilesSmall' }],
}
home.connectHubHome({ profileToLocal: (w) => ({ ...w }), refresh: () => {} })
await home.prepareHubHome()

const s = effectiveSettings(chosenOf({ a: 5, fluxerChosen: true }))
assert.equal(s.a, 5) // lo elegido gana al valor del Hub
assert.equal(s.b, 2)
assert.ok(isLockedSetting('b') && isLockedSetting('maxBitrate') && !isLockedSetting('a'))
assert.deepEqual(s.homeRows.map((r) => [r.id, r.enabled]), [['resume', true], ['fluxer:top', true], ['fluxer:plat', false], ['library-tiles', false]])
assert.equal(s.homeRowTypes.rows.resume.type, 'classic')
assert.notEqual(s.featuredBarStyle, 'off')

// Quitar lo fijado no vale; quitar otra sí, y la barra sigue en su sitio.
const rest = home.takeHomeChanges(s, { homeRows: s.homeRows.map((r) => ({ ...r, enabled: r.id === 'fluxer:plat' })), other: 1 })
assert.deepEqual(rest, { other: 1 })
await new Promise((r) => setTimeout(r, 1400))
assert.deepEqual(globalThis.__put[0].rows.map((r) => r.key), ['mb', 'cw', 'plat'])
console.log('fluxerHubHome ok')
