// FluxerPlayer: los adornos de un tema Fluxer. Arriba del inicio, dos esquinas
// y una tira que se repite a lo ancho (las luces); encima del avatar, un adorno
// (un gorro…) y un aro. Nunca reciben el foco.
//
// Los pone el tema (fluxerThemePacks.js, ajuste fluxerDecoration) y el usuario
// los puede apagar en Ajustes › Tema (fluxerDecorations).

import { Show } from 'solid-js'
import * as settings from '../state/settings.js'

const CONTAIN = { resizeMode: { type: 'contain' } }

/** La del tema puesto, si el usuario no la ha quitado. */
export const activeDecoration = () => (settings.get('fluxerDecorations') === false ? null : settings.get('fluxerDecoration') || null)

/** Arriba del inicio; [show] dice si se está arriba del todo. [left]: con el menú a la izquierda, esa esquina es suya. */
export function FluxerHomeDecoration(props) {
  const d = () => {
    const deco = activeDecoration()
    return deco && deco.home !== false ? deco : null
  }
  const corner = () => Math.round(250 * ((d() && d().scale) || 1))
  const strip = () => Math.min(Math.round(corner() * 0.34), 52)
  return (
    <view width={1920} height={corner()} alpha={d() && props.show ? (d().opacity || 1) : 0} y={props.show ? 0 : -30} transition={{ alpha: { duration: 250 }, y: { duration: 250, easing: 'ease-out' } }}>
      <Show when={d()} keyed>
        {(deco) => (
          <view>
            <Show when={deco.left && !props.left}>
              <view width={corner()} height={corner()} src={deco.left} textureOptions={CONTAIN} />
            </Show>
            <Show when={deco.right}>
              <view x={1920 - corner()} width={corner()} height={corner()} src={deco.right} textureOptions={CONTAIN} />
            </Show>
            <Show when={deco.top}>
              <view width={1920} height={strip()} src={deco.top} textureOptions={{ resizeMode: { type: 'cover', clipY: 0 } }} />
            </Show>
          </view>
        )}
      </Show>
    </view>
  )
}

/** Encima de un avatar redondo de [size] en (x, y): el aro (1,3 veces) y el adorno (vez y media, asomando por arriba). */
export function FluxerAvatarDecoration(props) {
  const d = () => {
    const deco = activeDecoration()
    return deco && (deco.avatar || deco.avatarFrame) ? deco : null
  }
  return (
    <view>
      <Show when={d()} keyed>
        {(deco) => {
          const s = props.size
          const ring = s * 1.3
          return (
            <view alpha={deco.opacity || 1}>
              <Show when={deco.avatarFrame}>
                <view x={props.x + (s - ring) / 2} y={props.y + (s - ring) / 2} width={ring} height={ring} src={deco.avatarFrame} textureOptions={CONTAIN} />
              </Show>
              <Show when={deco.avatar}>
                <view x={props.x - s * 0.25} y={props.y - s * 0.5} width={s * 1.5} height={s * 1.5} src={deco.avatar} textureOptions={CONTAIN} />
              </Show>
            </view>
          )
        }}
      </Show>
    </view>
  )
}
