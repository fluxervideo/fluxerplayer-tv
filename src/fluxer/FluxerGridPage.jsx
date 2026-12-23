// FluxerPlayer: una página con una rejilla de carteles. Props: `title`, `empty`, `load` (los carteles), `page`.
// Opcionales: `note` (debajo del título), `cell`, `opts` y `tile` (otro cartel) y `onSelect(card)`:
// si devuelve true, los carteles se vuelven a leer.
import { Show, createSignal, onMount } from 'solid-js'
import Grid from '../ui/components/Grid.jsx'
import Spinner from '../ui/components/Spinner.jsx'
import LibraryTile from '../ui/components/library/LibraryTile.jsx'
import { slideMs } from '../ui/components/library/motion.js'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { router } from '../app/router.js'
import { focusNav } from '../app/focus.js'
import { routeForItem } from '../state/libraryRoutes.js'
import { TILE, tileOpts } from './fluxerTiles.js'

const TOP = 210
const VIEW_H = 1080 - TOP
const toNav = () => {
  focusNav()
  return true
}

export default function FluxerGridPage(props) {
  const [cards, setCards] = createSignal(null)
  let grid = null
  const focus = () => {
    if (props.page && !props.page.active()) return
    if (grid) grid.setFocus()
  }
  const read = async () => {
    setCards(await props.load().catch(() => []))
    setTimeout(focus, 0)
  }
  onMount(async () => {
    await fontsReady()
    await read()
  })
  const cell = () => props.cell || TILE
  const select = async (card) => {
    if (!props.onSelect) {
      const [path, data] = routeForItem(card.raw)
      return router.to(path, data)
    }
    if (await props.onSelect(card)) read()
  }
  return (
    <view
      width={1920}
      height={1080}
      forwardFocus={() => {
        if (!grid) return false
        grid.setFocus()
        return true
      }}
      onLeft={toNav}
      onUp={toNav}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view width={1920} height={1080} colorTl={theme().background} colorTr={theme().surface} colorBl={theme().surface} colorBr={theme().surface} />
      <text fontFamily={fontFor(props.title, 'bold')} fontSize={40} x={100} y={125} lineHeight={48} color={theme().onSurface}>
        {props.title}
      </text>
      <Show when={props.note}>
        <text fontFamily={uiFont()} fontSize={24} x={100} y={172} lineHeight={30} color={theme().os(0.6)}>
          {props.note}
        </text>
      </Show>
      <view x={80} y={TOP} width={1840} height={VIEW_H} clipping>
        <Show when={cards() && cards().length}>
          <Grid
            ref={(n) => (grid = n)}
            x={10}
            items={cards()}
            tile={props.tile || LibraryTile}
            cols={cell().cols}
            tileW={cell().w}
            tileH={cell().h}
            gap={cell().gap}
            viewH={VIEW_H}
            opts={props.opts || tileOpts()}
            slideMs={slideMs(200)}
            onGridSelect={select}
          />
        </Show>
      </view>
      <Show when={!cards()}>
        <Spinner x={928} y={560} size={64} />
      </Show>
      <Show when={cards() && !cards().length}>
        <text fontFamily={uiFont()} fontSize={26} x={960} y={560} mountX={0.5} color={theme().os(0.6)}>
          {props.empty}
        </text>
      </Show>
    </view>
  )
}
