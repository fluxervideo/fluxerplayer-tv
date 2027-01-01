// FluxerPlayer: los destacados del Inicio nuevo («Escaparate»): el fondo, que se acerca muy despacio; a la
// izquierda, los datos del título elegido y, a la derecha, las carátulas. Props como las demás barras
// (ui/components/home/bars.js), y `y` y `h` (lo que ocupa), que pone el Inicio.
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js'
import * as settings from '../state/settings.js'
import { homeNavOnLeft, theme } from '../ui/theme.js'
import { perfTier } from '../ui/tier.js'
import { hex } from '../ui/color.js'
import { fontFor, uiFont } from '../ui/text.js'
import { tx } from '../ui/fx.js'
import { textWidth } from '../ui/components/library/measure.js'
import { logoOf } from '../ui/components/home/barKit.js'
import { usePosterBand } from './FluxerBand.jsx'
import FluxerCatalan, { catalanWidth } from './FluxerCatalan.jsx'
import { fluxerBar, posterOf, ratingOf, runtimeOf } from './fluxerBars.js'
import { fs } from './fluxerStrings.js'

export const SHOWCASE_H = 650
const GOLD = '#e8b84aff'
const POSTER_W = 140
const POSTER_H = 210
const GAP = 20
const SHOWN = 6
const QUALITY = { '4K': ['#f5b800ff', '#000000ff'], HD: ['#1e6fd9ff', '#ffffffff'], SD: ['#5b6270ff', '#ffffffff'] }
const COVER = { resizeMode: { type: 'cover' } }
const TOP_COVER = { resizeMode: { type: 'cover', clipX: 0.5, clipY: 0.25 } }
const LOGO = { resizeMode: { type: 'contain', x: 0, y: 1 } }
const FADE = tx({ alpha: { duration: 500 } })
const ZOOM_MS = 14000

// Un fondo: el que se ve se va acercando; el otro espera sin moverse.
function Back(props) {
  const [near, setNear] = createSignal(false)
  let timer = null
  createEffect(
    on(
      () => [props.src, props.on],
      ([src, shown]) => {
        clearTimeout(timer)
        if (!shown || !src) return
        setNear(false)
        timer = setTimeout(() => setNear(true), 50)
      },
    ),
  )
  onCleanup(() => clearTimeout(timer))
  const moves = () => perfTier() === 'high' && near()
  return (
    <view
      width={1920}
      height={props.h}
      src={props.src}
      textureOptions={TOP_COVER}
      alpha={props.on && props.src ? 1 : 0}
      pivotX={0.65}
      pivotY={0.3}
      scale={moves() ? 1.13 : 1}
      transition={moves() ? { scale: { duration: ZOOM_MS, easing: 'linear' }, alpha: { duration: 500 } } : FADE}
    />
  )
}

