// «Instalar actualizaciones automáticamente»: apagado, lo descargado no arranca solo.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const js = (code) => ({ url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true })
registerHooks({
  resolve(spec, ctx, next) {
    if (/state\/settings\.js$/.test(spec)) return js('const s = {}; export const get = (k) => s[k]; export const set = (k, v) => { s[k] = v }')
    if (/shell\/shellState\.js$/.test(spec)) return js('export const shell = {}; export const shellApp = () => null')
    if (/services\/versionChecker\.js$/.test(spec)) return js('export const downloadOtaUpdate = (m, on) => window.__moonfinOta.download(m, on)')
    if (/utils\/appLifecycle\.js$/.test(spec)) return js('export const relaunchApp = () => window.location.reload()')
    return next(spec, ctx)
  },
})

const RUNNING = '1.0.0'
process.env.REACT_APP_VERSION = RUNNING
const READY = 'moonfin_update_ready'
const data = {}
globalThis.localStorage = {
  getItem: (k) => (k in data ? data[k] : null),
  setItem: (k, v) => { data[k] = String(v) },
  removeItem: (k) => { delete data[k] },
}
const events = []
let reloads = 0
let downloads = 0
globalThis.window = {
  localStorage: globalThis.localStorage,
  MOONFIN_OTA: { shell: 's1' },
  location: { reload: () => reloads++ },
  addEventListener() {},
  dispatchEvent: (e) => events.push(e.type),
  __moonfinOta: {
    read: () => {},
    ready: () => (data[READY] || '').split(' ')[0] || null,
    download: async (m) => { downloads++; data[READY] = `${m.version} s1` },
  },
}

const settings = await import('../state/settings.js')
const { shell } = await import('../state/shell/shellState.js')
const u = await import('./fluxerUpdate.js')
const next = (version, ready) => ({ latestVersion: version, ota: ready ? { ready: true } : { manifest: { version, bytes: 1 } } })
const settle = () => new Promise((r) => setTimeout(r, 20))

// Encendido: se descarga y arranca sola la próxima vez.
assert.equal(u.autoInstall(), true)
assert.equal(await u.updateInBackground(next('1.1.0')), true)
await settle()
assert.equal(downloads, 1)
assert.equal(data[READY], '1.1.0 s1')

// Se apaga con ella ya descargada: sigue arrancando la que está en marcha.
settings.set('fluxerAutoInstall', false)
u.autoInstallChanged()
assert.equal(data[READY], '1.0.0 s1')
assert.equal(shell.fluxerUpdate, '1.1.0')

// Al encenderlo, vuelve a quedar lista; apagado otra vez, el botón la pone.
settings.set('fluxerAutoInstall', true)
u.autoInstallChanged()
assert.equal(data[READY], '1.1.0 s1')
settings.set('fluxerAutoInstall', false)
u.autoInstallChanged()
u.relaunchToUpdate()
assert.equal(data[READY], '1.1.0 s1')
assert.equal(reloads, 1)

// Apagado y sin descargar: no se baja sola, y el botón abre la ventana.
data[READY] = '1.0.0 s1'
assert.equal(await u.updateInBackground(next('1.2.0')), true)
await settle()
assert.equal(downloads, 1)
assert.equal(shell.fluxerUpdate, '1.2.0')
u.relaunchToUpdate()
assert.deepEqual(events, ['fluxer:offer-update'])
assert.equal(reloads, 1)

// Descargada desde esa ventana: ya aceptada, no se retiene.
data[READY] = '1.2.0 s1'
await u.updateInBackground(next('1.2.0', true))
assert.equal(data[READY], '1.2.0 s1')
u.relaunchToUpdate()
assert.equal(reloads, 2)
process.exit(0)
