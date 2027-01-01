// FluxerPlayer: todos los títulos de un universo («Ver todo»), por orden de estreno.
import { createEffect, createSignal, onCleanup, untrack } from 'solid-js'
import FluxerGridPage from './FluxerGridPage.jsx'
import { playThemeUrl, releaseThemeMusic } from '../state/themeMusic.js'
import { loadUniverse } from './fluxerUniverses.js'
import { tileCard } from './fluxerTiles.js'
import { fs } from './fluxerStrings.js'

export default function FluxerUniverseAll(props) {
  const [name, setName] = createSignal('')
  const [music, setMusic] = createSignal('')
  const musicOwner = {}
  createEffect(() => {
    const url = props.page.active() && music()
    untrack(() => (url ? playThemeUrl(musicOwner, url) : releaseThemeMusic(musicOwner)))
  })
  onCleanup(() => releaseThemeMusic(musicOwner))
  const load = async () => {
    const data = await loadUniverse(props.id)
    if (!data) return []
    setName(data.universe.name)
    setMusic(data.universe.music)
    return data.items
      .slice()
      .sort((a, b) => (a.ProductionYear || 9999) - (b.ProductionYear || 9999))
      .map((it, i) => tileCard(it, i, { subtitle: it.ProductionYear ? String(it.ProductionYear) : '', badges: true }))
  }
  return <FluxerGridPage page={props.page} title={name() || fs.universe} empty={fs.universeLoadFailed} load={load} hold />
}