export default function FluxerShowcase(props) {
  const b = fluxerBar(props)
  const h = () => props.h || SHOWCASE_H
  const left = () => (homeNavOnLeft(settings.all()) ? 110 : 60)
  const page = () => theme().page
  const clear = (a) => page().slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, '0')
  const info = usePosterBand(b.item)
  const logo = () => logoOf(b.item())
  const comma = (text) => (fs.homeMovie === 'Película' ? text.replace('.', ',') : text)
  // Año · nota · duración · calidad, uno detrás de otro.
  const meta = createMemo(() => {
    const out = []
    let x = 0
    const text = (k, t, color) => {
      if (!t) return
      out.push({ k, x, t, color: color || theme().onBackground })
      x += textWidth(t, 24, 'medium') + 22
    }
    const it = b.item()
    text('year', it.ProductionYear && String(it.ProductionYear))
    if (ratingOf(it)) {
      out.push({ k: 'star', x, star: true })
      x += 32
      text('rating', comma(ratingOf(it)), GOLD)
    }
    text('time', runtimeOf(it))
    const q = info() && info().quality
    if (q) {
      const w = textWidth(q, 20, 'bold') + 20
      out.push({ k: 'quality', x, t: q, w, tag: QUALITY[q] })
      x += w + 12
    }
    if (info() && info().catalan) out.push({ k: 'cat', x, cat: true, w: catalanWidth(28) })
    return out
  })
  // Las carátulas que se ven: el elegido y los que vienen; con pocos, sin repetir.
  const shown = () => Math.min(SHOWN, b.items().length)
  const postersX = () => 1860 - shown() * (POSTER_W + GAP) + GAP
  const place = (i) => {
    const n = b.items().length
    if (n <= SHOWN) return i
    const start = Math.max(0, Math.min(b.cur() - 2, n - SHOWN))
    return i - start
  }
  const textW = () => Math.min(780, postersX() - left() - 40)
  const title = () => b.item().Name || ''
  const logoBox = () => h() - 18 - 34 * 3 - 16 - 30 - 20
  return (
    <view
      ref={b.root}
      y={props.y || 0}
      width={1920}
      height={h()}
      alpha={props.alpha === undefined ? 1 : props.alpha}
      transition={props.glide}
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
      <view width={1920} height={h()} clipping>
        <view width={1920} height={h()} color={page()} />
        <Back h={h()} src={b.backs().a} on={b.backs().front === 'a'} />
        <Back h={h()} src={b.backs().b} on={b.backs().front === 'b'} />
        <view width={614} height={h()} colorLeft={clear(0.92)} colorRight={clear(0.55)} />
        <view x={614} width={576} height={h()} colorLeft={clear(0.55)} colorRight={clear(0)} />
        <view width={1920} height={h() * 0.2} colorTop={clear(0.25)} colorBottom={clear(0)} />
        <view y={h() * 0.55} width={1920} height={h() * 0.33} colorTop={clear(0)} colorBottom={clear(0.85)} />
        <view y={h() * 0.88} width={1920} height={h() * 0.12 + 1} colorTop={clear(0.85)} colorBottom={clear(1)} />
      </view>
      <view x={left()} width={textW()} height={h()}>
        <view>
          <Show when={logo()} keyed fallback={
            <text y={logoBox()} mountY={1} fontFamily={fontFor(title(), 'bold')} fontSize={60} lineHeight={66} maxWidth={textW()} maxLines={2} color={theme().onBackground}>
                {title() || ' '}
              </text>
          }>
            {(url) => <view y={logoBox() - 190} width={Math.min(600, textW())} height={190} src={url} textureOptions={LOGO} />}
          </Show>
        </view>
        <text y={logoBox() - 190 - 42} fontFamily={uiFont('bold')} fontSize={22} lineHeight={30} color={GOLD} alpha={title() ? 1 : 0}>
          {fs.homeFeatured}
        </text>
        <view y={logoBox() + 20}>
          <For each={meta()}>
            {(m) =>
              m.star ? (
                <view x={m.x} width={28} height={28} src="icons/fluxer/star.webp" color={GOLD} />
              ) : m.cat ? (
                <FluxerCatalan x={m.x} y={1} h={28} />
              ) : m.tag ? (
                <view x={m.x} width={m.w} height={30} borderRadius={6} color={m.tag[0]}>
                  <text x={10} y={3} fontFamily={uiFont('bold')} fontSize={20} lineHeight={26} color={m.tag[1]}>{m.t}</text>
                </view>
              ) : (
                <text x={m.x} y={1} fontFamily={uiFont('medium')} fontSize={24} lineHeight={30} color={m.color}>{m.t}</text>
              )
            }
          </For>
        </view>
        <text y={logoBox() + 66} fontFamily={fontFor(b.item().Overview || '')} fontSize={21} lineHeight={31} maxWidth={textW()} maxLines={3} color={theme().onBackground}>
          {(b.item().Overview || ' ').trim() || ' '}
        </text>
      </view>
      <view x={postersX()} y={h() - 18 - POSTER_H - 8} width={shown() * (POSTER_W + GAP)} height={POSTER_H + 16}>
        <For each={b.items()}>
          {(it, i) => {
            const at = () => place(i())
            const seen = () => at() >= 0 && at() < SHOWN
            const on_ = () => i() === b.cur()
            return (
              <view x={at() * (POSTER_W + GAP)} y={on_() ? 0 : 12} width={POSTER_W} height={POSTER_H} alpha={seen() ? (on_() ? 1 : 0.72) : 0} transition={tx({ x: { duration: 260, easing: 'ease-out' }, y: { duration: 200 }, alpha: { duration: 200 } })}>
                <view width={POSTER_W} height={POSTER_H} borderRadius={10} color="#262b36ff" />
                <text x={8} y={POSTER_H / 2} mountY={0.5} fontFamily={fontFor(it.Name || '', 'bold')} fontSize={18} lineHeight={23} maxWidth={POSTER_W - 16} maxLines={4} contain="width" textAlign="center" color="#ffffffff" alpha={posterOf(it) ? 0 : 1}>
                  {it.Name || ' '}
                </text>
                <view>
                  <Show when={posterOf(it) && at() > -2 && at() < SHOWN + 1}>
                    <view width={POSTER_W} height={POSTER_H} borderRadius={10} src={posterOf(it)} textureOptions={COVER} />
                  </Show>
                </view>
                <view x={-4} y={-4} width={POSTER_W + 8} height={POSTER_H + 8} borderRadius={13} color="#00000000" border={{ width: 4, color: on_() ? hex(b.focused() ? theme().focus : '#ffffff88') : 0 }} />
              </view>
            )
          }}
        </For>
      </view>
    </view>
  )
}
