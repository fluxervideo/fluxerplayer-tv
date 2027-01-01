// FluxerPlayer: «Ordenar Inicio»: a la izquierda las filas, para moverlas, ocultarlas y cambiarles el estilo; a la
// derecha, el Inicio como va quedando. Se guarda en el Hub al pulsar Guardar.
import { For, Show, batch, createEffect, createMemo, createSignal, on, onCleanup, onMount, untrack } from 'solid-js'
import * as settings from '../state/settings.js'
import * as cache from '../state/browseCache.js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { fontFor, uiFont } from '../ui/text.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { textWidth } from '../ui/components/library/measure.js'
import HomeRows from '../ui/components/home/HomeRows.jsx'
import { homeLook } from '../ui/components/home/look.js'
import { shapeRows } from '../ui/components/home/rowStack.js'
import { TriedContext } from '../ui/components/previews/tried.js'
import { SAMPLE_RATINGS } from '../ui/components/previews/sampleRatings.js'
import { legacyFields, rowTypesOf } from '../utils/homeRowTypes.js'
import { homeRowsShown, planHomeRows, readHomeSection, serverLibraries } from '../state/homeRows.js'
import { rowInTab } from './fluxerHome.js'
import { shapeHome } from './fluxerHomeShape.js'
import { heroRow } from './FluxerHeroRow.jsx'
import { heroModeOf, restoreHubHome, rowIdOf, saveHubOrder, translateHome } from './fluxerHubHome.js'
import { createDraft, styleChoices, styleLabel } from './fluxerArrange.js'
import { fluxerShow } from './fluxerCards.js'
import { fs } from './fluxerStrings.js'

const RED = '#d9263dff'
const WHITE = '#ffffffff'
const X = 60
const LIST_W = 720
const TOP = 176
const ROW_H = 84
const STEP = 92
const LIST_H = 1080 - TOP - 30
const SIDE = 70
const PX = X + LIST_W + 40
const PW = 1920 - PX - 60
const PSCALE = PW / 1920
const PTOP = TOP
const PH = 1080 - PTOP - 60
const SLIDE = tx({ y: { duration: 200, easing: 'ease-out' } })

