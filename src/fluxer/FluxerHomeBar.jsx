// FluxerPlayer: la barra del Inicio nuevo: en el centro, las pestañas y lo que hay para ver; a la derecha,
// buscar, favoritos, la rueda y el avatar. Props: `y`, `solid` (ya no está sobre los destacados), `glide`, `onUp`, `onDown`, `ref`.
import { For, Show, createMemo, createSignal } from 'solid-js'
import * as settings from '../state/settings.js'
import { getStore } from '../state/store.js'
import { homeNavOnLeft, theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { fontFor } from '../ui/text.js'
import { tx } from '../ui/fx.js'
import { focusNav } from '../app/focus.js'
import { textWidth } from '../ui/components/library/measure.js'
import { navUser } from '../ui/components/nav/navKit.js'
import { FluxerAvatarDecoration, FluxerMenuIcon } from './FluxerDecoration.jsx'
import { homeExtras, homeLinks, homeTab, openProfileMenu, pickTab } from './fluxerHome.js'
import { fs } from './fluxerStrings.js'

export const HOME_BAR_H = 92
const PILL_H = 66
const TAB_H = 56
const PAD = 26
const ICON = 64
const ICON_GAP = 14
const COVER = { resizeMode: { type: 'cover' } }

export default function FluxerHomeBar(props) {
  const [cur, setCur] = createSignal(0)
  const [focused, setFocused] = createSignal(false)
  const user = navUser(getStore())
  const left = () => (homeNavOnLeft(settings.all()) ? 110 : 60)
  const entries = createMemo(() => {
    getStore().settingsVersion
    const tab = (id, label) => ({ id, label, tab: id, open: () => pickTab(id) })
    const tabs = [tab('all', fs.homeForYou), tab('movies', fs.homeMovies), tab('series', fs.homeSeries)]
      .concat(['platforms', 'sagas', 'universes', 'libraries', 'genres'].map((id) => homeLinks[id]()).filter(Boolean))
    const icons = ['search', 'favorites', 'gear'].map((id) => homeLinks[id]()).filter(Boolean).concat([{ id: 'avatar', label: fs.homeProfile, avatar: true, open: openProfileMenu }])
    const iconsW = icons.length * (ICON + ICON_GAP) - ICON_GAP
    // Si no caben todas a su tamaño, algo más juntas.
    const room = 1860 - iconsW - 24 - left()
    const widths = tabs.map((t) => textWidth(t.label, 26, 'medium'))
    const pad = Math.max(12, Math.min(PAD, (room - 10 - widths.reduce((a, b) => a + b, 0)) / tabs.length / 2))
    let x = 5
    const placed = tabs.map((t, i) => {
      const w = Math.round(widths[i] + pad * 2)
      const at = { ...t, pill: true, x, w, pad }
      x += w
      return at
    })
    const pillW = x + 5
    const center = left() + (1860 - left()) / 2 - pillW / 2
    const pillX = Math.max(left(), Math.min(center, 1860 - iconsW - 24 - pillW))
    return {
      pillX, pillW,
      list: placed.concat(icons.map((t, i) => ({ ...t, x: 1860 - iconsW + i * (ICON + ICON_GAP), w: ICON }))),
    }
  })
  const list = () => entries().list
  const at = () => Math.min(cur(), list().length - 1)
  const chosen = () => list().find((e) => e.tab === homeTab()) || list()[0]
  const on = (i) => focused() && at() === i
  const ink = (e) => (e.tab === homeTab() ? theme().onButtonActive : theme().onBackground)
  const MOVE = tx({ x: { duration: 280, easing: 'ease-out' }, width: { duration: 280, easing: 'ease-out' } })
  return (
    <view
      ref={props.ref}
      y={props.y}
      width={1920}
      height={HOME_BAR_H}
      transition={props.glide}
      onFocusChanged={setFocused}
      onLeft={() => {
        if (at() > 0) setCur(at() - 1)
        else if (homeNavOnLeft(settings.all())) focusNav()
        return true
      }}
      onRight={() => {
        setCur(Math.min(list().length - 1, at() + 1))
        return true
      }}
      onEnter={() => {
        list()[at()].open()
        return true
      }}
      onUp={props.onUp}
      onDown={props.onDown}
    >
      <view width={1920} height={HOME_BAR_H} color={theme().page} alpha={props.solid ? 0.96 : 0} transition={tx({ alpha: { duration: 200 } })} />
      <view x={entries().pillX} y={(HOME_BAR_H - PILL_H) / 2} width={entries().pillW} height={PILL_H} borderRadius={PILL_H / 2} color={theme().page.slice(0, 7) + 'd9'} border={{ width: 2, color: hex(theme().os(0.2)) }}>
        <view x={chosen().x} y={(PILL_H - TAB_H) / 2} width={chosen().w} height={TAB_H} borderRadius={TAB_H / 2} color={theme().accent} transition={MOVE} />
      </view>
      <For each={list()}>
        {(e, i) =>
          e.pill ? (
            <view x={entries().pillX + e.x} y={(HOME_BAR_H - TAB_H) / 2} width={e.w} height={TAB_H} onPointerOver={() => setCur(i())} onPointerClick={() => (setCur(i()), e.open(), true)}>
              <view width={e.w} height={TAB_H} borderRadius={TAB_H / 2} color="#00000000" border={{ width: 3, color: on(i()) ? hex(theme().focus) : 0 }} />
              <text x={e.pad} y={(TAB_H - 32) / 2 + 1} fontFamily={fontFor(e.label, 'medium')} fontSize={26} lineHeight={32} color={ink(e)}>
                {e.label}
              </text>
            </view>
          ) : (
            <view x={e.x} y={(HOME_BAR_H - ICON) / 2} width={ICON} height={ICON} onPointerOver={() => setCur(i())} onPointerClick={() => (setCur(i()), e.open(), true)}>
              <view width={ICON} height={ICON} borderRadius={ICON / 2} color={e.avatar ? '#00000000' : theme().page.slice(0, 7) + '99'} border={{ width: 3, color: on(i()) ? hex(theme().focus) : 0 }} />
              <Show when={!e.avatar} fallback={
                <view x={8} y={8} width={48} height={48}>
                  <view width={48} height={48} borderRadius={24} color={theme().accent} alpha={user.avatar() ? 0 : 1} />
                  <text x={24} y={24} mountX={0.5} mountY={0.5} fontFamily={fontFor(user.initial(), 'bold')} fontSize={24} color={theme().onButtonActive} alpha={user.avatar() ? 0 : 1}>
                    {user.initial()}
                  </text>
                  <Show when={user.avatar()} keyed>
                    {(src) => <view width={48} height={48} borderRadius={24} src={src} textureOptions={COVER} />}
                  </Show>
                  <FluxerAvatarDecoration x={0} y={0} size={48} />
                  <Show when={homeExtras().worn && homeExtras().worn.badge}>
                    <view x={30} y={30} width={26} height={26} borderRadius={13} src={homeExtras().worn.badge} textureOptions={COVER} />
                  </Show>
                </view>
              }>
                <FluxerMenuIcon x={13} y={13} size={38} src={e.icon} color={theme().onBackground} />
              </Show>
            </view>
          )
        }
      </For>
    </view>
  )
}
