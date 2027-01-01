// FluxerPlayer: la barra de inicio «Kayrousel»: la imagen con botones y los destacados debajo, sin
// llenar la pantalla. Props como las demás barras (ui/components/home/bars.js).
import { For, Index, Show, createMemo, createSignal } from 'solid-js'
import * as settings from '../state/settings.js'
import { homeNavOnLeft, theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { fontFor, uiFont } from '../ui/text.js'
import { tx } from '../ui/fx.js'
import { textWidth } from '../ui/components/library/measure.js'
import { logoOf } from '../ui/components/home/barKit.js'
import FluxerBand, { usePosterBand } from './FluxerBand.jsx'
import { fluxerBar, posterOf, ratingOf, runtimeOf } from './fluxerBars.js'
import { fs } from './fluxerStrings.js'

const POSTER_W = 164
const POSTER_H = 246
const GAP = 18
const IMAGE_X = 500
const TOP_COVER = { resizeMode: { type: 'cover', clipX: 0.5, clipY: 0 } }
const COVER = { resizeMode: { type: 'cover' } }
const FADE = { alpha: { duration: 400 } }
const BTN_H = 62

export default function FluxerKayrousel(props) {
  // 'posters', 'play' o 'info'.
  const [spot, setSpot] = createSignal('posters')
  const [noLogo, setNoLogo] = createSignal('')
  // En los botones no cambia sola: se abriría otra.
  const b = fluxerBar(props, { still: () => spot() !== 'posters' })
  const go = (to) => {
    setSpot(to)
    b.restart()
  }
  const side = () => (homeNavOnLeft(settings.all()) ? 110 : 60)
  const height = () => 1080 - (props.rowPeek || 0)
  const stripY = () => height() - POSTER_H - GAP
  const rowY = () => stripY() - 50
  const bg = (a) => theme().background.slice(0, 7) + a
  const external = () => !!b.item()._external
  const imageH = () => stripY() + 85
  const scroll = () => {
    const total = b.items().length * (POSTER_W + GAP)
    return Math.max(0, Math.min((b.cur() - 1) * (POSTER_W + GAP), total - (1920 - side() - 60)))
  }
  const logo = createMemo(() => {
    const url = logoOf(b.item())
    return url && noLogo() !== url ? url : ''
  })
  const details = () =>
    [b.item().ProductionYear && String(b.item().ProductionYear), runtimeOf(b.item()), b.item().OfficialRating, ...(b.item().Genres || []).slice(0, 2)].filter(Boolean).join('  ·  ')
  const buttons = createMemo(() => {
    const list = external() ? [] : [{ id: 'play', icon: 'icons/core_play_arrow.webp', label: fs.watchNow }]
    list.push({ id: 'info', icon: 'icons/core_info_outline.webp', label: fs.moreInfo })
    let x = 0
    return list.map((btn) => {
      const w = Math.ceil(textWidth(btn.label, 24, 'bold')) + 92
      const out = { ...btn, x, w }
      x += w + 18
      return out
    })
  })
  // Siete puntos como mucho, alrededor del elegido.
  const dots = createMemo(() => {
    const n = b.items().length
    const shown = Math.min(n, 7)
    const first = Math.max(0, Math.min(b.cur() - 3, n - shown))
    let x = 0
    const out = []
    for (let i = first; i < first + shown; i++) {
      const on = i === b.cur()
      out.push({ x, w: on ? 30 : 13, on })
      x += (on ? 30 : 13) + 10
    }
    return { list: out, w: x - 10 }
  })
  const textY = () => rowY() - 20 - BTN_H
  const Poster = (p) => {
    const on = () => p.index() === b.cur()
    const hot = () => on() && b.focused() && spot() === 'posters'
    const band = usePosterBand(() => p.it)
    return (
      <view x={p.index() * (POSTER_W + GAP)} width={POSTER_W} height={POSTER_H} pivot={0.5} scale={hot() ? 1.05 : 1} transition={tx({ scale: { duration: 150 } })}>
        <view width={POSTER_W} height={POSTER_H} borderRadius={10} color={theme().surface} />
        <text x={10} y={POSTER_H / 2} mountY={0.5} fontFamily={fontFor(p.it.Name || '', 'bold')} fontSize={20} lineHeight={26} maxWidth={POSTER_W - 20} maxLines={4} contain="width" textAlign="center" color={theme().onSurface} alpha={posterOf(p.it) ? 0 : 1}>
          {p.it.Name || ' '}
        </text>
        <view>
          <Show when={posterOf(p.it)}>
            <view width={POSTER_W} height={POSTER_H} borderRadius={10} src={posterOf(p.it)} textureOptions={COVER} />
          </Show>
        </view>
        <FluxerBand info={band()} w={POSTER_W} h={POSTER_H} radius={10} />
        <view width={POSTER_W} height={POSTER_H} borderRadius={10} color="#00000000" border={{ width: 4, color: on() ? hex(theme().accentA(b.focused() ? 1 : 0.6)) : 0 }} />
      </view>
    )
  }
  return (
    <view
      ref={b.root}
      width={1920}
      height={height()}
      alpha={props.alpha === undefined ? 1 : props.alpha}
      onFocusChanged={(has) => {
        if (!has) setSpot('posters')
        b.onFocusChanged(has)
      }}
      onLeft={() => {
        if (spot() === 'posters') b.toLeft()
        else if (spot() === 'info' && !external()) go('play')
        return true
      }}
      onRight={() => {
        if (spot() === 'posters') b.move(1)
        else go('info')
        return true
      }}
      onUp={() => {
        if (spot() !== 'posters') return false
        go(external() ? 'info' : 'play')
        return true
      }}
      onDown={() => {
        if (spot() === 'posters') return false
        go('posters')
        return true
      }}
      onCaptureEnter={b.okDown}
      onCaptureEnterRelease={b.okUp((held) => b.open(spot() === 'play' || (held && spot() !== 'info')))}
    >
      <view width={1920} height={height() + 90} color={theme().background} />
      <view x={IMAGE_X} width={1920 - IMAGE_X} height={imageH()} clipping>
        <view width={1420} height={imageH()} src={b.backs().a} textureOptions={TOP_COVER} alpha={b.backs().front === 'a' && b.backs().a ? 1 : 0} transition={FADE} />
        <view width={1420} height={imageH()} src={b.backs().b} textureOptions={TOP_COVER} alpha={b.backs().front === 'b' && b.backs().b ? 1 : 0} transition={FADE} />
      </view>
      <view x={IMAGE_X - 1} width={1421} height={160} colorTop={bg('8c')} colorBottom={bg('00')} />
      <view x={IMAGE_X - 1} y={imageH() - 260} width={1421} height={262} colorTop={bg('00')} colorBottom={bg('ff')} />
      <view x={IMAGE_X - 1} width={720} height={imageH() + 1} colorLeft={bg('ff')} colorRight={bg('00')} />
      <view x={side()} y={textY() - 130 - 148}>
        <view>
          <Show
            when={logo()}
            keyed
            fallback={
              <text y={130} mountY={1} fontFamily={fontFor(b.item().Name || '', 'bold')} fontSize={50} lineHeight={56} maxWidth={800} maxLines={2} color={theme().onSurface}>
                {b.item().Name || ' '}
              </text>
            }
          >
            {(url) => {
              const [dims, setDims] = createSignal(null)
              const k = () => (dims() ? Math.min(500 / dims().w, 130 / dims().h) : 0)
              return (
                <view
                  y={dims() ? 130 - dims().h * k() : 129}
                  width={dims() ? dims().w * k() : 1}
                  height={dims() ? dims().h * k() : 1}
                  src={url}
                  onEvent={{ loaded: (_, e) => e && e.dimensions && e.dimensions.w && setDims(e.dimensions), failed: () => setNoLogo(url) }}
                />
              )
            }}
          </Show>
        </view>
      </view>
      <view x={side()} y={textY() - 134}>
        <view width={28} height={28} src="icons/fluxer/star.webp" color={theme().accent} alpha={ratingOf(b.item()) ? 1 : 0} />
        <text x={34} fontFamily={uiFont('medium')} fontSize={22} lineHeight={28} color={theme().os(0.8)}>
          {ratingOf(b.item()) || ' '}
        </text>
        <text x={ratingOf(b.item()) ? 54 + textWidth(ratingOf(b.item()), 22, 'medium') : 0} fontFamily={fontFor(details(), 'medium')} fontSize={22} lineHeight={28} maxWidth={720} maxLines={1} color={theme().os(0.8)}>
          {details() || ' '}
        </text>
        <text y={42} fontFamily={fontFor(b.item().Overview || '')} fontSize={23} lineHeight={31} maxWidth={800} maxLines={2} color={theme().os(0.8)}>
          {b.item().Overview || ' '}
        </text>
      </view>
      <view x={side()} y={textY()}>
        <Index each={buttons()}>
          {(btn) => {
            const on = () => b.focused() && spot() === btn().id
            const ink = () => (btn().id === 'play' ? theme().onAccent : theme().onButtonNormal)
            return (
              <view
                x={btn().x}
                width={btn().w}
                height={BTN_H}
                borderRadius={12}
                pivot={0.5}
                scale={on() ? 1.06 : 1}
                color={btn().id === 'play' ? theme().accent : theme().buttonNormal}
                border={{ width: on() ? 4 : 1, color: hex(on() ? theme().onSurface : theme().os(0.25)) }}
              >
                <view x={20} y={15} width={32} height={32} src={btn().icon} color={ink()} />
                <text x={62} y={17} fontFamily={uiFont('bold')} fontSize={24} lineHeight={28} color={ink()}>
                  {btn().label}
                </text>
              </view>
            )
          }}
        </Index>
      </view>
      <view x={1860 - dots().w} y={rowY() - 26}>
        <Index each={dots().list}>{(d) => <view x={d().x} width={d().w} height={13} borderRadius={6.5} color={d().on ? theme().accent : theme().os(0.4)} />}</Index>
      </view>
      <text x={side()} y={rowY()} fontFamily={uiFont('bold')} fontSize={28} lineHeight={34} color={theme().onSurface}>
        {fs.topicFeatured}
      </text>
      <view x={side() - scroll()} y={stripY()} width={10000} height={POSTER_H} transition={tx({ x: { duration: 280, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' } })}>
        <For each={b.items()}>{(it, i) => <Poster it={it} index={i} />}</For>
      </view>
    </view>
  )
}
