// FluxerPlayer: el gráfico de «Mis estadísticas»: los puntos del reto diario de los últimos días. Props: `days`, `picked`, `w`.
import { For, Index, Show } from 'solid-js'
import { uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { chartStep } from './fluxerQuizChart.js'
import { fs } from './fluxerStrings.js'

export const CHART_H = 280
const LEFT = 110
const TOP = 76
const BOTTOM = CHART_H - 46

export default function FluxerQuizChart(props) {
  const days = () => props.days
  const best = () => days().reduce((b, d) => Math.max(b, d.score), 0)
  const step = () => chartStep(best())
  const lines = () => Math.max(1, Math.ceil((best() * 1.1) / step()))
  const y = (score) => BOTTOM - ((BOTTOM - TOP) * score) / (step() * lines())
  const slot = () => (props.w - LEFT - 20) / days().length
  const bar = () => Math.min(28, slot() * 0.62)
  const label = (i) => (i === days().length - 1 ? fs.quizToday : fs.quizDay(days()[i].day, days()[i].month))
  const text = () => {
    const d = days()[props.picked]
    return `${label(props.picked)}: ${d.played ? `${fs.quizPoints(d.score)} · ${fs.quizHits(d.correct, d.total)}` : fs.quizNotPlayed}`
  }
  return (
    <view width={props.w} height={CHART_H}>
      <view width={props.w} height={CHART_H} borderRadius={14} color={theme().os(0.06)} />
      <text fontFamily={uiFont('bold')} fontSize={22} x={20} y={16} lineHeight={28} color={theme().onSurface}>
        {fs.quizRecent(days().length)}
      </text>
      <text fontFamily={uiFont('medium')} fontSize={22} x={props.w - 20} y={16} mountX={1} lineHeight={28} color={theme().os(0.8)}>
        {text()}
      </text>
      <For each={Array.from({ length: lines() + 1 }, (_, i) => i)}>
        {(i) => (
          <view>
            <view x={LEFT} y={y(i * step())} width={props.w - LEFT - 20} height={1.5} color={theme().os(i ? 0.12 : 0.3)} />
            <text fontFamily={uiFont()} fontSize={17} x={LEFT - 14} y={y(i * step()) - 11} mountX={1} lineHeight={22} color={theme().os(0.65)}>
              {String(i * step())}
            </text>
          </view>
        )}
      </For>
      <Index each={days()}>
        {(d, i) => (
          <view>
            <Show when={d().played}>
              <view x={LEFT + slot() * (i + 0.5) - bar() / 2} y={Math.min(y(d().score), BOTTOM - 3)} width={bar()} height={Math.max(3, BOTTOM - y(d().score))} borderRadius={3} color={props.picked === i ? theme().onSurface : theme().accent} />
            </Show>
            <Show when={(days().length - 1 - i) % 5 === 0}>
              <text fontFamily={uiFont()} fontSize={17} x={LEFT + slot() * (i + 0.5)} y={BOTTOM + 12} mountX={0.5} lineHeight={22} color={theme().os(0.65)}>
                {label(i)}
              </text>
            </Show>
          </view>
        )}
      </Index>
    </view>
  )
}
