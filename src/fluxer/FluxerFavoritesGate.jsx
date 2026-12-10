// FluxerPlayer: abre la vista de Favoritos elegida, la de Fluxer o una de las
// dos de Moonfin.
import { Show, onMount } from 'solid-js'
import Favorites from '../pages/Library/Favorites.jsx'
import FluxerFavorites from './FluxerFavorites.jsx'
import { favoritesView, loadFavoritesView } from './fluxerFavoritesView.js'

export default function FluxerFavoritesGate(props) {
  onMount(() => {
    if (!favoritesView()) loadFavoritesView()
  })
  return (
    <view width={1920} height={1080} forwardFocus={0}>
      <Show when={favoritesView()} keyed>
        {(v) => (v === 'fluxer' ? <FluxerFavorites {...props} /> : <Favorites {...props} />)}
      </Show>
    </view>
  )
}
