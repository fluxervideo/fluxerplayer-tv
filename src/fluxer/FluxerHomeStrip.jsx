// FluxerPlayer: una línea del Inicio nuevo: tarjetas apaisadas o botones (fluxerHomeShape.js). Props como las de MediaRow.
import { For, Show, createMemo, createSignal } from 'solid-js'
import * as settings from '../state/settings.js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { cssShift, fontFor, uiFont } from '../ui/text.js'
import { tx } from '../ui/fx.js'
import { textWidth } from '../ui/components/library/measure.js'
import { backdropOf, imageOf, logoOf } from '../ui/components/home/barKit.js'
import { menuHold } from '../ui/components/modals/menuHold.js'
import { getEpisodeLabels } from '../ui/components/home/modernCardLayout.js'
import { navUser } from '../ui/components/nav/navKit.js'
import { getStore } from '../state/store.js'
import { pointerFocus } from '../app/pointer.js'
import { usePosterBand } from './FluxerBand.jsx'
import FluxerCatalan from './FluxerCatalan.jsx'
import { FluxerAvatarDecoration } from './FluxerDecoration.jsx'
import { homeExtras, openGear } from './fluxerHome.js'
import { sagaHold } from './fluxerHold.js'
import { FluxerFocusPiece } from './FluxerDecoration.jsx'
import { ratingOf } from './fluxerBars.js'
import { fs } from './fluxerStrings.js'

