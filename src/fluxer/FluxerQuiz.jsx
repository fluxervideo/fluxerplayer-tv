// FluxerPlayer: Fluxer Quiz (modo Gaming). El reto de hoy, la partida libre
// (con categoría y dificultad) y la clasificación, una opción debajo de otra.
import { For, Show, createSignal, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { focusNav } from '../app/focus.js'
import { canPlayFree, quizHome, startDaily, startFree } from './fluxerQuiz.js'
import { askCard } from './fluxerRewardCards.js'
import { fs } from './fluxerStrings.js'

const X = 100
const TOP = 230
const ROW_W = 1100
const ROW_H = 112
const STEP = 132

export default function FluxerQuiz(props) {
  const [home, setHome] = createSignal(null)
  const [failed, setFailed] = createSignal(false)
  const [cur, setCur] = createSignal(0)
  const [focused, setFocused] = createSignal(false)
  const [category, setCategory] = createSignal(0)
  const [difficulty, setDifficulty] = createSignal(0)
  const [busy, setBusy] = createSignal(false)
  let holder = null

  const load = async () => {
    setFailed(false)
    try {
      setHome(await quizHome())
    } catch (e) {
      setHome(null)
      setFailed(true)
    }
  }
  onMount(async () => {
    await fontsReady()
    await load()
    if (!props.page || props.page.active()) holder && holder.setFocus()
  })
  const categories = () => [null].concat((home() && home().free && home().free.categories) || [])
  const chosenCategory = () => categories()[category()] || null
  const chosenDifficulty = () => [null, 1, 2, 3][difficulty()]

  const dailyText = () => {
    const d = home() && home().daily
    if (!d) return fs.quizNoDaily
    if (d.update) return fs.quizDailyUpdate
    if (d.status === 'done') return d.game ? `${fs.quizDailyDone} ${fs.quizPoints(d.game.score)}` : fs.quizDailyDone
    if (d.status === 'playing') return fs.quizDailyPlaying
    return fs.quizDailyHint(d.total)
  }
  const freeOk = () => canPlayFree(home() && home().free, chosenCategory(), chosenDifficulty())
  const rows = () => {
    const h = home()
    if (!h) return []
    const out = [{ id: 'daily', title: fs.quizDaily, text: dailyText() }]
    if (h.free) {
      out.push(
        { id: 'free', title: fs.quizFree, text: freeOk() ? fs.quizFreeHint(h.free.questions) : fs.quizNotEnough },
        { id: 'category', title: `${fs.quizCategory}: ${chosenCategory() ? chosenCategory().name : fs.quizAllCategories}`, text: fs.quizChange, small: true },
        { id: 'difficulty', title: `${fs.quizLevel}: ${chosenDifficulty() ? fs.quizDifficulty(chosenDifficulty()) : fs.quizAnyDifficulty}`, text: fs.quizChange, small: true },
      )
    }
    out.push({ id: 'ranking', title: fs.quizRanking, text: '' })
    return out
  }
  const current = () => rows()[cur()] || null

  const play = async (start) => {
    if (busy()) return
    setBusy(true)
    try {
      const game = await start()
      router.to(`/fluxer/quiz/play/${game.id}`, { game })
    } catch (e) {
      askCard(fs.quiz, (e && e.message) || fs.quizFailed)
    } finally {
      setBusy(false)
    }
  }
  const cycle = (row, by) => {
    if (row.id === 'category') setCategory((category() + by + categories().length) % categories().length)
    else if (row.id === 'difficulty') setDifficulty((difficulty() + by + 4) % 4)
    else return false
    return true
  }
  const enter = () => {
    const row = current()
    if (!row) {
      if (failed()) load()
      return
    }
    if (row.id === 'daily') {
      const d = home().daily
      if (!d || d.update || d.status === 'done') return
      play(startDaily)
    } else if (row.id === 'free') {
      if (freeOk()) play(() => startFree(chosenCategory() && chosenCategory().id, chosenDifficulty()))
    } else if (row.id === 'ranking') router.to('/fluxer/quiz/ranking')
    else cycle(row, 1)
  }

  return (
    <view
      width={1920}
      height={1080}
      forwardFocus={() => {
        if (holder) holder.setFocus()
        return true
      }}
      onUp={() => {
        if (cur() > 0) setCur(cur() - 1)
        else focusNav()
        return true
      }}
      onDown={() => {
        if (cur() < rows().length - 1) setCur(cur() + 1)
        return true
      }}
      onLeft={() => {
        const row = current()
        if (!row || !cycle(row, -1)) focusNav()
        return true
      }}
      onRight={() => {
        const row = current()
        if (row) cycle(row, 1)
        return true
      }}
      onEnter={() => {
        enter()
        return true
      }}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view ref={(n) => (holder = n)} width={1} height={1} autofocus onFocusChanged={(f) => {
        setFocused(f)
        // Al volver de una partida, el reto al día.
        if (f && home()) load()
      }} />
      <view width={1920} height={1080} colorTl={theme().background} colorTr={theme().surface} colorBl={theme().surface} colorBr={theme().surface} />
      <text fontFamily={uiFont('bold')} fontSize={40} x={X} y={125} lineHeight={48} color={theme().onSurface}>
        {fs.quiz}
      </text>
      <For each={rows()}>
        {(row, i) => {
          const on = () => focused() && cur() === i()
          return (
            <view x={X} y={TOP + i() * STEP} width={ROW_W} height={ROW_H} pivot={0.5} scale={on() ? 1.02 : 1} transition={tx({ scale: { duration: 160, easing: 'ease-out' } })}>
              <view width={ROW_W} height={ROW_H} borderRadius={14} color={on() ? theme().focus : theme().os(0.08)} />
              <text fontFamily={fontFor(row.title, 'bold')} fontSize={row.small ? 30 : 34} x={32} y={row.text ? 18 : 34} lineHeight={42} maxWidth={ROW_W - 64} maxLines={1} color={on() ? theme().onFocus : theme().onSurface}>
                {row.title}
              </text>
              <Show when={row.text}>
                <text fontFamily={fontFor(row.text)} fontSize={23} x={32} y={64} lineHeight={30} maxWidth={ROW_W - 64} maxLines={1} color={on() ? theme().onFocus : theme().os(0.65)}>
                  {row.text}
                </text>
              </Show>
            </view>
          )
        }}
      </For>
      <Show when={!home() && !failed()}>
        <Spinner x={928} y={560} size={64} />
      </Show>
      <Show when={failed()}>
        <text fontFamily={uiFont()} fontSize={26} x={960} y={560} mountX={0.5} color={theme().os(0.6)}>
          {fs.quizFailed}
        </text>
      </Show>
    </view>
  )
}
