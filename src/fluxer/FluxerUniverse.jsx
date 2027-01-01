// FluxerPlayer: la página de un universo: su fondo, su logo y lo que lleva visto; debajo, un cuadro por saga.
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, untrack } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fitText, fontsReady, textWidth } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { focusNav, focusSideNav } from '../app/focus.js'
import { playThemeUrl, releaseThemeMusic } from '../state/themeMusic.js'
import FluxerUniverseDuels from './FluxerUniverseDuels.jsx'
import { loadUniverse } from './fluxerUniverses.js'
import { isWatched } from './fluxerUniverseTiles.js'
import { useTrouble } from './fluxerTrouble.js'
import { sagaHold } from './fluxerHold.js'
import { sagaMarks, showSagaMenu } from './fluxerSagaWatched.js'
import { itemImage } from './fluxerTiles.js'
import { fs } from './fluxerStrings.js'

const CLEAR = '#00000000'
const COVER = { resizeMode: { type: 'cover' } }
const CONTAIN = { resizeMode: { type: 'contain' } }
const LEFT = 110
const W = 420
const H = 380
const STEP = W + 24
const TILES_Y = 1080 - H - 70
const BAR_W = 520

const backdropOf = (items) => {
  const item = items.find((it) => it.BackdropImageTags && it.BackdropImageTags.length)
  return item ? itemImage(item, 'Backdrop', item.BackdropImageTags[0], { maxWidth: 780, quality: 80 }) : ''
}

