// FluxerPlayer: la clasificación de Fluxer Quiz. Izquierda y derecha cambian
// de periodo (semana, mes, siempre); arriba y abajo recorren la lista.
import { For, Show, createSignal, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { router } from '../app/router.js'
import { focusNav, focusSideNav } from '../app/focus.js'
import { quizRanking } from './fluxerQuiz.js'
import { useTrouble } from './fluxerTrouble.js'
import { fs } from './fluxerStrings.js'

const PERIODS = ['week', 'month', 'all']
const LABEL = { week: () => fs.quizWeek, month: () => fs.quizMonth, all: () => fs.quizAllTime }
const X = 100
const LIST_Y = 300
const ROW_H = 64
const SHOWN = 10
const W = 1300

export default function FluxerQuizRanking() {
  const [period, setPeriod] = createSignal(0)
  const [data, setData] = createSignal(null)
  const [failed, setFailed] = createSignal(false)
  const [first, setFirst] = createSignal(0)
  let holder = null
  let asked = 0

  const load = async () => {
    const my = ++asked
    setData(null)
    setFailed(false)
    setFirst(0)
    try {
      const r = await quizRanking(PERIODS[period()])
      if (my === asked) setData(r)
    } catch (e) {
      if (my === asked) setFailed(true)
    }
  }
  const trouble = useTrouble(failed, () => load(), () => fs.quizFailed)
  onMount(async () => {
    await fontsReady()
    if (holder) holder.setFocus()
    load()
  })
  const rows = () => (data() ? data().rows : [])
  const shown = () => rows().slice(first(), first() + SHOWN)
  const meMissing = () => data() && data().me && !rows().some((r) => r.me)
  const listed = () => Boolean(data() && (data().me || rows().some((r) => r.me)))
  const move = (by) => {
    const to = period() + by
    if (to < 0) return focusSideNav() || true
    if (to >= PERIODS.length) return true
    setPeriod(to)
    load()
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
      onLeft={() => move(-1)}
      onRight={() => move(1)}
      onUp={() => {
        if (first() > 0) setFirst(first() - 1)
        else focusNav()
        return true
      }}
      onDown={() => {
        if (first() + SHOWN < rows().length) setFirst(first() + 1)
        return true
      }}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view ref={(n) => (holder = n)} width={1} height={1} autofocus />
      <view width={1920} height={1080} colorTl={theme().background} colorTr={theme().surface} colorBl={theme().surface} colorBr={theme().surface} />
      <text fontFamily={uiFont('bold')} fontSize={40} x={X} y={125} lineHeight={48} color={theme().onSurface}>
        {`${fs.quiz} · ${fs.quizRanking}`}
      </text>
      <For each={PERIODS}>
        {(p, i) => (
          <view x={X + i() * 220} y={200} width={200} height={60}>
            <view width={200} height={60} borderRadius={30} color={period() === i() ? theme().focus : theme().os(0.08)} />
            <text fontFamily={uiFont('medium')} fontSize={26} x={100} y={30} mountX={0.5} mountY={0.5} color={period() === i() ? theme().onFocus : theme().onSurface}>
              {LABEL[p]()}
            </text>
          </view>
        )}
      </For>
      <For each={shown()}>
        {(r, i) => (
          <view x={X} y={LIST_Y + i() * ROW_H} width={W} height={ROW_H - 8}>
            <view width={W} height={ROW_H - 8} borderRadius={10} color={r.me ? theme().os(0.16) : theme().os(0.05)} />
            <text fontFamily={uiFont('bold')} fontSize={26} x={70} y={28} mountX={1} mountY={0.5} color={r.position <= 3 ? theme().focus : theme().os(0.7)}>
              {String(r.position)}
            </text>
            <Show when={r.avatarUrl}>
              <view x={90} y={6} width={44} height={44} borderRadius={22} src={r.avatarUrl} />
            </Show>
            <text fontFamily={fontFor(r.name, 'medium')} fontSize={26} x={150} y={28} mountY={0.5} maxWidth={620} maxLines={1} color={theme().onSurface}>
              {r.title ? `${r.name}  ·  ${r.title}` : r.name}
            </text>
            <text fontFamily={uiFont('bold')} fontSize={26} x={W - 30} y={28} mountX={1} mountY={0.5} color={theme().onSurface}>
              {fs.quizPoints(r.score)}
            </text>
          </view>
        )}
      </For>
      <Show when={meMissing()}>
        <view x={X} y={LIST_Y + SHOWN * ROW_H + 16} width={W} height={ROW_H - 8}>
          <view width={W} height={ROW_H - 8} borderRadius={10} color={theme().os(0.16)} />
          <text fontFamily={uiFont('bold')} fontSize={26} x={70} y={28} mountX={1} mountY={0.5} color={theme().os(0.7)}>
            {String(data().me.position)}
          </text>
          <text fontFamily={fontFor(data().me.name, 'medium')} fontSize={26} x={150} y={28} mountY={0.5} maxWidth={620} maxLines={1} color={theme().onSurface}>
            {data().me.name}
          </text>
          <text fontFamily={uiFont('bold')} fontSize={26} x={W - 30} y={28} mountX={1} mountY={0.5} color={theme().onSurface}>
            {fs.quizPoints(data().me.score)}
          </text>
        </view>
      </Show>
      <Show when={data() && !rows().length}>
        <text fontFamily={uiFont()} fontSize={26} x={X} y={LIST_Y} color={theme().os(0.6)}>
          {fs.quizNoRanking}
        </text>
      </Show>
      <Show when={data() && !listed()}>
        <text fontFamily={uiFont()} fontSize={24} x={X} y={1000} color={theme().os(0.6)}>
          {fs.quizNotListed}
        </text>
      </Show>
      <Show when={!data() && !failed()}>
        <Spinner x={928} y={560} size={64} />
      </Show>
      <Show when={failed()}>
        <text fontFamily={uiFont()} fontSize={26} x={960} y={560} mountX={0.5} color={theme().os(0.6)}>
          {trouble()}
        </text>
      </Show>
    </view>
  )
}
