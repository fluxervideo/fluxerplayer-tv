// FluxerPlayer: «Universos»: todos, cada uno con su imagen y su logo. Los que enseñan cada película al lado de la
// que copia, al final y a todo lo ancho.
import { For, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fitText, fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { focusNav } from '../app/focus.js'
import FluxerRowsView from './FluxerRowsView.jsx'
import { DUEL, DUEL_FONT, DuelPoster, posterUrl } from './FluxerDuelArt.jsx'
import { duelCovers, loadUniverses } from './fluxerUniverses.js'
import { useTrouble } from './fluxerTrouble.js'
import { fs } from './fluxerStrings.js'

const CLEAR = '#00000000'
const COVER = { resizeMode: { type: 'cover' } }
const CONTAIN = { resizeMode: { type: 'contain' } }
const TOP = 210
const LEFT = 100
const STEP = 600
const W = 572
const H = 300
const BANNER_W = STEP * 2 + W
const BANNER_H = 400
const COVER_H = 368
const COVER_W = COVER_H / 1.5

const Ring = (props) => <view width={props.w} height={props.h} borderRadius={20} color={CLEAR} border={{ width: 4, color: props.on ? props.color : 0 }} />

function UniverseTile(props) {
  const u = () => props.universe
  const title = createMemo(() => fitText(u().name, 40, 'bold', W - 40))
  return (
    <view x={props.x} y={12} width={W} height={H} pivot={0.5} scale={props.hot ? 1.03 : 1} transition={tx({ scale: { duration: 150 } })} {...props.pointer}>
      <view width={W} height={H} borderRadius={20} colorTop={theme().accentA(0.35)} colorBottom={theme().os(0.08)} />
      <view>
        <Show when={u().card}>
          <view width={W} height={H} borderRadius={20} src={u().card.replace('/t/p/w1280/', '/t/p/w780/')} textureOptions={COVER} />
        </Show>
      </view>
      <view width={W} height={H} borderRadius={20} colorTop="#03081740" colorBottom="#030817eb" />
      <view>
        <Show when={u().logo} fallback={
          <text fontFamily={fontFor(title(), 'bold')} fontSize={40} x={W / 2} y={190} mountX={0.5} lineHeight={48} color="#ffffff">
            {title() || ' '}
          </text>
        }>
          <view x={(W - 340) / 2} y={118} width={340} height={118} src={u().logo} textureOptions={CONTAIN} />
        </Show>
      </view>
      <text fontFamily={uiFont()} fontSize={22} x={W / 2} y={252} mountX={0.5} lineHeight={28} color="#ffffffe0">
        {fs.universeCounts(u().movies, u().series) || ' '}
      </text>
      <Ring w={W} h={H} on={props.hot} color={hex(theme().focus)} />
    </view>
  )
}

// Con sus carátulas asomando por abajo; al elegirlo, suben.
function DuelBanner(props) {
  const [covers, setCovers] = createSignal([])
  let gone = false
  onCleanup(() => (gone = true))
  onMount(() => duelCovers(props.universe).then((items) => !gone && setCovers(items.map((it) => posterUrl(it)).filter(Boolean))).catch(() => {}))
  const from = BANNER_W * 0.36
  const step = () => Math.min(210, (BANNER_W - from - COVER_W - 60) / Math.max(1, covers().length - 1))
  const drop = (i) => COVER_H * (props.hot ? (i % 2 ? 0.15 : 0.08) : i % 3 === 2 ? 0.11 : i % 2 ? 0.26 : 0.16)
  return (
    <view x={LEFT} y={12} width={BANNER_W} height={BANNER_H} pivot={0.5} scale={props.hot ? 1.012 : 1} transition={tx({ scale: { duration: 150 } })} {...props.pointer}>
      <view width={BANNER_W} height={BANNER_H} borderRadius={20} color={DUEL.yellow} />
      <view width={BANNER_W} height={BANNER_H} clipping>
        <For each={covers()}>
          {(url, i) => (
            <view x={from + i() * step()} y={drop(i())} transition={tx({ y: { duration: 250, easing: 'ease-out' } })}>
              <view width={COVER_W} height={COVER_H} pivot={0.5} rotation={((i() % 3 === 2 ? -2 : i() % 2 ? 4 : -5) * Math.PI) / 180}>
                <view width={COVER_W} height={COVER_H} borderRadius={9} color="#ffffffff" />
                <DuelPoster x={5} y={5} w={COVER_W - 10} h={COVER_H - 10} url={url} />
              </view>
            </view>
          )}
        </For>
      </view>
      <text fontFamily={DUEL_FONT} fontSize={props.universe.name.length > 12 ? 52 : 72} x={60} y={92} lineHeight={84} maxWidth={from - 70} maxLines={1} color={DUEL.black}>
        {props.universe.name || ' '}
      </text>
      <text fontFamily={fontFor(props.universe.description, 'bold')} fontSize={30} x={60} y={192} lineHeight={38} maxWidth={from - 90} maxLines={4} color={DUEL.black}>
        {props.universe.description || ' '}
      </text>
      <Ring w={BANNER_W} h={BANNER_H} on={props.hot} color={0xffffffff} />
    </view>
  )
}

export default function FluxerUniverses(props) {
  const [list, setList] = createSignal(null)
  let view = null
  let root = null
  const open = (u) => router.to(`/fluxer/universe/${u.id}`)
  const load = async () => {
    setList((await loadUniverses()) || [])
    setTimeout(() => (!props.page || props.page.active()) && root && root.setFocus(), 0)
  }
  onMount(async () => {
    await fontsReady()
    load()
  })
  const trouble = useTrouble(() => list() && !list().length, load, () => fs.noUniverses)
  const rows = createMemo(() => {
    const all = list() || []
    const plain = all.filter((u) => !u.sideBySide)
    const out = []
    for (let i = 0; i < plain.length; i += 3) {
      const part = plain.slice(i, i + 3)
      out.push({
        h: H + 30, count: part.length, columns: 3, press: (c) => open(part[c]),
        render: (hot, pointer) => <For each={part}>{(u, c) => <UniverseTile universe={u} x={LEFT + c() * STEP} hot={hot(c())} pointer={pointer(c())} />}</For>,
      })
    }
    all.filter((u) => u.sideBySide).forEach((u) => out.push({
      h: BANNER_H + 30, count: 1, columns: 1, press: () => open(u),
      render: (hot, pointer) => <DuelBanner universe={u} hot={hot(0)} pointer={pointer(0)} />,
    }))
    return out
  })
  const toNav = () => focusNav() || true
  return (
    <view
      ref={(n) => (root = n)}
      width={1920}
      height={1080}
      forwardFocus={() => {
        if (!view) return false
        view.setFocus()
        return true
      }}
      onLeft={() => true}
      onUp={toNav}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view width={1920} height={1080} colorTl={theme().background} colorTr={theme().surface} colorBl={theme().surface} colorBr={theme().surface} />
      <text fontFamily={fontFor(fs.universes, 'bold')} fontSize={40} x={LEFT} y={125} lineHeight={48} color={theme().onSurface}>
        {fs.universes}
      </text>
      <view>
        <Show when={rows().length}>
          <FluxerRowsView y={TOP} height={1080 - TOP} rows={rows()} view={(v) => (view = v)} />
        </Show>
      </view>
      <view>
        <Show when={!list()}>
          <Spinner x={928} y={560} size={64} />
        </Show>
      </view>
      <view>
        <Show when={list() && !list().length}>
          <text fontFamily={uiFont()} fontSize={26} x={960} y={560} mountX={0.5} color={theme().os(0.6)}>
            {trouble()}
          </text>
        </Show>
      </view>
    </view>
  )
}