const COVER = { resizeMode: { type: 'cover' } }
const TOP_COVER = { resizeMode: { type: 'cover', clipX: 0.5, clipY: 0.25 } }
const LOGO = { resizeMode: { type: 'contain', x: 0, y: 1 } }
const GOLD = '#e8b84aff'
const WHITE = '#ffffffff'
const QUALITY = { '4K': ['#f5b800ff', '#000000ff'], HD: ['#1e6fd9ff', WHITE], SD: ['#5b6270ff', WHITE] }
const MARGIN = 500
const GLIDE = tx({ x: { duration: 240, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' } })
const GROW = tx({ scale: { duration: 180, easing: 'ease-out' } })

const minutes = (ticks) => {
  const min = Math.max(1, Math.round(ticks / 600000000))
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`
}

function Wide(props) {
  const it = props.card.item
  const w = props.card.w
  const h = props.card.h
  const info = usePosterBand(() => it)
  const art = backdropOf(it, { maxWidth: 640, quality: 80 }) || imageOf(it, 'Thumb', { maxWidth: 640, quality: 80 }) || imageOf(it, 'Primary', { maxWidth: 640, quality: 80 })
  const logo = logoOf(it)
  const name = it.SeriesName || it.Name || ''
  const data = it.UserData || {}
  const part = () => (props.card.watching && settings.get('hideHomeWatchProgress') !== true ? Math.min(1, (data.PlayedPercentage || 0) / 100) : 0)
  const ep = getEpisodeLabels(it)
  const line = () => {
    if (!props.card.watching) return [it.Type === 'Movie' ? fs.homeMovie : it.Type === 'Series' ? fs.homeShow : '', it.ProductionYear].filter(Boolean).join(' · ')
    const left = part() > 0 && it.RunTimeTicks > (data.PlaybackPositionTicks || 0) ? it.RunTimeTicks - (data.PlaybackPositionTicks || 0) : 0
    return [ep ? ep.short : '', left ? fs.homeLeft(minutes(left)) : it.Type === 'Episode' ? it.Name : ''].filter(Boolean).join(' · ')
  }
  const rating = props.card.watching ? '' : ratingOf(it)
  const size = Math.round(h * 0.085 + 2)
  const qualityW = () => textWidth(info().quality, size, 'bold') + h * 0.1
  const bottom = () => h - h * 0.08 - (part() ? 16 : 0)
  return (
    <view>
      <view width={w} height={h} borderRadius={14} color={theme().surfaceOnPage} />
      <Show when={art}>
        <view width={w} height={h} borderRadius={14} src={art} textureOptions={TOP_COVER} />
      </Show>
      <view y={h * 0.25} width={w} height={h * 0.35} colorTop="#03081500" colorBottom="#03081599" />
      <view y={h * 0.6} width={w} height={h * 0.4} borderRadius={[0, 0, 14, 14]} colorTop="#03081599" colorBottom="#030815f0" />
      <Show when={info() && (info().quality || info().catalan)}>
        <view x={h * 0.075} y={h * 0.075}>
          <view width={info().quality ? qualityW() : 0} height={size * 1.4} borderRadius={6} color={(QUALITY[info().quality] || QUALITY.SD)[0]} alpha={info().quality ? 1 : 0}>
            <text x={h * 0.05} y={size * 0.1 + 1} fontFamily={uiFont('bold')} fontSize={size} lineHeight={size * 1.2} color={(QUALITY[info().quality] || QUALITY.SD)[1]}>
              {info().quality || ' '}
            </text>
          </view>
          <Show when={info().catalan}>
            <FluxerCatalan x={info().quality ? qualityW() + 8 : 0} y={0} h={size * 1.4} />
          </Show>
        </view>
      </Show>
      <Show when={logo} fallback={
        <text x={h * 0.1} y={bottom() - 34} mountY={1} fontFamily={fontFor(name, 'bold')} fontSize={Math.round(h * 0.125)} lineHeight={Math.round(h * 0.145)} maxWidth={w - h * 0.2} maxLines={2} color={WHITE}>
          {name || ' '}
        </text>
      }>
        <view x={h * 0.1} y={bottom() - 36 - h * 0.31} width={h * 0.95} height={h * 0.31} src={logo} textureOptions={LOGO} />
      </Show>
      <text x={h * 0.1} y={bottom() - 28} fontFamily={fontFor(line(), 'medium')} fontSize={20} lineHeight={26} maxWidth={w - h * 0.2 - (rating ? 70 : 0)} maxLines={1} color="#ffffffe6">
        {line() || ' '}
      </text>
      <Show when={rating}>
        <view x={h * 0.1 + textWidth(line(), 20, 'medium') + 12} y={bottom() - 27}>
          <view width={22} height={22} src="icons/fluxer/star.webp" color={GOLD} />
          <text x={26} y={-1} fontFamily={uiFont('medium')} fontSize={20} lineHeight={26} color={GOLD}>{fs.homeMovie === 'Película' ? rating.replace('.', ',') : rating}</text>
        </view>
      </Show>
      <Show when={part()}>
        <view x={h * 0.1} y={h - h * 0.08 - 7} width={w - h * 0.2} height={7} borderRadius={3.5} color="#ffffff4d" />
        <view x={h * 0.1} y={h - h * 0.08 - 7} width={Math.max(7, (w - h * 0.2) * part())} height={7} borderRadius={3.5} color={theme().accent} />
      </Show>
    </view>
  )
}

// El nombre, algo más pequeño si no cabe.
const fitSize = (text, size, weight, room) => Math.max(12, Math.min(size, Math.floor((size * room) / Math.max(1, textWidth(text, size, weight)))))

function Tile(props) {
  const c = props.card
  const t = c.tile
  const { w, h } = c
  const r = Math.max(10, Math.min(20, h * 0.13))
  const icon = (x, y, size) => <view x={x} y={y} width={size} height={size} src={t.icon} color={t.ink} />
  if (c.kind === 'me') {
    const user = navUser(getStore())
    const size = h * 0.62
    const x = h * 0.16 + size + h * 0.16
    const worn = () => homeExtras().worn || {}
    const lines = () => [worn().title, homeExtras().group].filter(Boolean)
    const top = () => h / 2 - (h * 0.24 + lines().length * 30) / 2
    return (
      <view>
        <view width={w} height={h} borderRadius={r} color={t.color} />
        <view x={h * 0.16} y={(h - size) / 2}>
          <view width={size} height={size} borderRadius={size / 2} color={theme().accent} />
          <text x={size / 2} y={size / 2} mountX={0.5} mountY={0.5} fontFamily={fontFor(user.initial(), 'bold')} fontSize={50} color={theme().onButtonActive}>
            {user.initial()}
          </text>
          <Show when={user.avatar()} keyed>
            {(src) => <view width={size} height={size} borderRadius={size / 2} src={src} textureOptions={COVER} />}
          </Show>
          <FluxerAvatarDecoration x={0} y={0} size={size} />
          <Show when={worn().badge}>
            <view x={size - h * 0.24} y={size - h * 0.24} width={h * 0.3} height={h * 0.3}>
              <view x={h * 0.03} y={h * 0.03} width={h * 0.24} height={h * 0.24} borderRadius={h * 0.12} src={worn().badge} textureOptions={COVER} />
              <Show when={worn().frame}>
                <view width={h * 0.3} height={h * 0.3} src={worn().frame} />
              </Show>
            </view>
          </Show>
        </view>
        <text x={x} y={top()} fontFamily={fontFor(t.label, 'bold')} fontSize={36} lineHeight={h * 0.24} maxWidth={w - x - 20} maxLines={1} color={WHITE}>
          {t.label || ' '}
        </text>
        <For each={lines()}>
          {(line, i) => (
            <text x={x} y={top() + h * 0.24 + i() * 30} fontFamily={fontFor(line, 'medium')} fontSize={23} lineHeight={29} maxWidth={w - x - 20} maxLines={1} color={i() === 0 && worn().title ? GOLD : '#ffffffcc'}>
              {line}
            </text>
          )}
        </For>
      </view>
    )
  }
  if (c.kind === 'topic') {
    return (
      <view>
        <view width={w} height={h} borderRadius={18} color={t.color} />
        <Show when={t.image} fallback={icon((w - h * 0.34) / 2, h * 0.2, h * 0.34)}>
          <view width={w} height={h} borderRadius={18} src={t.image} textureOptions={COVER} />
        </Show>
        <view y={h * 0.45} width={w} height={h * 0.55} borderRadius={[0, 0, 18, 18]} colorTop="#00000000" colorBottom="#000000d9" />
        <text x={h * 0.1} y={h * 0.92 - (t.subtitle ? 30 : 0)} mountY={1} fontFamily={fontFor(t.label, 'bold')} fontSize={34} lineHeight={40} maxWidth={w - h * 0.2} maxLines={1} color={WHITE}>{t.label || ' '}</text>
        <text x={h * 0.1} y={h * 0.92} mountY={1} fontFamily={fontFor(t.subtitle || '', 'medium')} fontSize={21} lineHeight={26} maxWidth={w - h * 0.2} maxLines={1} color={WHITE}>{t.subtitle || ' '}</text>
      </view>
    )
  }
  if (c.kind === 'button') {
    const size = fitSize(t.label, 20, 'bold', w - 16)
    return (
      <view>
        <view width={w} height={h} borderRadius={r} color={t.color} />
        {icon((w - 42) / 2, 20, 42)}
        <text x={0} y={74} contain="width" width={w} maxWidth={w} textAlign="center" fontFamily={fontFor(t.label, 'bold')} fontSize={size} lineHeight={26} color={t.ink}>
          {t.label}
        </text>
      </view>
    )
  }
  const genre = c.kind === 'genre'
  const side = genre ? 46 : h * 0.44
  const x = h * 0.2 + side + h * 0.16
  const room = w - x - h * 0.12
  const size = fitSize(t.label, genre ? 26 : 35, 'bold', room)
  const known = t.part !== null && t.part !== undefined
  const top = genre || !t.subtitle ? h / 2 : h / 2 - 20 - (known ? 10 : 0)
  return (
    <view>
      <view width={w} height={h} borderRadius={r} color={t.color} />
      {icon(h * 0.2, (h - side) / 2, side)}
      <text x={x} y={top + 2} mountY={0.5} fontFamily={fontFor(t.label, 'bold')} fontSize={size} lineHeight={size * 1.2} maxWidth={room} maxLines={1} color={t.ink}>
        {t.label}
      </text>
      <Show when={t.subtitle}>
        <text x={x} y={top + 24} fontFamily={fontFor(t.subtitle, 'medium')} fontSize={22} lineHeight={27} maxWidth={room} maxLines={known ? 1 : 2} color={t.ink}>
          {t.subtitle}
        </text>
      </Show>
      <Show when={known}>
        <view x={x} y={top + 62} width={room} height={10} borderRadius={5} color={t.ink.slice(0, 7) + '33'} />
        <view x={x} y={top + 62} width={Math.max(10, room * t.part)} height={10} borderRadius={5} color={t.ink} />
      </Show>
    </view>
  )
}

export default function FluxerHomeStrip(props) {
  const [cur, setCur] = createSignal(Math.max(0, props.startIndex || 0))
  const [focused, setFocused] = createSignal(false)
  let self
  const L = () => props.look
  const cards = () => props.row.cards || []
  const at = () => Math.min(cur(), cards().length - 1)
  const card = () => cards()[at()]
  const wide = () => props.row.fluxerStrip === 'wide'
  const laneW = () => {
    const last = cards()[cards().length - 1]
    return last ? last.x + last.w : 0
  }
  const room = () => L().viewW - L().pad * 2
  const scroll = createMemo(() => (card() ? Math.min(card().x, Math.max(0, laneW() - room())) : 0))
  const near = createMemo(() => cards().filter((c) => c.x + c.w > scroll() - MARGIN && c.x < scroll() + L().viewW + MARGIN), undefined, {
    equals: (a, b) => a.length === b.length && a.every((c, i) => c === b[i]),
  })
  const notify = () => card() && props.onRowFocus && props.onRowFocus({ raw: card().raw || {} }, props.row.key, at())
  const press = () => {
    const c = card()
    if (!c) return
    if (c.tile) c.tile.open()
    else if (props.onRowSelect) props.onRowSelect({ raw: c.raw }, c.rowKey, at())
  }
  const title = menuHold(() => (card() && card().raw) || null, press, () => card() && card().rowKey)
  const tile = sagaHold({ at: () => (card() && card().tile) || null, press, menu: (_, held) => (openGear(false, false, held), true) })
  const hold = () => (wide() ? title : tile)
  const move = (to) => {
    if (to < 0 || to >= cards().length || to === at()) return
    setCur(to)
    if (props.onRowCur) props.onRowCur(props.row.key, to)
    notify()
  }
  const pick = (i) => () => {
    pointerFocus(self)
    if (props.onPointerRow) props.onPointerRow()
    move(i)
    press()
    return true
  }
  // El título se queda a la vista mientras pasan las suyas, hasta que lo empuja el siguiente.
  const headX = (head, next) => Math.max(head.x, Math.min(scroll(), next ? next.x - textWidth(head.title || '', 28, 'bold') - 24 : Infinity))
  return (
    <view
      ref={(n) => {
        self = n
        n.focusIndex = move
        n.cur = at
        if (props.ref) props.ref(n)
      }}
      y={props.y || 0}
      width={1920}
      height={props.box.h}
      onFocusChanged={(has) => {
        setFocused(has)
        if (has) notify()
      }}
      onLeft={() => {
        if (at() > 0) move(at() - 1)
        else if (props.leftNav) return false
        return true
      }}
      onRight={() => {
        move(at() + 1)
        return true
      }}
      onCaptureEnter={() => hold().down()}
      onCaptureEnterRelease={() => hold().up()}
      onMenu={() => hold().menu()}
      onPlay={() => wide() && title.play()}
      onPlayPause={() => wide() && title.play()}
    >
      <view x={L().inset - L().lead} y={0} width={1920 - L().inset + L().lead} height={props.box.h} clipping>
        <view x={L().lead - scroll()} width={laneW() + 1920} height={props.box.h} transition={GLIDE}>
          <For each={props.row.heads}>
            {(head, i) => (
              <text x={headX(head, props.row.heads[i() + 1])} transition={GLIDE} y={4 + cssShift(28)} fontFamily={fontFor(head.title || '', 'bold')} fontSize={28} lineHeight={33} color={L().title}>
                {head.title || ' '}
              </text>
            )}
          </For>
          <For each={near()}>
            {(c) => {
              const on = () => (focused() || props.lit) && card() === c
              return (
                <view x={c.x} y={props.box.cardsY} width={c.w} height={c.h} pivot={0.5} scale={on() ? 1 + Math.min(c.tile ? 0.03 : 0.05, 18 / c.w) : 1} zIndex={on() ? 2 : 1} transition={GROW} pointerRing={14} onPointerClick={pick(cards().indexOf(c))}>
                  {c.tile ? <Tile card={c} /> : <Wide card={c} />}
                  <FluxerFocusPiece w={c.w} focused={on() && !c.tile} />
                  <view x={-4} y={-4} width={c.w + 8} height={c.h + 8} borderRadius={c.tile ? Math.max(10, Math.min(20, c.h * 0.13)) + 4 : 18} color="#00000000" border={{ width: 4, color: on() ? hex(L().focus) : 0 }} />
                </view>
              )
            }}
          </For>
        </view>
      </view>
    </view>
  )
}
