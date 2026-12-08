// FluxerPlayer: «Plataformas» del menú.
import FluxerGridPage from './FluxerGridPage.jsx'
import { platformItems, platformsTitle } from './fluxerRows.js'
import { tileCard } from './fluxerTiles.js'
import { fs } from './fluxerStrings.js'

const load = async () =>
  (await platformItems()).map((it, i) => {
    const count = it.ChildCount || it.RecursiveItemCount || 0
    return tileCard(it, i, { subtitle: count ? fs.titlesCount(count) : '', icon: 'lib_folder' })
  })

export default (props) => <FluxerGridPage page={props.page} title={platformsTitle() || fs.platforms} empty={fs.noPlatforms} load={load} />
