// FluxerPlayer: la banda al pie de un cartel con el tipo y la calidad.
// Props: `item`, `w`, `h` (el cartel), `size` (el ancho que manda en el alto), `radius`, `inset`, `transition`.
import { Show, createEffect, createSignal, on, onCleanup } from 'solid-js'
import * as settings from '../state/settings.js'
import { textWidth } from '../ui/components/library/measure.js'
import { uiFont } from '../ui/text.js'
import { readPosterInfo } from './fluxerPosterInfo.js'
import { BAND_TYPES, bandHeight } from './fluxerPosterKind.js'
import FluxerCatalan, { catalanWidth } from './FluxerCatalan.jsx'
import { fs } from './fluxerStrings.js'

const COLORS = { '4K': ['#f5b800ff', '#000000ff'], HD: ['#1e6fd9ff', '#ffffffff'], SD: ['#5b6270ff', '#ffffffff'], '': ['#262b36ff', '#ffffffff'] }

export const bandOn = () => settings.get('fluxerPosterBand') !== false

/** Lo que dice la banda de `item()` ({kind, quality}), o null. */
export const usePosterBand = (item) => {
  const [info, setInfo] = createSignal(null)
  let stop = null
  const follow = (it) => {
    if (stop) stop()
    stop = null
    if (!it || !it.Id || it._seerr || !bandOn()) return setInfo(null)
    if (it._fluxerSaga) return setInfo({ kind: 'saga', quality: '' })
    if (!BAND_TYPES.includes(it.Type)) return setInfo(null)
    let known = false
    stop = readPosterInfo(it, (found) => {
      known = true
      setInfo(found)
    })
    if (!known) setInfo(null)
  }
  createEffect(on(item, follow))
  onCleanup(() => stop && stop())
  return info
}

export default function FluxerBand(props) {
  const info = () => props.info
  const h = () => bandHeight(props.size || props.w)
  const inset = () => props.inset || 0
  const r = () => Math.max(0, (props.radius || 0) - inset())
  const text = () => (info() ? fs.posterKinds[info().kind] : '')
  const size = () => Math.round(h() * 0.66)
  const kindW = () => textWidth(text(), size(), 'medium')
  const textW = () => kindW() + (info().quality ? 8 + textWidth(info().quality, size(), 'bold') : 0)
  const tagH = () => Math.round(h() * 0.7)
  // Con «CAT», al lado del texto.
  const total = () => textW() + (info().catalan ? 8 + catalanWidth(tagH()) : 0)
  return (
    <view>
      <Show when={info()}>
        <view
          x={inset()}
          y={props.h - h() - inset()}
          width={props.w - inset() * 2}
          height={h()}
          borderRadius={[0, 0, r(), r()]}
          color={COLORS[info().quality][0]}
          transition={props.transition}
        >
          <text x={(props.w - inset() * 2 - total()) / 2} y={(h() - size() * 1.2) / 2 + 2} fontFamily={uiFont('medium')} fontSize={size()} lineHeight={size() * 1.2} color={COLORS[info().quality][1]}>
            {text()}
          </text>
          <text x={(props.w - inset() * 2 - total()) / 2 + kindW() + 8} y={(h() - size() * 1.2) / 2 + 2} fontFamily={uiFont('bold')} fontSize={size()} lineHeight={size() * 1.2} color={COLORS[info().quality][1]}>
            {info().quality || ' '}
          </text>
          <view>
            <Show when={info().catalan}>
              <FluxerCatalan x={(props.w - inset() * 2 - total()) / 2 + textW() + 8} y={(h() - tagH()) / 2} h={tagH()} outlined={info().quality === '4K'} />
            </Show>
          </view>
        </view>
      </Show>
    </view>
  )
}
