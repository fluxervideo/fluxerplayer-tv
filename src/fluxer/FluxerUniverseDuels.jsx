// FluxerPlayer: la página de un universo que enseña cada película al lado de la que copia. Arriba, la pareja
// elegida partida en dos: OK en una mitad la empieza. Debajo, las parejas por grupos; con OK, una sube.
import { For, Show, createMemo, createSignal } from 'solid-js'
import { fontFor, uiFont } from '../ui/text.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { playRoute, routeForItem } from '../state/libraryRoutes.js'
import FluxerRowsView from './FluxerRowsView.jsx'
import { DUEL, DUEL_FONT, DuelDays, DuelPoster, narrowFont, posterUrl } from './FluxerDuelArt.jsx'
import { itemImage } from './fluxerTiles.js'
import { aloneItems, duelGroups, isWatched } from './fluxerUniverseTiles.js'
import { textWidth } from '../ui/components/library/measure.js'
import { fs } from './fluxerStrings.js'

const CLEAR = '#00000000'
const COVER = { resizeMode: { type: 'cover' } }
const SIDE = 110
const ROOM = 1920 - SIDE * 2
const GAP = 24
const HERO_H = 670
const LINE = 12
const IMAGE_W = 1230
const PAD = 11
const PAIRS = { columns: 5, w: (ROOM - GAP * 4) / 5 }
const ALONE = { columns: 8, w: (ROOM - GAP * 7) / 8 }
const MOVE = { duration: 260, easing: 'ease-out' }

const go = ([path, data]) => router.to(path, data)
const backdropUrl = (item) => {
  const tags = item.BackdropImageTags
  return tags && tags.length ? itemImage(item, 'Backdrop', tags[0], { maxWidth: 1280, quality: 85 }) : posterUrl(item, 1000)
}
const yearOf = (item) => [item.ProductionYear && String(item.ProductionYear), isWatched(item) && fs.universeSeen].filter(Boolean).join(' · ')
const aboutOf = (item) => [
  item.ProductionYear && String(item.ProductionYear),
  item.CommunityRating > 0 && fs.universeRating(item.CommunityRating.toFixed(1)),
  isWatched(item) && fs.universeSeen,
].filter(Boolean).join(' · ')
const chunks = (list, size) => list.reduce((out, it, i) => {
  if (i % size) out[out.length - 1].push(it)
  else out.push([it])
  return out
}, [])

function PlayPill(props) {
  const w = () => Math.ceil(textWidth(props.label, 36, 'bold')) + 142
  return (
    <view x={props.x} y={props.y} mountX={0.5} mountY={0.5} width={w()} height={100} borderRadius={50} color={props.color} alpha={props.on ? 1 : 0} transition={tx({ alpha: MOVE })}>
      <view x={24} y={14} width={72} height={72} src="icons/play_arrow_rounded.webp" color={DUEL.black} />
      <text fontFamily={uiFont('bold')} fontSize={36} x={100} y={28} lineHeight={44} color={DUEL.black}>
        {props.label}
      </text>
    </view>
  )
}

