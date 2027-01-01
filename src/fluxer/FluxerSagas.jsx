// FluxerPlayer: todas las sagas («Ver todo» de la fila del inicio).
import FluxerGridPage from './FluxerGridPage.jsx'
import { sagaItems } from './fluxerSagas.js'
import { sagaMarks, withProgress } from './fluxerSagaWatched.js'
import { tileCard } from './fluxerTiles.js'
import { fs } from './fluxerStrings.js'

const load = async () => (await withProgress(await sagaItems())).map((it, i) => tileCard(it, i, { subtitle: it.Subtitle }))

export default (props) => <FluxerGridPage page={props.page} title={fs.sagas} empty={fs.noSagas} load={load} hold again={sagaMarks} />
