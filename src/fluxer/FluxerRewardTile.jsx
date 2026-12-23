// FluxerPlayer: un logro, un avatar o una recompensa en la rejilla. La imagen
// va en círculo (`shape` 'circle'; la de un logro, más pequeña, para dejar sitio
// al aro de su rareza, `frame`) o entera ('wide', un salvapantallas). Lo que aún
// no se tiene sale apagado (`dim`). Grid le pasa `card`, `focused` y `opts`.
import { Show } from 'solid-js'
import { hex } from '../ui/color.js'
import { theme } from '../ui/theme.js'
import { tx } from '../ui/fx.js'
import * as settings from '../state/settings.js'

const CLEAR = '#00000000'
const COVER = { resizeMode: { type: 'cover' } }
const CONTAIN = { resizeMode: { type: 'contain' } }

export default function FluxerRewardTile(props) {
  const o = () => props.opts || {}
  const c = () => props.card || {}
  const ring = () => !!props.focused
  const ease = () => ({ duration: o().ms || 0, easing: 'ease' })
  const grow = () => (settings.get('cardFocusZoom') !== false ? theme().cardFocusScale || 1.05 : 1)
  const w = () => o().cardW
  const h = () => o().posterH
  const wide = () => c().shape === 'wide'
  // El círculo de la imagen: un logro deja el 18 % para el aro (como en el Hub).
  const inner = () => Math.round(Math.min(w(), h()) * (c().frame !== undefined ? 0.82 : 0.92))
  return (
    <view width={o().cellW} height={o().cellH}>
      <view x={o().padX} y={o().padY} width={w()} height={o().cardH} pivot={0.5} scale={ring() ? grow() : 1} transition={tx({ scale: ease() })} onPointerClick={props.onPointerClick}>
        <view width={w()} height={h()} borderRadius={12} color={ring() ? theme().os(0.14) : theme().os(0.05)} />
        <view alpha={c().dim ? 0.35 : 1}>
          <Show when={c().image && wide()}>
            <view x={4} y={4} width={w() - 8} height={h() - 8} borderRadius={9} src={c().image} textureOptions={COVER} />
          </Show>
          <Show when={c().image && !wide()}>
            <view x={(w() - inner()) / 2} y={(h() - inner()) / 2} width={inner()} height={inner()} borderRadius={inner() / 2} src={c().image} textureOptions={COVER} />
          </Show>
          <Show when={!c().image}>
            <view x={(w() - 72) / 2} y={(h() - 72) / 2} width={72} height={72} src={`icons/ach/${c().icon || 'emoji_events'}.webp`} color={theme().os(0.4)} />
          </Show>
          <Show when={c().frame}>
            <view width={w()} height={h()} src={c().frame} textureOptions={CONTAIN} />
          </Show>
        </view>
        <view width={w()} height={h()} borderRadius={12} color={CLEAR} border={{ width: 3, color: hex(theme().focus) }} alpha={ring() ? 1 : 0} transition={tx({ alpha: ease() })} />
        <Show when={c().badge}>
          <view x={w() - 12} y={10} mountX={1} height={30} width={c().badgeW || 90} borderRadius={15} color={theme().focus}>
            <text fontFamily={o().boldFont} fontSize={17} x={(c().badgeW || 90) / 2} y={15} mountX={0.5} mountY={0.5} color={theme().onFocus}>
              {c().badge}
            </text>
          </view>
        </Show>
        <text fontFamily={c().titleFont} fontSize={o().tSize || 20} y={h() + (o().tY || 10)} lineHeight={o().tLh || 33} maxWidth={w() + 6} maxLines={1} color={o().titleColor || '#ffffff'}>
          {c().title || ''}
        </text>
        <Show when={c().subtitle}>
          <text fontFamily={c().subtitleFont} fontSize={o().sSize || 17} y={h() + (o().sY || 40)} lineHeight={o().sLh || 33} maxWidth={w() + 6} maxLines={1} color={o().subColor || '#ffffff99'}>
            {c().subtitle}
          </text>
        </Show>
      </view>
    </view>
  )
}
