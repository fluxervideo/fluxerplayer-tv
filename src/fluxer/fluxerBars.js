// FluxerPlayer: lo que comparten las barras de inicio propias («Cartelera» y «Kayrousel»).
import { createEffect, createMemo, createSignal, on, onCleanup, untrack } from 'solid-js'
import * as settings from '../state/settings.js'
import { homeNavOnLeft } from '../ui/theme.js'
import { perfTier } from '../ui/tier.js'
import { focusNav } from '../app/focus.js'
import { createBarContext } from '../ui/components/home/barContext.js'
import { backdropOf, imageOf, restartCarousel, stopCarousel } from '../ui/components/home/barKit.js'

const HOLD_MS = 500

export const posterOf = (it) => (it._external ? it._externalPosterUrl || '' : imageOf(it, 'Primary', { maxWidth: 300, quality: 85 }))

export const runtimeOf = (it) => {
  const min = it.Type === 'Series' ? 0 : Math.round((it.RunTimeTicks || 0) / 600000000)
  if (min <= 0) return ''
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`
}
export const ratingOf = (it) => (it.CommunityRating > 0 ? it.CommunityRating.toFixed(1) : '')

/**
 * El título elegido, el paso solo al siguiente y el fondo, que no cambia hasta
 * parar un momento. `still()`: no pasar sola. `keys` son las del mando que faltan por poner.
 */
export const fluxerBar = (props, { still = () => false } = {}) => {
  const { bar } = createBarContext(props)
  const [cur, setCur] = createSignal(0)
  const [moved, setMoved] = createSignal(0)
  const [focused, setFocused] = createSignal(false)
  const [backs, setBacks] = createSignal({ a: '', b: '', front: 'a' })
  let wait = null
  let currentId = null
  let down = 0
  const items = () => props.items || []
  const item = createMemo(() => items()[Math.min(cur(), items().length - 1)] || {})

  const showBackdrop = () => {
    const url = backdropOf(item(), { maxWidth: 1920, quality: 85 })
    const had = backs()
    if (had[had.front] === url) return
    const next = had.front === 'a' ? 'b' : 'a'
    setBacks({ ...had, [next]: url, front: next })
  }
  const tell = () => {
    const it = untrack(item)
    currentId = it.Id
    if (it.Id && props.onBarSlide) props.onBarSlide(it)
  }
  const step = (by) => {
    const n = items().length
    if (n < 2) return
    setMoved(by)
    setCur((cur() + by + n) % n)
    tell()
    clearTimeout(wait)
    wait = setTimeout(showBackdrop, perfTier() === 'low' ? 400 : 220)
  }
  const restart = () => {
    stopCarousel(bar)
    if (!still()) restartCarousel(bar, () => step(1))
  }
  const move = (by) => {
    step(by)
    restart()
  }
  // Con otra lista, sigue en el mismo título si continúa en ella.
  createEffect(
    on(items, (list) => {
      const found = list.findIndex((it) => it.Id === currentId)
      setMoved(0)
      setCur(Math.max(0, found))
      tell()
      showBackdrop()
      if (bar._focused) restart()
    }),
  )
  onCleanup(() => {
    clearTimeout(wait)
    stopCarousel(bar)
  })
  return {
    items, item, cur, moved, focused, backs, move, restart,
    root: (n) => {
      bar.root = n
      if (props.ref) props.ref(n)
    },
    onFocusChanged: (has) => {
      bar._focused = has
      down = 0
      setFocused(has)
      if (has) restart()
      else stopCarousel(bar)
    },
    toLeft: () => {
      if (cur() === 0 && homeNavOnLeft(settings.all())) focusNav()
      else move(-1)
    },
    open: (play) => {
      const it = item()
      if (!it.Id) return
      const run = play ? props.onBarPlay : props.onBarInfo
      if (run) run(it)
    },
    // Mantener OK reproduce. `pressed(held)` al soltar.
    okDown: () => {
      if (!down) down = Date.now()
      return true
    },
    okUp: (pressed) => () => {
      const held = down && Date.now() - down >= HOLD_MS
      if (down) pressed(Boolean(held))
      down = 0
      return true
    },
  }
}
