// FluxerPlayer: Fluxer Quiz (modo Gaming). El reto de hoy, la partida libre
// (con categoría y dificultad) y la clasificación, una opción debajo de otra.
import { For, Show, createSignal, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { focusNav, focusSideNav } from '../app/focus.js'
import { canPlayFree, quizHome, quizRanking, startDaily, startFree } from './fluxerQuiz.js'
import { askCard } from './fluxerRewardCards.js'
import { startMixed } from './fluxerLibraryQuiz.js'
import { useTrouble } from './fluxerTrouble.js'
import { fs } from './fluxerStrings.js'
import * as settings from '../state/settings.js'

export const RELEASE_KEY = 'fluxerQuizReleasePicks'

const X = 100
const TOP = 230
const ROW_W = 1100

export default function FluxerQuiz(props) {
  const [home, setHome] = createSignal(null)
  const [failed, setFailed] = createSignal(false)
  const [cur, setCur] = createSignal(0)
  const [focused, setFocused] = createSignal(false)
  const [category, setCategory] = createSignal(0)
  const [difficulty, setDifficulty] = createSignal(0)
  const [busy, setBusy] = createSignal(false)
  const [podium, setPodium] = createSignal([])
  const [release, setRelease] = createSignal(settings.get(RELEASE_KEY) === true)
  let holder = null

  const load = async () => {
    setFailed(false)
    try {
      setHome(await quizHome())
      quizRanking('week').then((r) => setPodium(r.rows.slice(0, 3))).catch(() => {})
    } catch (e) {
      setHome(null)
      setFailed(true)
    }
  }
  const trouble = useTrouble(failed, () => load(), () => fs.quizFailed)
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
        { id: 'free', title: fs.quizFree, text: busy() ? fs.quizPreparing : !freeOk() ? fs.quizNotEnough : chosenCategory() ? fs.quizFreeHint(h.free.questions) : fs.quizFreeMixed(h.free.questions) },
        { id: 'category', title: `${fs.quizCategory}: ${chosenCategory() ? chosenCategory().name : fs.quizAllCategories}`, text: fs.quizChange, small: true },
        { id: 'difficulty', title: `${fs.quizLevel}: ${chosenDifficulty() ? fs.quizDifficulty(chosenDifficulty()) : fs.quizAnyDifficulty}`, text: fs.quizChange, small: true },
      )
    }
    out.push(
      { id: 'release', title: fs.quizReleasePicks, text: release() ? fs.quizReleaseOn : fs.quizReleaseOff, small: true },
      { id: 'ranking', title: fs.quizRanking, text: '' },
      { id: 'stats', title: fs.quizStats, text: '' },
    )
    return out
  }
  // Con muchas opciones van más juntas, para que quepan.
  const STEP = () => (rows().length > 6 ? 112 : 132)
  const ROW_H = () => STEP() - 18
  const current = () => rows()[cur()] || null

  const play = async (start) => {
    if (busy()) return
    setBusy(true)
    try {
      // Una partida del Hub, o una ya montada (la libre mezclada con la biblioteca).
      const out = await start()
      const source = out && out.next ? out : null
      const game = source ? source.game() : out
      router.to(`/fluxer/quiz/play/${game.id}`, source ? { source } : { game })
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
      // Con todas las categorías, también preguntas hechas con el servidor, como en Android.
      if (freeOk()) play(() => (chosenCategory() ? startFree(chosenCategory().id, chosenDifficulty()) : startMixed(home().free.questions, chosenDifficulty())))
    } else if (row.id === 'ranking') router.to('/fluxer/quiz/ranking')
    else if (row.id === 'stats') router.to('/fluxer/quiz/stats')
    else if (row.id === 'release') {
      setRelease(!release())
      settings.set(RELEASE_KEY, release())
    } else cycle(row, 1)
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
        if (!row || !cycle(row, -1)) focusSideNav()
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
            <view x={X} y={TOP + i() * STEP()} width={ROW_W} height={ROW_H()} pivot={0.5} scale={on() ? 1.02 : 1} transition={tx({ scale: { duration: 160, easing: 'ease-out' } })}>
              <view width={ROW_W} height={ROW_H()} borderRadius={14} color={on() ? theme().focus : theme().os(0.08)} />
              <text fontFamily={fontFor(row.title, 'bold')} fontSize={row.small ? 30 : 34} x={32} y={row.text ? (STEP() < 132 ? 10 : 18) : (ROW_H() - 42) / 2} lineHeight={42} maxWidth={ROW_W - 64} maxLines={1} color={on() ? theme().onFocus : theme().onSurface}>
                {row.title}
              </text>
              <Show when={row.text}>
                <text fontFamily={fontFor(row.text)} fontSize={23} x={32} y={STEP() < 132 ? 52 : 64} lineHeight={30} maxWidth={ROW_W - 64} maxLines={1} color={on() ? theme().onFocus : theme().os(0.65)}>
                  {row.text}
                </text>
              </Show>
            </view>
          )
        }}
      </For>
      <Show when={podium().length}>
        <text fontFamily={uiFont('bold')} fontSize={28} x={1560} y={TOP} mountX={0.5} lineHeight={36} color={theme().os(0.85)}>
          {fs.quizPodiumTitle}
        </text>
        <For each={podium()}>
          {(r, i) => {
            // El primero en medio y más alto; el segundo a la izquierda, el tercero a la derecha.
            const x = () => 1560 + [0, -190, 190][i()]
            const step = () => [230, 170, 130][i()]
            const base = TOP + 470
            return (
              <view>
                <Show when={r.avatarUrl}>
                  <view x={x() - 55} y={base - step() - 130} width={110} height={110} borderRadius={55} src={r.avatarUrl} />
                </Show>
                <text fontFamily={fontFor(r.name, 'medium')} fontSize={22} x={x()} y={base - step() - 14} mountX={0.5} mountY={1} maxWidth={180} maxLines={1} color={theme().onSurface}>
                  {r.name}
                </text>
                <view x={x() - 85} y={base - step()} width={170} height={step()} borderRadius={10} color={i() === 0 ? '#ffc83cff' : i() === 1 ? '#c0c6ceff' : '#cd8a4fff'} />
                <text fontFamily={uiFont('bold')} fontSize={44} x={x()} y={base - step() + 20} mountX={0.5} color="#1b1b1bff">
                  {String(r.position)}
                </text>
                <text fontFamily={uiFont('medium')} fontSize={20} x={x()} y={base - 20} mountX={0.5} mountY={1} color="#1b1b1bff">
                  {fs.quizPoints(r.score)}
                </text>
              </view>
            )
          }}
        </For>
      </Show>
      <Show when={!home() && !failed()}>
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
