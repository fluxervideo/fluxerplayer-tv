// FluxerPlayer: el asistente del principio, a pantalla entera. Un paso detrás de
// otro, cada uno una lista: OK elige y pasa al siguiente, Atrás vuelve al de
// antes. Lo elegido se pone ya; lo que abre Ajustes (elegir tema, cumpleaños)
// se abre al terminar. Los pasos los da fluxerSetup.js.
import { For, Show, createSignal, onMount } from 'solid-js'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { setupSteps } from './fluxerSetup.js'
import { fs } from './fluxerStrings.js'

const X = 160
const LIST_Y = 360
const ROW_W = 900
const ROW_H = 72
const STEP = 82
const SHOWN = 7

export default function FluxerSetup() {
  const steps = setupSteps()
  const [at, setAt] = createSignal(0)
  const [cur, setCur] = createSignal(0)
  const [first, setFirst] = createSignal(0)
  let holder = null
  let then = null

  const step = () => steps[at()]
  const options = () => step().options()
  const startAt = (i) => {
    setAt(i)
    const chosen = Math.max(0, options().findIndex((o) => o.selected))
    setCur(chosen)
    setFirst(Math.max(0, Math.min(chosen - SHOWN + 2, options().length - SHOWN)))
  }
  onMount(async () => {
    await fontsReady()
    startAt(0)
    if (holder) holder.setFocus()
  })
  const finish = () => {
    router.back()
    const open = then
    if (open) setTimeout(() => router.to('/settings', { initial: open }), 50)
  }
  const pick = async () => {
    const option = options()[cur()]
    if (!option) return
    const out = option.pick ? await option.pick() : null
    if (out === 'stop') return finish()
    if (out && out.open && !then) then = out.open
    if (at() < steps.length - 1) startAt(at() + 1)
    else finish()
  }
  const move = (by) => {
    const to = cur() + by
    if (to < 0 || to >= options().length) return true
    setCur(to)
    if (to < first()) setFirst(to)
    else if (to >= first() + SHOWN) setFirst(to - SHOWN + 1)
    return true
  }

  return (
    <view
      width={1920}
      height={1080}
      forwardFocus={() => {
        if (holder) holder.setFocus()
        return true
      }}
      onUp={() => move(-1)}
      onDown={() => move(1)}
      onLeft={() => true}
      onRight={() => true}
      onEnter={() => {
        pick()
        return true
      }}
      onBack={() => {
        if (at() > 0) startAt(at() - 1)
        else finish()
        return true
      }}
    >
      <view ref={(n) => (holder = n)} width={1} height={1} autofocus />
      <view width={1920} height={1080} colorTl={theme().background} colorTr={theme().surface} colorBl={theme().surface} colorBr={theme().surface} />
      <Show when={step()}>
        <Show when={at() > 0}>
          <text fontFamily={uiFont('medium')} fontSize={24} x={X} y={120} lineHeight={32} color={theme().os(0.6)}>
            {fs.setupStepOf(at(), steps.length - 1)}
          </text>
          <view x={X} y={160} width={ROW_W} height={6} borderRadius={3} color={theme().os(0.12)} />
          <view x={X} y={160} width={(ROW_W * at()) / (steps.length - 1)} height={6} borderRadius={3} color={theme().focus} transition={tx({ width: { duration: 220, easing: 'ease-out' } })} />
        </Show>
        <text fontFamily={fontFor(step().title, 'bold')} fontSize={48} x={X} y={200} lineHeight={58} maxWidth={1600} maxLines={1} color={theme().onSurface}>
          {step().title}
        </text>
        <text fontFamily={fontFor(step().hint || ' ')} fontSize={26} x={X} y={270} lineHeight={36} maxWidth={1500} maxLines={2} color={theme().os(0.7)}>
          {step().hint || ' '}
        </text>
        <For each={options().slice(first(), first() + SHOWN)}>
          {(o, i) => {
            const on = () => cur() === first() + i()
            return (
              <view x={X} y={LIST_Y + i() * STEP} width={ROW_W} height={ROW_H} pivot={0.5} scale={on() ? 1.02 : 1} transition={tx({ scale: { duration: 160, easing: 'ease-out' } })}>
                <view width={ROW_W} height={ROW_H} borderRadius={12} color={on() ? theme().focus : theme().os(0.08)} />
                <text fontFamily={fontFor(o.label, 'bold')} fontSize={28} x={28} y={o.hint ? 8 : ROW_H / 2} mountY={o.hint ? 0 : 0.5} lineHeight={34} maxWidth={ROW_W - 120} maxLines={1} color={on() ? theme().onFocus : theme().onSurface}>
                  {o.label}
                </text>
                <Show when={o.hint}>
                  <text fontFamily={fontFor(o.hint)} fontSize={19} x={28} y={42} lineHeight={24} maxWidth={ROW_W - 120} maxLines={1} color={on() ? theme().onFocus : theme().os(0.65)}>
                    {o.hint}
                  </text>
                </Show>
                <Show when={o.selected}>
                  <view x={ROW_W - 62} y={(ROW_H - 36) / 2} width={36} height={36} src="icons/acc_checkRounded.webp" color={on() ? theme().onFocus : theme().focus} />
                </Show>
              </view>
            )
          }}
        </For>
        <Show when={options().length > SHOWN}>
          <text fontFamily={uiFont()} fontSize={22} x={X} y={LIST_Y + SHOWN * STEP + 6} lineHeight={30} color={theme().os(0.5)}>
            {`${cur() + 1} / ${options().length}`}
          </text>
        </Show>
        <text fontFamily={uiFont()} fontSize={22} x={X} y={1010} lineHeight={30} color={theme().os(0.5)}>
          {fs.setupKeys}
        </text>
      </Show>
    </view>
  )
}
