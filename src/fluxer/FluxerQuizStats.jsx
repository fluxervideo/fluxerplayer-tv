// FluxerPlayer: Mis estadísticas de Fluxer Quiz: los totales arriba y, debajo,
// cómo va en cada categoría.
import { For, Show, createSignal, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { router } from '../app/router.js'
import { focusNav, focusSideNav } from '../app/focus.js'
import { quizStats } from './fluxerQuiz.js'
import FluxerQuizChart, { CHART_H } from './FluxerQuizChart.jsx'
import { nextDay } from './fluxerQuizChart.js'
import { useTrouble } from './fluxerTrouble.js'
import { fs } from './fluxerStrings.js'

const X = 100
const BOX_W = 270
const GAP = 20
const CAT_Y = 470
const CAT_H = 56

const pct = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : '—')

export default function FluxerQuizStats() {
  const [stats, setStats] = createSignal(null)
  const [failed, setFailed] = createSignal(false)
  const [first, setFirst] = createSignal(0)
  const [picked, setPicked] = createSignal(0)
  let holder = null
  const days = () => (stats() && stats().recent) || null
  // Con el gráfico, las categorías empiezan debajo y caben menos.
  const catY = () => CAT_Y + (days() ? CHART_H + 20 : 0)
  const shown = () => (days() ? 4 : 9)
  const load = async () => {
    setFailed(false)
    try {
      const s = await quizStats()
      if (s.recent) setPicked(s.recent.length - 1)
      setStats(s)
    } catch (e) {
      setFailed(true)
    }
  }
  const trouble = useTrouble(failed, load, () => fs.quizFailed)
  onMount(async () => {
    await fontsReady()
    if (holder) holder.setFocus()
    load()
  })
  const boxes = () => {
    const s = stats()
    if (!s) return []
    return [
      [fs.quizGames, String(s.games)],
      [fs.quizDailies, String(s.daily)],
      [fs.quizPerfect, String(s.perfect)],
      [fs.quizBestScore, String(s.bestScore)],
      [fs.quizCorrect, `${s.correct}/${s.answered} · ${pct(s.correct, s.answered)}`],
      [fs.quizBestStreak, String(s.bestStreak)],
      [fs.quizAverage, s.averageMs ? fs.quizSecondsShort((s.averageMs / 1000).toFixed(1)) : '—'],
    ]
  }
  const cats = () => (stats() ? stats().categories : [])
  return (
    <view
      width={1920}
      height={1080}
      forwardFocus={() => {
        if (holder) holder.setFocus()
        return true
      }}
      onLeft={() => {
        const to = days() ? nextDay(days(), picked(), -1) : picked()
        if (to === picked()) return focusSideNav() || true
        setPicked(to)
        return true
      }}
      onRight={() => {
        if (days()) setPicked(nextDay(days(), picked(), 1))
        return true
      }}
      onUp={() => {
        if (first() > 0) setFirst(first() - 1)
        else focusNav()
        return true
      }}
      onDown={() => {
        if (first() + shown() < cats().length) setFirst(first() + 1)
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
        {`${fs.quiz} · ${fs.quizStats}`}
      </text>
      <For each={boxes()}>
        {(b, i) => (
          <view x={X + (i() % 6) * (BOX_W + GAP)} y={210 + Math.floor(i() / 6) * 120} width={BOX_W} height={104}>
            <view width={BOX_W} height={104} borderRadius={14} color={theme().os(0.07)} />
            <text fontFamily={fontFor(b[0])} fontSize={20} x={20} y={14} lineHeight={26} maxWidth={BOX_W - 40} maxLines={1} color={theme().os(0.65)}>
              {b[0]}
            </text>
            <text fontFamily={uiFont('bold')} fontSize={30} x={20} y={48} lineHeight={40} maxWidth={BOX_W - 40} maxLines={1} color={theme().onSurface}>
              {b[1]}
            </text>
          </view>
        )}
      </For>
      <Show when={days()}>
        <view x={X} y={CAT_Y - 10}>
          <FluxerQuizChart days={days()} picked={picked()} w={1720} />
        </view>
      </Show>
      <For each={cats().slice(first(), first() + shown())}>
        {(c, i) => (
          <view x={X} y={catY() + i() * (CAT_H + 8)} width={1200} height={CAT_H}>
            <view width={1200} height={CAT_H} borderRadius={10} color={theme().os(0.05)} />
            <text fontFamily={fontFor(c.name, 'medium')} fontSize={24} x={20} y={CAT_H / 2} mountY={0.5} maxWidth={560} maxLines={1} color={theme().onSurface}>
              {c.name}
            </text>
            <view x={600} y={CAT_H / 2 - 3} width={400} height={6} borderRadius={3} color={theme().os(0.12)} />
            <view x={600} y={CAT_H / 2 - 3} width={Math.max(6, 400 * (c.answered ? c.correct / c.answered : 0))} height={6} borderRadius={3} color={theme().focus} />
            <text fontFamily={uiFont('bold')} fontSize={22} x={1180} y={CAT_H / 2} mountX={1} mountY={0.5} color={theme().os(0.85)}>
              {`${c.correct}/${c.answered}`}
            </text>
          </view>
        )}
      </For>
      <Show when={!stats() && !failed()}>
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
