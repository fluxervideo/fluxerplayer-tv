// Local settings, stored under the 'settings' key earlier versions used. all() reads
// store.settingsVersion, which bumps on every change, and get() follows its own key alone, so a memo
// or JSX that reads a setting runs again when it changes. Listeners (settingsSync) hear every change
// except silent ones, which are values pulled from the server.
import { batch, createSignal, getListener } from 'solid-js'
import { defaultSettings } from '../context/defaultSettings.js'
import { getFromStorage, saveToStorage } from '../services/storage.js'
import { withoutRetiredRows } from '../utils/homeLayout.js'
import { migrateBlurs } from '../utils/blurScale.js'
import { withRowTypesPatch } from '../utils/homeRowTypes.js'
import { getStore } from './store.js'
import { chosenOf, effectiveSettings, ownSettings, takeThemeChanges } from '../fluxer/fluxerSettings.js'
import { takeHomeChanges } from '../fluxer/fluxerHubHome.js'

// FLUXER: `chosen` es lo que guarda el usuario y `settings` lo que vale (fluxerSettings.js).
let chosen = chosenOf(null)
let settings = effectiveSettings(chosen)
export const refreshLayers = () => {
  settings = effectiveSettings(chosen)
  mirrorTruehd()
  bump(Object.keys(signals))
}
// Al cambiar de usuario, lo que se guarda en su cuenta se olvida: cada uno trae lo suyo.
export const startOwner = (owner, keys) => {
  if (chosen.fluxerOwner === owner) return
  const next = { ...chosen, fluxerOwner: owner }
  if (chosen.fluxerOwner) keys.forEach((key) => delete next[key])
  chosen = next
  persist()
  ownerListeners.forEach((fn) => fn())
  refreshLayers()
}
// Lo del usuario, sin lo que pone el tema.
export const own = () => ownSettings(chosen)
const ownerListeners = []
export const onOwner = (fn) => ownerListeners.push(fn)
let saveTimer = null
const listeners = []

export const onChange = (fn) => {
  listeners.push(fn)
}

const tell = (keys, options) => {
  if (options && options.silent) return
  listeners.forEach((fn) => fn(keys))
}

const track = () => getStore().settingsVersion
// A signal for each key something has read with get().
const signals = {}
const trackKey = (key) => {
  if (!getListener()) return
  if (!signals[key]) signals[key] = createSignal(0)
  signals[key][0]()
}

// The Tizen and webOS playback code reads the TrueHD opt-in from localStorage, since it can't reach this store.
const mirrorTruehd = () => {
  try {
    if (settings.experimentalTruehd) window.localStorage.setItem('moonfin.experimentalTruehd', 'true')
    else window.localStorage.removeItem('moonfin.experimentalTruehd')
  } catch (e) {}
}

const bump = (keys) =>
  batch(() => {
    const s = getStore()
    s.settingsVersion = s.settingsVersion + 1
    keys.forEach((key) => signals[key] && signals[key][1]((n) => n + 1))
  })

export const loadSettings = async () => {
  const stored = await getFromStorage('settings')
  chosen = chosenOf(stored)
  if (chosen.homeRows) chosen.homeRows = withoutRetiredRows(chosen.homeRows)
  if (stored && stored.blurScale !== 25) {
    chosen = migrateBlurs(chosen)
    persist()
  }
  if (stored && stored.hideDetailsMediaDescription === true) {
    if (stored.hideDetailsMediaDescriptionMovie === undefined) chosen.hideDetailsMediaDescriptionMovie = true
    if (stored.hideDetailsMediaDescriptionEpisode === undefined) chosen.hideDetailsMediaDescriptionEpisode = true
  }
  // The media bar used to follow the screens switch, so settings saved before it had its own start from that.
  if (stored && stored.themeMediaBarLayout === undefined) chosen.themeMediaBarLayout = stored.themeScreenLayouts === true
  settings = effectiveSettings(chosen)
  mirrorTruehd()
  // Anything computed from the defaults before this ran computes again.
  bump(Object.keys(signals))
  return settings
}

export const get = (key) => {
  trackKey(key)
  return settings[key]
}
export const all = () => {
  track()
  return settings
}

const persist = () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => saveToStorage('settings', chosen), 300)
}

export const set = (key, value, options) => {
  if (settings[key] === value) return
  update({ [key]: value }, options)
}

// Home's row types and the old row style fields are kept in step, see homeRowTypes.js.
export const update = (patch, options) => {
  patch = withRowTypesPatch(settings, patch)
  const before = settings
  let keys = Object.keys(patch)
  if (!options || !options.silent) {
    patch = takeHomeChanges(settings, patch)
    // FLUXER: con un tema Fluxer puesto, lo suyo se queda en el tema y no se sube a la cuenta.
    const own = takeThemeChanges(patch)
    if (own !== patch) keys = keys.filter((key) => key in own || !(key in patch))
    patch = own
  }
  chosen = { ...chosen, ...patch }
  settings = effectiveSettings(chosen)
  mirrorTruehd()
  persist()
  // FLUXER: un tema o el Hub pueden cambiar también otras.
  bump(Object.keys({ ...before, ...settings }).filter((key) => settings[key] !== before[key]))
  tell(keys, options)
}