// La pareja elegida. La mitad con el mando se ensancha y la otra se apaga.
function Hero(props) {
  const left = () => props.hot(0)
  const right = () => props.hot(1)
  const cut = () => 960 + (left() ? 120 : right() ? -120 : 0)
  const duel = () => props.duel()
  const shade = (w) => [
    <view width={w} height={230} colorTop="#00000077" colorBottom={CLEAR} />,
    <view y={300} width={w} height={HERO_H - 300} colorTop={CLEAR} colorBottom="#000000e6" />,
  ]
  const Image = (p) => (
    <view>
      <Show when={backdropUrl(p.item())} keyed>
        {(url) => <view width={IMAGE_W} height={HERO_H} src={url} textureOptions={COVER} />}
      </Show>
    </view>
  )
  return (
    <view width={1920} height={HERO_H} color="#000000ff">
      <view width={IMAGE_W} height={HERO_H} {...props.pointer(0)}>
        <Image item={() => duel().original} />
        {shade(IMAGE_W)}
        <view width={IMAGE_W} height={HERO_H} color="#000000ff" alpha={right() ? 0.45 : 0} transition={tx({ alpha: MOVE })} />
      </view>
      <view width={cut() - LINE / 2} height={HERO_H} color={CLEAR} border={{ width: 12, color: left() ? 0xffffffff : 0 }} transition={tx({ width: MOVE })} />
      <view x={cut()} width={IMAGE_W} height={HERO_H} color="#000000ff" transition={tx({ x: MOVE })} {...props.pointer(1)}>
        <Image item={() => duel().copy} />
        {shade(IMAGE_W)}
        <view width={IMAGE_W} height={HERO_H} color="#000000ff" alpha={left() ? 0.45 : 0} transition={tx({ alpha: MOVE })} />
      </view>
      <view x={1920} mountX={1} width={1920 - cut() - LINE / 2} height={HERO_H} color={CLEAR} border={{ width: 12, color: right() ? 0xffffffff : 0 }} transition={tx({ width: MOVE })} />
      <view x={cut() - LINE / 2} width={LINE} height={HERO_H} color={DUEL.yellow} transition={tx({ x: MOVE })} />

      <PlayPill x={530} y={250} label={fs.universeOriginalMark} color="#ffffffff" on={left()} />
      <PlayPill x={1390} y={290} label={fs.universeCopyMark} color={DUEL.yellow} on={right()} />

      <text fontFamily={narrowFont(duel().original.Name || '')} fontSize={66} x={SIDE} y={HERO_H - 90} mountY={1} lineHeight={70} maxWidth={690} maxLines={3} color="#ffffff">
        {duel().original.Name || ' '}
      </text>
      <text fontFamily={fontFor(aboutOf(duel().original), 'medium')} fontSize={28} x={SIDE} y={HERO_H - 78} lineHeight={36} color="#ffffff">
        {aboutOf(duel().original) || ' '}
      </text>
      <text fontFamily={DUEL_FONT} fontSize={48} x={1920 - SIDE} y={HERO_H - 90} mountX={1} mountY={1} lineHeight={54} maxWidth={690} maxLines={3} textAlign="right" color={DUEL.yellow}>
        {duel().copy.Name || ' '}
      </text>
      <text fontFamily={fontFor(aboutOf(duel().copy), 'medium')} fontSize={28} x={1920 - SIDE} y={HERO_H - 78} mountX={1} lineHeight={36} color="#ffffff">
        {aboutOf(duel().copy) || ' '}
      </text>

      <view x={1920 - SIDE} y={40} mountX={1} width={props.brandW + 50} height={104} pivot={0.5} rotation={(2.5 * Math.PI) / 180} color={DUEL.yellow}>
        <text fontFamily={DUEL_FONT} fontSize={70} x={(props.brandW + 50) / 2} y={10} mountX={0.5} lineHeight={84} color={DUEL.black}>
          {props.name}
        </text>
      </view>
      <view x={cut()} transition={tx({ x: MOVE })}>
        <Show when={duel().days !== null}>
          <DuelDays x={0} y={HERO_H / 2} size={200} days={duel().days} />
        </Show>
      </view>
    </view>
  )
}

function Bar(props) {
  return (
    <view width={1920} height={92} color={DUEL.yellow}>
      <text fontFamily={uiFont('medium')} fontSize={25} x={SIDE} y={12} lineHeight={34} maxWidth={1270} maxLines={2} color={DUEL.black}>
        {fs.universeSidesHint}
      </text>
      <text fontFamily={uiFont('medium')} fontSize={24} x={1420} y={16} lineHeight={30} color={DUEL.black}>
        {fs.universeCopiesWatched(props.watched, props.total)}
      </text>
      <view x={1420} y={56} width={390} height={14} borderRadius={7} color="#00000022" />
      <view x={1420} y={56} width={Math.max(0.01, (390 * props.watched) / Math.max(1, props.total))} height={14} borderRadius={7} color={props.watched ? DUEL.black : CLEAR} />
    </view>
  )
}

// Un póster con su nombre y su año; la copia, sobre amarillo y algo torcida.
function Half(props) {
  const ink = () => (props.copy ? DUEL.black : '#ffffffff')
  const poster = () => (props.w - PAD * 2) * 1.5
  return (
    <view x={props.x || 0} width={props.w} height={props.h} color={props.copy ? DUEL.yellow : '#242120ff'}>
      <DuelPoster x={PAD} y={PAD} w={props.w - PAD * 2} h={poster()} url={posterUrl(props.item)} turn={props.turn} />
      <text fontFamily={narrowFont(props.item.Name || '')} fontSize={25} x={PAD} y={PAD + poster() + 12} lineHeight={28} maxWidth={props.w - PAD * 2} maxLines={2} color={ink()}>
        {props.item.Name || ' '}
      </text>
      <text fontFamily={uiFont('medium')} fontSize={21} x={PAD} y={PAD + poster() + 72} lineHeight={28} color={ink()} alpha={0.85}>
        {yearOf(props.item) || ' '}
      </text>
    </view>
  )
}
const heightOf = (w) => PAD + (w - PAD * 2) * 1.5 + 112

