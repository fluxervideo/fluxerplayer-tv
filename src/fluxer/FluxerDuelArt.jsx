// FluxerPlayer: piezas de los universos que enseñan cada película al lado de la que copia: sus colores, el póster
// y la etiqueta de los días.
import { Show } from 'solid-js'
import { sdfSafe, uiFont } from '../ui/text.js'
import { itemImage } from './fluxerTiles.js'
import { fs } from './fluxerStrings.js'

/** Los suyos, en cualquier tema. */
export const DUEL = { yellow: '#ffd21aff', black: '#0d0c0bff', red: '#e4261cff', empty: '#35302cff' }
export const DUEL_FONT = 'bowlby-web'
export const narrowFont = (text) => (sdfSafe(text) ? 'archivo-narrow-bold' : 'archivo-narrow-bold-web')

const COVER = { resizeMode: { type: 'cover' } }

export const posterUrl = (item, maxHeight = 420) => {
  const tag = item && item.ImageTags && item.ImageTags.Primary
  return tag ? itemImage(item, 'Primary', tag, { maxHeight, quality: 85 }) : ''
}

export function DuelPoster(props) {
  return (
    <view x={props.x || 0} y={props.y || 0} width={props.w} height={props.h} pivot={0.5} rotation={((props.turn || 0) * Math.PI) / 180} borderRadius={6} color={DUEL.empty}>
      <Show when={props.url} keyed>
        {(url) => <view width={props.w} height={props.h} borderRadius={6} src={url} textureOptions={COVER} />}
      </Show>
    </view>
  )
}

/** «44 días después», en rojo y torcida. `x` e `y`, su centro. */
export function DuelDays(props) {
  const s = () => props.size
  const words = () => fs.universeDays(props.days).split('\n')
  const top = () => (props.days ? s() * 0.5 : s() * 0.34)
  return (
    <view x={props.x - s() / 2} y={props.y - s() / 2} width={s()} height={s()} pivot={0.5} rotation={(-9 * Math.PI) / 180} borderRadius={s() / 2} color={DUEL.red}>
      <text fontFamily={DUEL_FONT} fontSize={Math.round(s() * 0.3)} x={s() / 2} y={s() * 0.14} mountX={0.5} lineHeight={Math.round(s() * 0.36)} color="#ffffff" alpha={props.days ? 1 : 0}>
        {String(Math.abs(props.days))}
      </text>
      <text fontFamily={uiFont('bold')} fontSize={Math.round(s() * 0.145)} x={s() / 2} y={top()} mountX={0.5} lineHeight={Math.round(s() * 0.17)} color="#ffffff">
        {words()[0]}
      </text>
      <text fontFamily={uiFont('bold')} fontSize={Math.round(s() * 0.145)} x={s() / 2} y={top() + s() * 0.17} mountX={0.5} lineHeight={Math.round(s() * 0.17)} color="#ffffff">
        {words()[1]}
      </text>
    </view>
  )
}
