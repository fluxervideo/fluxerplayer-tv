// FluxerPlayer: qué vista de Favoritos se ve. La de Fluxer sale para todos una
// vez, aunque antes se hubiera elegido otra; luego se puede volver a cambiar.
import { createSignal } from 'solid-js'
import { getFromStorage, saveToStorage } from '../services/storage.js'

const KEY = 'favorites_viewStyle'
const DONE = 'fluxer_favorites_view_reset_v1'
export const FAVORITES_VIEWS = ['fluxer', 'home', 'library']

const [view, setView] = createSignal(null)
export const favoritesView = view

export const loadFavoritesView = async () => {
  if (!(await getFromStorage(DONE).catch(() => null))) {
    await saveToStorage(KEY, 'fluxer').catch(() => {})
    await saveToStorage(DONE, true).catch(() => {})
  }
  const stored = await getFromStorage(KEY).catch(() => null)
  setView(FAVORITES_VIEWS.includes(stored) ? stored : 'fluxer')
}

export const setFavoritesView = (value) => {
  setView(value)
  saveToStorage(KEY, value)
}
