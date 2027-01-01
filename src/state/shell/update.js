// Offering a new version: three seconds after a sign-in (with Update Notifications on) the releases
// are checked, and Settings' Check for Updates sends 'moonfin:show-update' to offer a version even
// after it was closed. App opens the panel.
import { checkForUpdates, dismissVersion, formatReleaseNotes, isVersionDismissed } from '../../services/versionChecker.js'
import * as settings from '../settings.js'
import { getStore } from '../store.js'
import { shell, shellApp } from './shellState.js'
import { autoInstallChanged, canUpdateItself, pendingUpdate, updateInBackground } from '../../fluxer/fluxerUpdate.js' // FLUXER
import { startEvents } from '../../fluxer/fluxerEvents.js' // FLUXER
import { startPlaybackLog } from '../../fluxer/fluxerPlaybackLog.js' // FLUXER

let info = null
let timer = null
let recheck = null // FLUXER

const offer = (next) => {
  info = next || null
  shell.update = info ? info.latestVersion : ''
  if (info && shellApp()) shellApp().maybeUpdate()
}

export const updateInfo = () => info
export const releaseNotes = () => (info ? formatReleaseNotes(info.releaseNotes) : '')

// FLUXER: donde se actualiza sola se busca al entrar, cada 30 minutos (10 con las betas) y al activar
// las betas. La ventana, solo al entrar y si no se puede en segundo plano.
const checkInBackground = async (first) => {
  clearTimeout(recheck)
  recheck = setTimeout(() => checkInBackground(false), settings.get('fluxerBetaUpdates') ? 600000 : 1800000)
  try {
    const next = await checkForUpdates(true, { includeDismissed: true })
    if (!next || (await updateInBackground(next))) return
    if (first && !(await isVersionDismissed(next.latestVersion))) offer(next)
  } catch (e) {
    console.warn('[VERSION] Check failed:', e)
  }
}
settings.onChange((keys) => {
  if (keys.indexOf('fluxerAutoInstall') >= 0) autoInstallChanged()
  // Los ajustes tardan un poco en guardarse.
  if (keys.indexOf('fluxerBetaUpdates') >= 0 && canUpdateItself()) setTimeout(() => checkInBackground(false), 1000)
})

let playbackLog = null // FLUXER: una vez
// Called whenever the sign-in or the setting changes.
export const scheduleUpdateCheck = () => {
  startEvents() // FLUXER: errores al Hub
  if (!playbackLog) playbackLog = startPlaybackLog() // FLUXER
  import('../../fluxer/fluxerRemote.js').then((m) => m.reportInstallation({ onlyIfChanged: true })).catch(() => {}) // FLUXER: la instalación, al Hub (el usuario no ve nada)
  clearTimeout(timer)
  clearTimeout(recheck) // FLUXER
  const store = getStore()
  if (!store || !store.authenticated || settings.get('updateNotificationsEnabled') === false) {
    offer(null)
    return
  }
  timer = setTimeout(() => {
    if (canUpdateItself()) return checkInBackground(true) // FLUXER
    checkForUpdates().then(offer, (e) => console.warn('[VERSION] Check failed:', e))
  }, 3000)
}

export const dismissUpdate = async () => {
  if (!info || !info.latestVersion) return
  await dismissVersion(info.latestVersion)
  offer(null)
}

if (typeof window !== 'undefined') {
  window.addEventListener('fluxer:offer-update', () => offer(pendingUpdate())) // FLUXER: el botón, sin descargar aún
  window.addEventListener('moonfin:show-update', () => {
    checkForUpdates(true, { includeDismissed: true }).then(async (next) => {
      if (next && !(await updateInBackground(next))) offer(next) // FLUXER
    }, (e) => console.warn('[VERSION] Check failed:', e))
  })
}
