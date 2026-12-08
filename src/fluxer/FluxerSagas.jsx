// FluxerPlayer: todas las sagas («Ver todo» de la fila del inicio).
import { Show, createSignal, onMount } from 'solid-js'
import Grid from '../ui/components/Grid.jsx'
import Spinner from '../ui/components/Spinner.jsx'
import LibraryTile from '../ui/components/library/LibraryTile.jsx'
import { focusMs, slideMs } from '../ui/components/library/motion.js'
import { fitText, fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { router } from '../app/router.js'
import { focusNav } from '../app/focus.js'
import { getServerUrl } from '../services/jellyfinApi.js'
import { getImageUrl } from '../utils/helpers.js'
import { routeForItem } from '../state/libraryRoutes.js'
import { sagaItems } from './fluxerSagas.js'
import { fs } from './fluxerStrings.js'

const TOP = 210
const VIEW_H = 1080 - TOP

export default function FluxerSagas(props) {
  const [cards, setCards] = createSignal(null)
  let root
  let grid = null
  const focus = () => {
    if (props.page && !props.page.active()) return
    if (grid) grid.setFocus()
  }
  const opts = () => {
    const t = theme()
    return {
      cellW: 256, cellH: 462, padX: 10, padY: 12, cardW: 226, cardH: 339 + 70, posterH: 339, showText: true, ms: focusMs(200),
      slide: slideMs(200), artBg: t.os(0.05), mutedIcon: t.os(0.3), favY: 8, boldFont: uiFont('bold'), watchedBg: t.badgeWatched,
      onBadge: t.onBadge, tSize: 20, tY: 10, tLh: 33, sSize: 17, sY: 40, sLh: 33, loadingBg: t.os(0.07), titleColor: t.onSurface, subColor: t.os(0.6),
    }
  }
  onMount(async () => {
    await fontsReady()
    const items = await sagaItems().catch(() => [])
    setCards(
      items.map((it, i) => {
        const tag = it.ImageTags && it.ImageTags.Primary
        const title = fitText(it.Name, 20, 'medium', 220)
        return {
          key: `${it._fluxerSaga.id}-${i}`, idx: i, icon: 'lib_movie', title, titleFont: fontFor(title, 'medium'),
          subtitle: it.Subtitle, subtitleFont: uiFont(), fav: false, played: false, clip: null,
          image: it._fluxerPoster || (tag ? getImageUrl(it._serverUrl || getServerUrl(), it.Id, 'Primary', { tag, maxHeight: 420, quality: 85 }) : ''),
          raw: it,
        }
      }),
    )
    setTimeout(focus, 0)
  })
  return (
    <view
      ref={(n) => (root = n)}
      width={1920}
      height={1080}
      forwardFocus={() => {
        if (!grid) return false
        grid.setFocus()
        return true
      }}
      onLeft={() => {
        focusNav()
        return true
      }}
      onUp={() => {
        focusNav()
        return true
      }}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view width={1920} height={1080} colorTl={theme().background} colorTr={theme().surface} colorBl={theme().surface} colorBr={theme().surface} />
      <text fontFamily={uiFont('bold')} fontSize={40} x={100} y={125} lineHeight={48} color={theme().onSurface}>
        {fs.sagas}
      </text>
      <view x={80} y={TOP} width={1840} height={VIEW_H} clipping>
        <Show when={cards() && cards().length}>
          <Grid
            ref={(n) => (grid = n)}
            x={10}
            items={cards()}
            tile={LibraryTile}
            cols={7}
            tileW={256}
            tileH={462}
            gap={20}
            viewH={VIEW_H}
            opts={opts()}
            slideMs={slideMs(200)}
            onGridSelect={(card) => {
              const [path, data] = routeForItem(card.raw)
              router.to(path, data)
            }}
          />
        </Show>
      </view>
      <Show when={!cards()}>
        <Spinner x={928} y={560} size={64} />
      </Show>
      <Show when={cards() && !cards().length}>
        <text fontFamily={uiFont()} fontSize={26} x={960} y={560} mountX={0.5} color={theme().os(0.6)}>
          {fs.noSagas}
        </text>
      </Show>
    </view>
  )
}
