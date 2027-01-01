// FluxerPlayer: todas las bibliotecas, en tarjetas apaisadas.
import FluxerGridPage from './FluxerGridPage.jsx'
import { getStore } from '../state/store.js'
import * as settings from '../state/settings.js'
import { router } from '../app/router.js'
import { routeForLibrary } from '../state/libraryRoutes.js'
import { isLiveTvLibrary, librariesForNav } from '../utils/liveTvLibrary.js'
import { itemImage, tileCard, tileOpts } from './fluxerTiles.js'
import $L from '../services/i18n.js'
import { fs } from './fluxerStrings.js'

const CELL = { cols: 4, w: 450, h: 322, gap: 20 }

const load = async () => {
  const all = getStore().libraries || []
  const live = settings.get('showLiveTvButton') !== false && all.some(isLiveTvLibrary)
  return librariesForNav(all, live).map((lib, i) => {
    const tags = lib.ImageTags || {}
    const at = { ...lib, Id: lib._imageItemId || lib.Id }
    const image = tags.Thumb ? itemImage(at, 'Thumb', tags.Thumb, { maxWidth: 640 }) : tags.Primary ? itemImage(at, 'Primary', tags.Primary, { maxWidth: 640 }) : ''
    return { ...tileCard(lib, i, { icon: 'lib_folder' }), image }
  })
}

const opts = () => ({ ...tileOpts(), cellW: 450, cellH: 322, cardW: 420, cardH: 236 + 50, posterH: 236 })

export default (props) => (
  <FluxerGridPage
    page={props.page}
    title={$L('Libraries')}
    empty={fs.noLibraries}
    load={load}
    cell={CELL}
    opts={opts()}
    onSelect={(card) => {
      getStore().navSection = card.raw.Id
      router.to(routeForLibrary(card.raw), { library: card.raw })
    }}
  />
)
