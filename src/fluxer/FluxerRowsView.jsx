// FluxerPlayer: una página por filas de distinto alto, con el mando. Solo se dibujan las que están cerca.
// `rows`: [{h, count, columns, render(hot), press(i), item(i)}]; con `count` 0 no se puede elegir nada en ella.
// `hot(i)`: está elegida. `item`: manteniendo OK sale su menú, y al cerrarlo se llama a `onMenuClosed`.
// `view(api)`: {setFocus, goTo(fila, columna)}.
import { For, createMemo, createSignal } from 'solid-js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { focusNav, focusSideNav } from '../app/focus.js'
import { openItemMenu } from '../ui/components/modals/ItemMenuHost.jsx'
import { playKey } from './fluxerPlayKey.js'
import { sagaHold } from './fluxerHold.js'

const NEAR = 500

export default function FluxerRowsView(props) {
  const [row, setRow] = createSignal(0)
  const [col, setCol] = createSignal(0)
  const [focused, setFocused] = createSignal(false)
  let root = null
  let menued = false
  const rows = () => props.rows || []
  const tops = createMemo(() => {
    let y = 0
    return rows().map((r) => {
      const at = y
      y += r.h
      return at
    })
  })
  const total = () => (rows().length ? tops()[rows().length - 1] + rows()[rows().length - 1].h : 0)
  const first = () => rows().findIndex((r) => r.count > 0)
  // Tras volver a leer puede haber menos.
  const at = createMemo(() => {
    const r = rows()[row()] && rows()[row()].count ? row() : Math.max(0, first())
    return { r, c: rows()[r] ? Math.min(col(), Math.max(0, rows()[r].count - 1)) : 0 }
  })
  const offset = createMemo(() => {
    const { r } = at()
    if (!rows()[r] || r <= first()) return 0
    return Math.max(0, Math.min(tops()[r] + rows()[r].h / 2 - props.height / 2, total() + 40 - props.height))
  })
  const near = createMemo(() => rows().filter((r, i) => tops()[i] + r.h > offset() - NEAR && tops()[i] < offset() + props.height + NEAR))
  const goTo = (r, c) => {
    setRow(r)
    setCol(c)
  }
  const cell = () => rows()[at().r]
  const press = () => {
    if (cell() && cell().count) cell().press(at().c)
  }
  const hold = sagaHold({
    at: () => (cell() && cell().count && cell().item && cell().item(at().c)) || null,
    press,
    menu: (item, held) => (menued = openItemMenu(item, { held })),
  })
  const play = () => playKey(cell() && cell().count && cell().item && cell().item(at().c))
  const vertical = (by) => {
    const from = at()
    let r = from.r + by
    while (rows()[r] && !rows()[r].count) r += by
    if (!rows()[r]) {
      if (by < 0) focusNav()
      return true
    }
    // La que queda justo debajo, aunque las filas no tengan las mismas.
    goTo(r, Math.max(0, Math.min(rows()[r].count - 1, Math.round((from.c / rows()[from.r].columns) * rows()[r].columns))))
    return true
  }
  const horizontal = (by) => {
    const { r, c } = at()
    if (by < 0 && c === 0) focusSideNav()
    else if (cell() && c + by < cell().count) goTo(r, c + by)
    return true
  }
  return (
    <view
      ref={(n) => {
        root = n
        if (props.view) props.view({ setFocus: () => root.setFocus(), goTo })
      }}
      y={props.y || 0}
      width={1920}
      height={props.height}
      clipping
      onFocusChanged={(has) => {
        setFocused(has)
        if (has && menued) {
          menued = false
          if (props.onMenuClosed) props.onMenuClosed()
        }
      }}
      onCaptureEnter={hold.down}
      onCaptureEnterRelease={hold.up}
      onMenu={hold.menu}
      onPlay={play}
      onPlayPause={play}
      onUp={() => vertical(-1)}
      onDown={() => vertical(1)}
      onLeft={() => horizontal(-1)}
      onRight={() => horizontal(1)}
      onEnter={() => {
        press()
        return true
      }}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view y={-offset()} width={1920} height={Math.max(1, total())} transition={tx({ y: { duration: 220, easing: 'ease-out' } })}>
        <For each={near()}>
          {(r) => {
            const i = () => rows().indexOf(r)
            return (
              <view y={tops()[i()] || 0} width={1920} height={r.h}>
                {r.render((c) => focused() && at().r === i() && at().c === c, (c) => ({
                  onPointerOver: () => goTo(i(), c),
                  onPointerClick: () => {
                    goTo(i(), c)
                    r.press(c)
                    return true
                  },
                }))}
              </view>
            )
          }}
        </For>
      </view>
    </view>
  )
}