export default function FluxerArrange(props) {
  const draft = createDraft()
  const [cur, setCur] = createSignal(0)
  const [col, setCol] = createSignal(0)
  const [grabbed, setGrabbed] = createSignal(false)
  const [button, setButton] = createSignal(-1)
  const [styling, setStyling] = createSignal(null)
  const [saving, setSaving] = createSignal(false)
  const [touched, setTouched] = createSignal('')
  const [note, setNote] = createSignal('')
  const [more, setMore] = createSignal({})
  let root
  let gone = false
  let noteTimer = null
  onCleanup(() => {
    gone = true
    clearTimeout(noteTimer)
  })
  const say = (text) => {
    clearTimeout(noteTimer)
    setNote(text)
    noteTimer = setTimeout(() => setNote(''), 2600)
  }

  const units = createMemo(() => draft.units())
  const at = () => Math.min(cur(), units().length - 1)
  const unit = () => units()[at()]
  onMount(() => {
    if (!props.page || props.page.active()) root.setFocus()
    const i = props.key ? units().findIndex((u) => u.key === props.key) : -1
    if (i > 0) setCur(i)
    setTouched((unit() || {}).key || '')
  })

  // ── La vista previa ────────────────────────────────────────────────────────
  const s = createMemo(() => {
    const home = translateHome(draft.home())
    return { ...settings.all(), homeRows: home.homeRows, homeRowTypes: home.homeRowTypes, ...(home.homeRowTypes ? legacyFields(home.homeRowTypes) : {}) }
  })
  const look = createMemo(() => ({ ...homeLook(s()), openMs: 0 }))
  // Lo que se vuelve a enseñar no lo tenía el Inicio: se pide.
  createEffect(
    on(s, (now) => {
      const have = homeRowsShown().rows
      const { sections, ctx } = planHomeRows(serverLibraries() || [], now)
      sections.forEach((section) => {
        if (have[section.id] || untrack(more)[section.id]) return
        setMore({ ...untrack(more), [section.id]: [] })
        readHomeSection(section, ctx).then((rows) => !gone && rows && setMore({ ...untrack(more), [section.id]: rows }))
      })
    }),
  )
  const preview = createMemo(() => {
    const out = []
    let focus = 0
    const rt = rowTypesOf(s())
    draft.shown().forEach((u) => {
      const from = out.length
      if (u.hero) {
        const items = cache.memoryCache.featuredItems || []
        if (items.length) out.push(heroRow({ items, style: heroModeOf(u.style), tree: null, look: look() }))
      } else {
        const id = rowIdOf(u.row)
        // «Continuar viendo» y «A continuación» pueden ir juntas.
        const own = homeRowsShown().rows
        const rows = ((id && (own[id] || more()[id] || (id === 'resume' && (own['continue-nextup'] || more()['continue-nextup'])))) || []).map((r) => rowInTab(r, 'all')).filter(Boolean)
        out.push(...shapeHome(rows, s(), look(), (list) => shapeRows(list, s(), rt, () => look())))
      }
      if (u.key === touched() && out.length) focus = Math.min(from, out.length - 1)
    })
    return { rows: out, focus }
  })

  // ── Guardar, restablecer y salir ───────────────────────────────────────────
  const leave = () => router.back()
  const save = async () => {
    if (saving()) return
    if (!draft.changed()) return leave()
    setSaving(true)
    const ok = await saveHubOrder(draft.shown()).catch(() => false)
    if (gone) return
    setSaving(false)
    if (ok) leave()
    else say(fs.arrangeFailed)
  }
  const restore = () =>
    fluxerShow({
      kind: 'card', title: fs.arrangeRestore, text: fs.arrangeRestoreAsk,
      buttons: [{ id: 'cancel', label: fs.arrangeCancel }, { id: 'yes', label: fs.arrangeRestore, primary: true }],
      onAnswer: async (id) => {
        if (id !== 'yes') return
        setSaving(true)
        const ok = await restoreHubHome().catch(() => false)
        if (gone) return
        setSaving(false)
        if (ok) leave()
        else say(fs.arrangeFailed)
      },
    })
  const askLeave = () => {
    if (!draft.changed()) return leave()
    fluxerShow({
      kind: 'card', title: fs.arrangeHome, text: fs.arrangeLeaveAsk,
      buttons: [{ id: 'discard', label: fs.arrangeDiscard }, { id: 'save', label: fs.arrangeDone, primary: true }],
      onAnswer: (id) => {
        if (id === 'save') save()
        else if (id === 'discard') leave()
      },
    })
  }

  const buttons = createMemo(() => {
    const list = [
      { id: 'undo', label: fs.arrangeUndo, off: !draft.canUndo(), run: () => draft.undo() },
      { id: 'restore', label: fs.arrangeRestore, run: restore },
      { id: 'save', label: fs.arrangeDone, main: true, run: save },
    ].map((b) => ({ ...b, w: textWidth(b.label, 26, 'medium') + 60 }))
    let x = 1860
    for (let i = list.length - 1; i >= 0; i--) {
      x -= list[i].w
      list[i].x = x
      x -= 18
    }
    return list
  })

  // ── El mando ───────────────────────────────────────────────────────────────
  const cols = () => [0].concat(unit() && unit().canStyle ? [1] : [], unit() && !unit().lockRemove ? [2] : [])
  const point = (i) => {
    setCur(Math.max(0, Math.min(units().length - 1, i)))
    if (cols().indexOf(col()) < 0) setCol(0)
    setTouched(unit().key)
  }
  const choices = () => (styling() ? styleChoices(draft.unit(styling().key)) : [])
  const styleAt = (i) => {
    const to = Math.max(0, Math.min(choices().length - 1, i))
    const heading = choices()[to].label
    batch(() => {
      draft.setStyle(styling().key, choices()[to].style)
      // Al cambiar la forma pueden aparecer o irse las de la imagen.
      setStyling({ ...styling(), at: Math.max(0, Math.min(to, choices().length - 1)), heading })
    })
  }
  const closeStyle = (cancel) => {
    draft.endMove(cancel)
    setStyling(null)
  }
  const drop = (cancel) => {
    const key = unit().key
    draft.endMove(cancel)
    setGrabbed(false)
    setCur(Math.max(0, units().findIndex((u) => u.key === key)))
  }
  const vertical = (by) => {
    if (styling()) {
      const to = styling().at + by
      if (to >= 0 && to < choices().length) setStyling({ ...styling(), at: to })
      return true
    }
    if (grabbed()) {
      const key = unit().key
      draft.move(key, by)
      setCur(units().findIndex((u) => u.key === key))
      return true
    }
    if (button() >= 0) {
      if (by > 0) setButton(-1)
      return true
    }
    if (by < 0 && at() === 0) setButton(2)
    else point(at() + by)
    return true
  }
  const side = (by) => {
    if (styling() || grabbed()) return true
    if (button() >= 0) setButton(Math.max(0, Math.min(2, button() + by)))
    else {
      const list = cols()
      setCol(list[Math.max(0, Math.min(list.length - 1, list.indexOf(col()) + by))])
    }
    return true
  }
  const enter = () => {
    if (saving()) return true
    if (styling()) {
      if (choices()[styling().at].selected) closeStyle(false)
      else styleAt(styling().at)
      return true
    }
    if (button() >= 0) {
      if (!buttons()[button()].off) buttons()[button()].run()
      return true
    }
    if (!unit()) return true
    if (grabbed()) drop(false)
    else if (col() === 1) {
      draft.beginMove()
      const now = styleChoices(unit()).findIndex((c) => c.selected)
      setStyling({ key: unit().key, at: Math.max(0, now) })
    } else if (col() === 2) draft.toggle(unit().key)
    else if (unit().lockMove) say(fs.arrangeFixed)
    else {
      draft.beginMove()
      setGrabbed(true)
    }
    return true
  }
  const back = () => {
    if (styling()) closeStyle(true)
    else if (grabbed()) drop(true)
    else if (!saving()) askLeave()
    return true
  }

  // La elegida, en el centro de la lista.
  const scroll = () => Math.max(0, Math.min(at() * STEP - LIST_H / 2 + STEP / 2, units().length * STEP - LIST_H))
  const styleH = () => 84 + choices().reduce((h, c) => h + 64 + (c.heading ? 44 : 0), 0) + 20
  const styleY = (i) => choices().slice(0, i + 1).reduce((h, c, k) => h + (c.heading ? 44 : 0) + (k < i ? 64 : 0), 84)
  const ring = (is, w = 3) => ({ width: w, color: is ? hex(theme().focus) : 0 })

  return (
    <view
      ref={(n) => (root = n)}
      width={1920}
      height={1080}
      onUp={() => vertical(-1)}
      onDown={() => vertical(1)}
      onLeft={() => side(-1)}
      onRight={() => side(1)}
      onEnter={enter}
      onBack={back}
    >
      <view width={1920} height={1080} color={theme().page} />
      <text x={X} y={46} fontFamily={fontFor(fs.arrangeHome, 'bold')} fontSize={44} lineHeight={56} color={theme().onBackground}>
        {fs.arrangeHome}
      </text>
      <text x={X} y={108} fontFamily={uiFont()} fontSize={23} lineHeight={32} maxWidth={1300} maxLines={1} color={note() ? theme().accent : theme().os(0.7)}>
        {note() || fs.arrangeTv}
      </text>
      <For each={buttons()}>
        {(b, i) => (
          <view x={b.x} y={42} width={b.w} height={64} borderRadius={32} alpha={b.off || saving() ? 0.4 : 1} color={b.main ? RED : theme().os(0.12)} border={ring(button() === i(), 4)} onPointerOver={() => setButton(i())} onPointerClick={() => (setButton(i()), enter())}>
            <text x={30} y={16} fontFamily={fontFor(b.label, 'medium')} fontSize={26} lineHeight={32} color={b.main ? WHITE : theme().onBackground}>
              {b.label}
            </text>
          </view>
        )}
      </For>

      <view x={X - 10} y={TOP - 8} width={LIST_W + 20} height={LIST_H + 16} clipping>
        <view x={10} y={8 - scroll()} width={LIST_W} height={units().length * STEP} transition={SLIDE}>
          <For each={units().map((u) => u.key)}>
            {(key) => {
              const i = createMemo(() => units().findIndex((u) => u.key === key))
              const u = createMemo((was) => draft.unit(key) || was)
              const on = () => button() < 0 && !styling() && at() === i()
              const off = () => draft.isHidden(key)
              const sub = () => (off() ? fs.arrangeHidden : styleLabel(u()))
              const held = () => on() && grabbed()
              const ink = () => (held() ? theme().onButtonActive : theme().onBackground)
              const mainW = () => LIST_W - SIDE * 2 - 20
              return (
                <view y={i() * STEP} width={LIST_W} height={ROW_H} zIndex={held() ? 5 : 1} transition={SLIDE}>
                  <view width={mainW()} height={ROW_H} borderRadius={18} color={held() ? theme().accent : theme().os(0.07)} border={ring(on() && col() === 0, 4)} onPointerOver={() => !grabbed() && (setButton(-1), setCol(0), point(i()))} onPointerClick={() => enter()}>
                    <view x={22} y={(ROW_H - 32) / 2} width={32} height={32} alpha={off() ? 0.4 : 0.8} src={`icons/settings/${u().lockMove ? 'lock' : 'swap_vert'}.webp`} color={ink()} />
                    <text x={74} y={sub() ? 13 : 25} alpha={off() ? 0.5 : 1} fontFamily={fontFor(u().name, 'medium')} fontSize={26} lineHeight={34} maxWidth={mainW() - 96} maxLines={1} color={ink()}>
                      {u().name}
                    </text>
                    <text x={74} y={46} alpha={sub() ? 0.65 : 0} fontFamily={uiFont()} fontSize={20} lineHeight={26} maxWidth={mainW() - 96} maxLines={1} color={ink()}>
                      {sub() || ' '}
                    </text>
                  </view>
                  <Show when={u().canStyle}>
                    <view x={mainW() + 10} y={(ROW_H - SIDE) / 2} width={SIDE} height={SIDE} borderRadius={18} color={theme().os(0.07)} border={ring(on() && col() === 1, 4)} onPointerOver={() => !grabbed() && (setButton(-1), point(i()), setCol(1))} onPointerClick={() => enter()}>
                      <view x={18} y={18} width={34} height={34} src="icons/settings/palette.webp" color={theme().onBackground} />
                    </view>
                  </Show>
                  <Show when={!u().lockRemove}>
                    <view x={mainW() + 20 + SIDE} y={(ROW_H - SIDE) / 2} width={SIDE} height={SIDE} borderRadius={18} color={theme().os(0.07)} border={ring(on() && col() === 2, 4)} onPointerOver={() => !grabbed() && (setButton(-1), point(i()), setCol(2))} onPointerClick={() => enter()}>
                      <view x={18} y={18} width={34} height={34} alpha={off() ? 0.5 : 1} src={`icons/settings/${off() ? 'visibility_off' : 'visibility'}.webp`} color={theme().onBackground} />
                    </view>
                  </Show>
                </view>
              )
            }}
          </For>
        </view>
      </view>

      <view x={PX} y={PTOP} width={PW} height={PH} clipping>
        <view scale={PSCALE} pivot={0} width={1920} height={PH / PSCALE}>
          <TriedContext.Provider value={{ all: s, ratings: SAMPLE_RATINGS }}>
            <Show when={preview().rows.length}>
              <HomeRows rows={preview().rows} look={look()} band={{ y: 0, h: PH / PSCALE, padTop: 0, pin: 14 }} firstMargin={14} at={preview().focus} still />
            </Show>
          </TriedContext.Provider>
        </view>
      </view>
      <view x={PX - 2} y={PTOP - 2} width={PW + 4} height={PH + 4} borderRadius={10} color="#00000000" border={{ width: 2, color: hex(theme().os(0.2)) }} />

      <Show when={styling()}>
        <view x={X} y={Math.max(TOP - 8, Math.min(TOP + 100, 1060 - styleH()))} width={LIST_W} height={styleH()} borderRadius={22} color={theme().surfaceOnPage} border={{ width: 2, color: hex(theme().os(0.2)) }} shadow={{ color: '#000000aa', x: 0, y: 12, blur: 50, spread: 0 }}>
          <text x={34} y={26} fontFamily={fontFor(draft.unit(styling().key).name, 'bold')} fontSize={30} lineHeight={40} maxWidth={LIST_W - 68} maxLines={1} color={theme().onSurface}>
            {draft.unit(styling().key).name}
          </text>
          <For each={choices().map((c, i) => i)}>
            {(i) => {
              const c = createMemo((was) => choices()[i] || was)
              return (
                <view y={styleY(i)} width={LIST_W} height={60} onPointerOver={() => setStyling({ ...styling(), at: i })} onPointerClick={() => enter()}>
                  <text x={34} y={-38} alpha={c().heading ? 0.65 : 0} fontFamily={uiFont('medium')} fontSize={21} lineHeight={28} color={theme().onSurface}>
                    {c().heading || ' '}
                  </text>
                  <view x={18} width={LIST_W - 36} height={60} borderRadius={14} color={styling().at === i ? theme().os(0.12) : '#00000000'} border={ring(styling().at === i)} />
                  <text x={42} y={14} fontFamily={fontFor(c().label, 'medium')} fontSize={25} lineHeight={32} color={theme().onSurface}>
                    {c().label}
                  </text>
                  <view x={LIST_W - 76} y={14} width={32} height={32} alpha={c().selected ? 1 : 0} src="icons/settings/check.webp" color={theme().accent} />
                </view>
              )
            }}
          </For>
        </view>
      </Show>
    </view>
  )
}
