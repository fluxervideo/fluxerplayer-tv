// FluxerPlayer: la barra de inicio «Cartelera»: el fondo a toda pantalla y, abajo, una franja con los
// datos del título elegido y los carteles. Props como las demás barras (ui/components/home/bars.js).
import { For, Show, createEffect, on } from 'solid-js'
import * as settings from '../state/settings.js'
import { homeNavOnLeft, theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { fontFor, uiFont } from '../ui/text.js'
import { textWidth } from '../ui/components/library/measure.js'
import { fluxerBar, posterOf, ratingOf, runtimeOf } from './fluxerBars.js'
import { fs } from './fluxerStrings.js'

const BAND_H = 354
const SLANT = 51
const POSTER_W = 195
const STEP = 222
const PANEL = '#12161cff'
const SOFT = '#d5d8ddff'
const TOP_COVER = { resizeMode: { type: 'cover', clipX: 0.5, clipY: 0 } }
const COVER = { resizeMode: { type: 'cover' } }
const SLIDE = { x: { duration: 280, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' } }
const FADE = { alpha: { duration: 400 } }

export default function FluxerBillboard(props) {
  const b = fluxerBar(props)
  const left = () => (homeNavOnLeft(settings.all()) ? 90 : 0)
  const panelW = () => left() + 810
  const height = () => 1080 - (props.rowPeek || 0)
  const bandY = () => height() - (props.rowPeek ? 24 : 72) - BAND_H
  // El sitio de cada cartel contando desde el elegido; dan la vuelta y, con bastantes, el anterior
  // asoma por detrás del panel.
  const place = (i, at) => {
    const n = b.items().length
    const k = (i - at + n) % n
    return n >= 4 && k === n - 1 ? -1 : k
  }
  const meta = () => [b.item().ProductionYear && String(b.item().ProductionYear), runtimeOf(b.item())].filter(Boolean).join('     ')
  const Poster = (p) => {
    const i = p.index
    const x = () => panelW() + 72 + place(i(), b.cur()) * STEP
    const on_ = () => i() === b.cur()
    let node
    // El que da la vuelta cambia de sitio sin cruzar la pantalla.
    createEffect(
      on([x, b.cur], ([to], had) => {
        const n = b.items().length
        const by = b.moved()
        const glides = had && place(i(), (b.cur() - by + n * 2) % n) - by === place(i(), b.cur())
        node.transition = glides ? SLIDE : undefined
        node.x = to
      }),
    )
    return (
      <view ref={node} x={x()} y={30} width={POSTER_W} height={292}>
        <view width={POSTER_W} height={292} borderRadius={10} color="#262b36ff" />
        <text x={12} y={146} mountY={0.5} fontFamily={fontFor(p.it.Name || '', 'bold')} fontSize={22} lineHeight={28} maxWidth={POSTER_W - 24} maxLines={4} contain="width" textAlign="center" color="#ffffffff" alpha={posterOf(p.it) ? 0 : 1}>
          {p.it.Name || ' '}
        </text>
        <view>
          <Show when={posterOf(p.it)}>
            <view width={POSTER_W} height={292} borderRadius={10} src={posterOf(p.it)} textureOptions={COVER} />
          </Show>
        </view>
        <view width={POSTER_W} height={292} borderRadius={10} color="#00000000" border={{ width: 5, color: on_() ? hex(theme().accentA(b.focused() ? 1 : 0.55)) : 0 }} />
      </view>
    )
  }
  return (
    <view
      ref={b.root}
      width={1920}
      height={height()}
      alpha={props.alpha === undefined ? 1 : props.alpha}
      onFocusChanged={b.onFocusChanged}
      onLeft={() => {
        b.toLeft()
        return true
      }}
      onRight={() => {
        b.move(1)
        return true
      }}
      onCaptureEnter={b.okDown}
      onCaptureEnterRelease={b.okUp(b.open)}
    >
      <view width={1920} height={height()} clipping>
        <view width={1920} height={1080} color={theme().surface} />
        <view width={1920} height={1080} src={b.backs().a} textureOptions={TOP_COVER} alpha={b.backs().front === 'a' && b.backs().a ? 1 : 0} transition={FADE} />
        <view width={1920} height={1080} src={b.backs().b} textureOptions={TOP_COVER} alpha={b.backs().front === 'b' && b.backs().b ? 1 : 0} transition={FADE} />
        <view width={1920} height={220} colorTop="#0000008c" colorBottom="#00000000" />
        <view y={bandY()} width={1920} height={BAND_H} color="#0e1116b8" clipping>
          <view width={1920} height={BAND_H}>
            <For each={b.items()}>{(it, i) => <Poster it={it} index={i} />}</For>
          </view>
          <view width={panelW() - SLANT} height={BAND_H} color={PANEL} />
          <view x={panelW() - SLANT} width={SLANT} height={BAND_H} src="icons/fluxer/slant.webp" color={PANEL} />
          <view x={left() + 60} y={27}>
            <text fontFamily={uiFont('bold')} fontSize={25} lineHeight={30} color={SOFT}>
              {fs.topicFeatured}
            </text>
            <text y={32} fontFamily={fontFor(b.item().Name || '', 'bold')} fontSize={48} lineHeight={60} maxWidth={645} maxLines={1} color={theme().accent}>
              {b.item().Name || ' '}
            </text>
            <text y={102} fontFamily={fontFor(b.item().Overview || '')} fontSize={25} lineHeight={34} maxWidth={645} maxLines={4} color={SOFT}>
              {b.item().Overview || ' '}
            </text>
            <view y={264}>
              <view width={30} height={30} src="icons/fluxer/star.webp" color={theme().accent} alpha={ratingOf(b.item()) ? 1 : 0} />
              <text x={38} fontFamily={uiFont('medium')} fontSize={24} lineHeight={30} color="#ffffffff">
                {ratingOf(b.item()) || ' '}
              </text>
              <text x={ratingOf(b.item()) ? 66 + textWidth(ratingOf(b.item()), 24, 'medium') : 0} fontFamily={uiFont('medium')} fontSize={24} lineHeight={30} color="#ffffffff">
                {meta() || ' '}
              </text>
            </view>
          </view>
        </view>
      </view>
    </view>
  )
}
