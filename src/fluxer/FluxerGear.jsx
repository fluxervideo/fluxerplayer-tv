// FluxerPlayer: el menú de la rueda del Inicio («Mostrar ajustes», «Ordenar Inicio» y el tamaño de las tarjetas,
// que se cambia ahí mismo y se ve detrás) y, con `items`, el del avatar. Empieza siempre en lo primero.
import { For, Show, createMemo, createSignal } from 'solid-js'
import { SIDEBAR_OPEN_W, theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { fontFor, uiFont } from '../ui/text.js'
import { router } from '../app/router.js'
import { getStore } from '../state/store.js'
import { holdGuard } from '../ui/components/modals/holdGuard.js'
import { cardSize, openArrange, setCardSize, sizeOptions } from './fluxerHome.js'
import { fs } from './fluxerStrings.js'

const W = 620
const ROW = 76
const PAD = 14
const SIZES_H = 84

export default function FluxerGear(props) {
  const [cur, setCur] = createSignal(0)
  const sizes = sizeOptions()
  const [size, setSize] = createSignal(Math.max(0, sizes.findIndex((o) => o.value === cardSize())))
  const guard = holdGuard(props.held)
  const close = (run) => {
    props.onDone()
    if (run) setTimeout(run, 0)
  }
  // Las líneas, de arriba abajo; la del tamaño ocupa dos.
  const laid = createMemo(() => {
    const rows = []
    let y = PAD
    const add = (row, h) => {
      rows.push({ ...row, y, h })
      y += h
    }
    if (props.items) {
      y += 50
      props.items.forEach((it) => add({ ...it, run: () => props.onPick(it.id) }, ROW))
      return { rows, h: y + PAD }
    }
    if (props.settings) add({ id: 'settings', icon: 'tune', label: fs.showSettings, run: () => close(() => ((getStore().navSection = 'settings'), router.to('/settings'))) }, ROW)
    if (props.arrange) add({ id: 'arrange', icon: 'swap_vert', label: fs.arrangeHome, run: () => close(openArrange) }, ROW)
    if (rows.length) y += 21
    add({ id: 'size', icon: 'photo_size_select_large', label: fs.cardSize, size: true }, ROW + SIZES_H)
    return { rows, h: y + PAD }
  })
  const row = () => laid().rows[cur()]
  // `side`: al lado del menú, que se queda abierto.
  const x = () => (props.side ? SIDEBAR_OPEN_W + 24 : 1920 - 60 - W)
  const y = () => (props.side ? (1080 - laid().h) / 2 : Math.min(110, 1080 - laid().h - 40))
  const sizeX = (i) => 20 + i * ((W - 40 + 10) / sizes.length)
  const sizeW = (W - 40 + 10) / sizes.length - 10
  const step = (by) => {
    setCur(Math.max(0, Math.min(laid().rows.length - 1, cur() + by)))
    return true
  }
  const side = (by) => {
    if (!row().size) return true
    const to = Math.max(0, Math.min(sizes.length - 1, size() + by))
    if (to === size()) return true
    setSize(to)
    setCardSize(sizes[to].value)
    return true
  }
  return (
    <view
      ref={props.ref}
      width={1920}
      height={1080}
      pointerModal
      onUp={() => step(-1)}
      onDown={() => step(1)}
      onLeft={() => side(-1)}
      onRight={() => side(1)}
      onEnter={() => {
        if (guard.down()) return true
        if (row().size) close()
        else row().run()
        return true
      }}
      onEnterRelease={() => guard.up()}
      onBack={() => {
        close()
        return true
      }}
      onKeyPress={() => true}
    >
      {/* Poco oscuro: el Inicio se ve cambiar. */}
      <view width={1920} height={1080} color="#00000042" />
      <view x={x()} y={y()} width={W} height={laid().h} borderRadius={22} color={theme().surfaceOnPage} border={{ width: 1.5, color: hex(theme().os(0.16)) }} shadow={{ color: '#00000088', x: 0, y: 12, blur: 40, spread: 0 }} />
      <view x={x()} y={y()} width={W} height={laid().h}>
        <Show when={props.title}>
          <text x={30} y={PAD + 8} fontFamily={fontFor(props.title || '', 'bold')} fontSize={26} lineHeight={34} color={theme().onSurface}>
            {props.title || ' '}
          </text>
        </Show>
        <Show when={!props.items && laid().rows.length > 1}>
          <view x={26} y={laid().rows[laid().rows.length - 1].y - 11} width={W - 52} height={1.5} color={theme().os(0.16)} />
        </Show>
        <For each={laid().rows}>
          {(r, i) => (
            <view y={r.y} width={W} height={r.h} onPointerOver={() => setCur(i())} onPointerClick={() => (setCur(i()), !r.size && r.run(), true)}>
              <view x={10} width={W - 20} height={r.h} borderRadius={16} color={cur() === i() ? theme().os(0.1) : '#00000000'} border={{ width: 3, color: cur() === i() ? hex(theme().focus) : 0 }} />
              <view x={32} y={(ROW - 36) / 2} width={36} height={36} src={`icons/settings/${r.icon}.webp`} color={theme().onSurface} />
              <text x={90} y={(ROW - 34) / 2 + 1} fontFamily={fontFor(r.label, 'medium')} fontSize={26} lineHeight={34} maxWidth={r.size ? 340 : W - 120} maxLines={1} color={theme().onSurface}>
                {r.label}
              </text>
              <Show when={r.size}>
                <text x={W - 32} y={(ROW - 32) / 2 + 1} mountX={1} fontFamily={uiFont()} fontSize={23} lineHeight={32} color={theme().os(0.75)}>
                  {sizes[size()].label}
                </text>
                <For each={sizes}>
                  {(o, k) => {
                    const on = () => size() === k()
                    const h = 20 + 7 * k()
                    return (
                      <view x={sizeX(k())} y={ROW - 2} width={sizeW} height={68} borderRadius={14} color={on() ? theme().accent : theme().os(0.09)} onPointerClick={() => (setCur(i()), side(k() - size()), true)}>
                        <view x={(sizeW - (h * 2) / 3) / 2} y={(68 - h) / 2} width={(h * 2) / 3} height={h} borderRadius={4} color="#00000000" border={{ width: 3, color: hex(on() ? theme().onButtonActive : theme().onSurface) }} />
                      </view>
                    )
                  }}
                </For>
              </Show>
            </view>
          )}
        </For>
      </view>
    </view>
  )
}