export default function FluxerUniverse(props) {
  const musicOwner = {}
  const [data, setData] = createSignal(null)
  const [loading, setLoading] = createSignal(true)
  const [index, setIndex] = createSignal(0)
  const [zone, setZone] = createSignal('tiles')
  const [focused, setFocused] = createSignal(false)
  let gone = false
  let duelsView = null
  onCleanup(() => {
    gone = true
    releaseThemeMusic(musicOwner)
  })

  const load = async () => {
    const next = await loadUniverse(props.id)
    if (gone) return
    if (next) {
      setData(next)
      setIndex(Math.min(index(), Math.max(0, next.tiles.length - 1)))
      if (!next.tiles.length) setZone('all')
    }
    setLoading(false)
  }
  onMount(async () => {
    await fontsReady()
    await load()
    if (!gone && props.page.active() && duelsView) duelsView.setFocus()
  })
  const trouble = useTrouble(() => !loading() && !data(), () => load(), () => fs.universeLoadFailed)
  // Al volver, lo que haya visto.
  createEffect(on(props.page.active, (active) => active && data() && load(), { defer: true }))

  const music = createMemo(() => (data() ? data().universe.music : ''))
  createEffect(() => {
    const url = props.page.active() && music()
    untrack(() => (url ? playThemeUrl(musicOwner, url) : releaseThemeMusic(musicOwner)))
  })

  const universe = () => data() && data().universe
  // Los que enseñan cada película al lado de la que copia tienen su página.
  const isDuels = createMemo(() => !!(data() && data().universe.sideBySide && data().duels.length))
  const tiles = () => (data() && !isDuels() ? data().tiles : [])
  const watched = () => (data() ? data().items.filter(isWatched).length : 0)
  const share = () => (data() && data().items.length ? watched() / data().items.length : 0)
  // Al volver no se redibujan los cuadros: los datos se leen por su puesto.
  const around = createMemo(() => {
    const out = []
    for (let i = Math.max(0, index() - 4); i <= Math.min(tiles().length - 1, index() + 5); i++) out.push(i)
    return out
  })
  const offset = () => {
    const total = tiles().length * STEP - 24
    return Math.max(0, Math.min(index() * STEP + W / 2 - (1920 - LEFT * 2) / 2, total - (1920 - LEFT * 2)))
  }
  const open = () => {
    if (zone() === 'all') return router.to(`/fluxer/universe/${props.id}/all`)
    const saga = tiles()[index()]
    if (saga) router.to(`/fluxer/universe-saga/${saga.id}`, { name: saga.name, universe: universe().name, music: saga.music || universe().music })
  }
  const hold = sagaHold({
    at: () => (zone() === 'tiles' && data() ? tiles()[index()] || null : null),
    press: open,
    menu: (saga, held) => showSagaMenu({ name: saga.name, held, open, load: () => saga.items }),
  })
  createEffect(on(sagaMarks, () => data() && load(), { defer: true }))
  const step = (by) => {
    if (by < 0 && (zone() === 'all' || index() === 0)) focusSideNav()
    else if (zone() === 'tiles') setIndex(Math.max(0, Math.min(tiles().length - 1, index() + by)))
    return true
  }
  const allW = () => Math.ceil(textWidth(fs.universeAll, 24, 'bold')) + 60
  const bg = (a) => theme().background.slice(0, 7) + a

  const Tile = (p) => {
    const saga = () => tiles()[p.i] || { items: [], name: '' }
    const hot = () => index() === p.i && zone() === 'tiles' && focused()
    const seen = () => saga().items.filter(isWatched).length
    const info = () => {
      const series = saga().items.filter((it) => it.Type === 'Series').length
      return [fs.universeCounts(saga().items.length - series, series), seen() > 0 && fs.sagaWatched(seen())].filter(Boolean).join('  ·  ')
    }
    const image = createMemo(() => saga().image || backdropOf(saga().items))
    const name = createMemo(() => fitText(saga().name, 32, 'bold', W - 48))
    return (
      <view
        x={p.i * STEP}
        width={W}
        height={H}
        pivot={0.5}
        scale={hot() ? 1.035 : 1}
        transition={tx({ scale: { duration: 150 } })}
        onPointerOver={() => {
          setZone('tiles')
          setIndex(p.i)
        }}
        onPointerClick={() => {
          open()
          return true
        }}
      >
        <view width={W} height={H} borderRadius={20} color={theme().surface} />
        <view>
          <Show when={image()} keyed>
            {(url) => <view width={W} height={H} borderRadius={20} src={url} textureOptions={COVER} />}
          </Show>
        </view>
        <view y={H - 230} width={W} height={230} borderRadius={[0, 0, 20, 20]} colorTop="#03081700" colorBottom="#030817f5" />
        <text fontFamily={fontFor(name(), 'bold')} fontSize={32} x={24} y={H - 98} lineHeight={40} color="#ffffff">
          {name() || ' '}
        </text>
        <text fontFamily={fontFor(info())} fontSize={21} x={24} y={H - 52} lineHeight={28} maxWidth={W - 40} maxLines={1} color="#ffffffe0">
          {info() || ' '}
        </text>
        <view x={16} y={H - 14} width={Math.max(0.01, saga().items.length ? ((W - 32) * seen()) / saga().items.length : 0)} height={6} borderRadius={3} color={seen() ? theme().accent : CLEAR} />
        <view width={W} height={H} borderRadius={20} color={CLEAR} border={{ width: 4, color: hot() ? hex(theme().focus) : 0 }} />
      </view>
    )
  }

  return (
    <view
      width={1920}
      height={1080}
      autofocus
      forwardFocus={() => {
        if (!duelsView) return false
        duelsView.setFocus()
        return true
      }}
      onFocusChanged={setFocused}
      onLeft={() => step(-1)}
      onRight={() => step(1)}
      onUp={() => {
        if (zone() === 'tiles' && data()) setZone('all')
        else focusNav()
        return true
      }}
      onDown={() => {
        if (tiles().length) setZone('tiles')
        return true
      }}
      onCaptureEnter={hold.down}
      onCaptureEnterRelease={hold.up}
      onMenu={hold.menu}
      onEnter={() => {
        if (data()) open()
        else if (!loading()) {
          setLoading(true)
          load()
        }
        return true
      }}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view width={1920} height={1080} color={theme().background} />
      <view>
        <Show when={universe() && !isDuels() && universe().hero} keyed>
          {(url) => <view width={1920} height={1080} src={url} textureOptions={COVER} />}
        </Show>
      </view>
      <view width={1300} height={1080} colorLeft={bg('d9')} colorRight={bg('00')} />
      <view width={1920} height={260} colorTop={bg('80')} colorBottom={bg('00')} />
      <view y={420} width={1920} height={660} colorTop={bg('00')} colorBottom={bg('ff')} />
      <view>
        <Show when={universe() && !isDuels()}>
          <text fontFamily={uiFont('bold')} fontSize={22} x={LEFT} y={110} lineHeight={28} letterSpacing={5} color={theme().accent}>
            {fs.universe.toUpperCase()}
          </text>
          <view>
            <Show when={universe().logo} keyed fallback={
              <text fontFamily={fontFor(universe().name, 'bold')} fontSize={textWidth(universe().name, 84, 'bold') > 1100 ? 56 : 84} x={LEFT} y={230} lineHeight={98} color={theme().onSurface}>
                {universe().name || ' '}
              </text>
            }>
              {(url) => <view x={LEFT} y={170} width={560} height={210} src={url} textureOptions={CONTAIN} />}
            </Show>
          </view>
          <text fontFamily={uiFont('medium')} fontSize={26} x={LEFT} y={430} lineHeight={34} color={theme().onSurface}>
            {fs.universeWatched(watched(), data().items.length)}
          </text>
          <view x={LEFT} y={480} width={BAR_W} height={9} borderRadius={4} color={theme().os(0.28)} />
          <view x={LEFT} y={480} width={Math.max(0.01, BAR_W * share())} height={9} borderRadius={4} color={share() ? theme().accent : CLEAR} />
          <view
            x={1920 - LEFT}
            y={96}
            mountX={1}
            width={allW()}
            height={64}
            borderRadius={32}
            color={zone() === 'all' && focused() ? theme().focus : theme().os(0.16)}
            onPointerOver={() => setZone('all')}
            onPointerClick={() => {
              setZone('all')
              open()
              return true
            }}
          >
            <text fontFamily={uiFont('bold')} fontSize={24} x={30} y={18} lineHeight={28} color={zone() === 'all' && focused() ? theme().onFocus : theme().onSurface}>
              {fs.universeAll}
            </text>
          </view>
          <view x={LEFT - offset()} y={TILES_Y} width={Math.max(1, tiles().length * STEP)} height={H} transition={tx({ x: { duration: 200, easing: 'ease-out' } })}>
            <For each={around()}>{(i) => <Tile i={i} />}</For>
          </view>
        </Show>
      </view>
      <view>
        <Show when={loading() && !data()}>
          <Spinner x={928} y={508} size={64} />
        </Show>
      </view>
      <view>
        <Show when={!loading() && !data()}>
          <text fontFamily={uiFont()} fontSize={28} x={960} y={490} mountX={0.5} color={theme().onSurface}>
            {trouble()}
          </text>
          <view x={860} y={550} width={200} height={68} borderRadius={14} color={theme().accent}>
            <text fontFamily={uiFont('bold')} fontSize={24} x={100} y={21} mountX={0.5} lineHeight={28} color={theme().onAccent}>
              {fs.retry}
            </text>
          </view>
        </Show>
      </view>
      <view>
        <Show when={isDuels()}>
          <FluxerUniverseDuels data={data()} reload={load} view={(v) => (duelsView = v)} />
        </Show>
      </view>
    </view>
  )
}
