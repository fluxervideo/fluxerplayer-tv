// La tienda de temas con los exclusivos de Fluxer: node --conditions=browser src/services/themeStoreApi.check.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const js = (code) => ({ url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true })
registerHooks({
  resolve(spec, ctx, next) {
    if (/utils\/fetchTimeout(\.js)?$/.test(spec)) return js('export const fetchWithTimeout = (url, o) => fetch(url, o)')
    if (spec.startsWith('.') && !/\.m?js$/.test(spec)) spec += '.js'
    return next(spec, ctx)
  },
})

let offline = false
const ok = (o) => ({ ok: true, status: 200, text: async () => JSON.stringify(o) })
globalThis.fetch = async (url) => {
  if (url.endsWith('hub.fluxer.video/api/app/themes/index-v2.json')) {
    return ok({ themes: [{ id: 'noche', displayName: 'Noche', file: 'fluxer/noche.theme.json' }, { id: 'fuera', file: 'themes/fuera.theme.json' }] })
  }
  if (url.endsWith('hub.fluxer.video/api/app/themes/fluxer/noche.theme.json')) return ok({ id: 'noche' })
  if (url.includes('/Moonfin-Client/Themes/main/index-v2.json')) {
    if (offline) throw new TypeError('offline')
    return ok({ themes: [{ id: 'midnight', displayName: 'Midnight', file: 'themes/midnight.theme.json' }, { id: 'noche', file: 'themes/noche.theme.json' }] })
  }
  return { ok: false, status: 404, text: async () => '' }
}

const api = await import('./themeStoreApi.js')

// Los de Fluxer primero; uno del Hub fuera de su carpeta no vale, y la tienda normal no repite id.
assert.deepEqual((await api.fetchThemeStoreCatalog()).map((t) => [t.id, t.fluxer]), [['noche', true], ['midnight', false]])
assert.equal((await api.fetchThemeJson('fluxer/noche.theme.json')).id, 'noche')

// Sin la tienda normal, solo los de Fluxer.
offline = true
assert.deepEqual((await api.fetchThemeStoreCatalog()).map((t) => t.id), ['noche'])

console.log('ok themeStoreApi')