const Frame = (props) => (
  <view x={props.x} width={props.w} height={props.h} pivot={0.5} scale={props.hot ? 1.025 : 1} transition={tx({ scale: { duration: 160 } })} {...props.pointer}>
    {props.children}
    <view x={-4} y={-4} width={props.w + 8} height={props.h + 8} color={CLEAR} borderRadius={8} border={{ width: 7, color: props.hot ? 0xffffffff : 0 }} />
  </view>
)

export default function FluxerUniverseDuels(props) {
  const [chosen, setChosen] = createSignal('')
  let view = null
  const groups = createMemo(() => duelGroups(props.data.universe, props.data.duels))
  const all = () => props.data.duels
  // Al volver de verla, la misma pareja con lo que haya visto.
  const duel = createMemo(() => all().find((d) => d.key === chosen()) || (groups()[0] ? groups()[0].duels[0] : all()[0]))
  const copyItems = () => [duel().original, duel().copy]
  const title = (text) => ({
    h: 96, count: 0, columns: 1,
    render: () => (
      <text fontFamily={DUEL_FONT} fontSize={42} x={SIDE} y={30} lineHeight={50} color="#ffffff">
        {text}
      </text>
    ),
  })
  const rows = createMemo(() => {
    const out = [
      {
        h: HERO_H, count: 2, columns: 2,
        press: (i) => go(playRoute(copyItems()[i])),
        item: (i) => copyItems()[i],
        render: (hot, pointer) => <Hero duel={duel} hot={hot} pointer={pointer} name={props.data.universe.name} brandW={props.data.universe.name.length * 52} />,
      },
      { h: 92, count: 0, columns: 1, render: () => <Bar watched={all().filter((d) => isWatched(d.copy)).length} total={all().length} /> },
    ]
    const half = PAIRS.w / 2
    groups().forEach((group) => {
      out.push(title(group.name || fs.universeLatest(group.year)))
      chunks(group.duels, PAIRS.columns).forEach((list) => out.push({
        h: heightOf(half) + GAP, count: list.length, columns: PAIRS.columns,
        press: (i) => {
          setChosen(list[i].key)
          view.goTo(0, 0)
        },
        render: (hot, pointer) => (
          <For each={list}>
            {(d, i) => (
              <Frame x={SIDE + i() * (PAIRS.w + GAP)} w={PAIRS.w} h={heightOf(half)} hot={hot(i())} pointer={pointer(i())}>
                <Half item={d.original} w={half} h={heightOf(half)} />
                <Half item={d.copy} x={half} w={half} h={heightOf(half)} copy turn={2.2} />
                <Show when={d.days !== null}>
                  <DuelDays x={half} y={PAD + (half - PAD * 2) * 0.85} size={92} days={d.days} />
                </Show>
              </Frame>
            )}
          </For>
        ),
      }))
    })
    const alone = aloneItems(props.data.universe, props.data.found)
    if (alone.length) out.push(title(fs.universeAlone))
    chunks(alone, ALONE.columns).forEach((list) => out.push({
      h: heightOf(ALONE.w) + GAP, count: list.length, columns: ALONE.columns,
      press: (i) => go(routeForItem(list[i])),
      item: (i) => list[i],
      render: (hot, pointer) => (
        <For each={list}>
          {(it, i) => (
            <Frame x={SIDE + i() * (ALONE.w + GAP)} w={ALONE.w} h={heightOf(ALONE.w)} hot={hot(i())} pointer={pointer(i())}>
              <Half item={it} w={ALONE.w} h={heightOf(ALONE.w)} copy />
            </Frame>
          )}
        </For>
      ),
    }))
    return out
  })
  return (
    <view width={1920} height={1080} forwardFocus={() => (view ? (view.setFocus(), true) : false)}>
      <view width={1920} height={1080} color={DUEL.black} />
      <FluxerRowsView
        height={1080}
        rows={rows()}
        view={(v) => {
          view = v
          props.view(v)
        }}
        onMenuClosed={props.reload}
      />
    </view>
  )
}
