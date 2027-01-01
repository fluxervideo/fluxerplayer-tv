// FluxerPlayer: fuera de Inicio no hay menú, sino arriba a la izquierda la casita (en la primera pantalla) o la flecha
// y la casita (más adentro). Se llega con Arriba y, con música, debajo queda el reproductor pequeño.
import { FluxerMenuIcon } from './FluxerDecoration.jsx'
import { For, createMemo, createSignal } from 'solid-js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { tx } from '../ui/fx.js'
import { current, router } from '../app/router.js'
import { focusActivePage } from '../state/pages.js'
import { goHome } from '../ui/components/library/goHome.js'
import MiniPlayer from '../ui/components/music/MiniPlayer.jsx'

const SIZE = 60
const FADE = tx({ alpha: { duration: 200 } })

export default function FluxerCorner(props) {
  const [cur, setCur] = createSignal(0)
  const [on, setOn] = createSignal(false)
  let mini
  const home = { id: 'home', icon: 'icons/nav_home.webp', run: () => goHome() }
  const back = { id: 'back', icon: 'icons/arrow_back.webp', run: () => router.back() }
  const list = createMemo(() => (current(), router.history.length > 1 ? [back, home] : [home]))
  const at = () => Math.min(cur(), list().length - 1)
  return (
    <view
      ref={props.ref}
      width={1920}
      height={1080}
      alpha={props.hidden ? 0 : 1}
      transition={FADE}
      onFocusChanged={(has) => {
        if (has && !on()) setCur(0)
        setOn(has)
      }}
      onLeft={() => {
        setCur(Math.max(0, at() - 1))
        return true
      }}
      onRight={() => {
        setCur(Math.min(list().length - 1, at() + 1))
        return true
      }}
      onUp={() => true}
      onDown={() => {
        if (mini) mini.focusPill()
        else focusActivePage()
        return true
      }}
      onEnter={() => {
        list()[at()].run()
        return true
      }}
    >
      <For each={list()}>
        {(b, i) => (
          <view
            x={40 + i() * (SIZE + 14)}
            y={32}
            width={SIZE}
            height={SIZE}
            borderRadius={SIZE / 2}
            color={on() && at() === i() ? theme().accent : theme().background.slice(0, 7) + 'a6'}
            border={{ width: 3, color: hex(on() && at() === i() ? theme().focus : theme().os(0.22)) }}
            onPointerClick={() => (b.run(), true)}
          >
            <FluxerMenuIcon x={14} y={14} size={32} src={b.icon} color={on() && at() === i() ? theme().onButtonActive : theme().onBackground} />
          </view>
        )}
      </For>
      <view>
        <MiniPlayer corner ref={(n) => (mini = n)} barBottom={92} />
      </view>
    </view>
  )
}
