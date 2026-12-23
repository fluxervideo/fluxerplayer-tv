// FluxerPlayer: una partida de Fluxer Quiz. Las respuestas van en cruz (arriba,
// izquierda, derecha y abajo; con dos, izquierda y derecha): una flecha la marca
// y OK la manda. El tiempo lo cuenta el Hub desde que da la pregunta.
import { For, Show, createSignal, onCleanup, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { router } from '../app/router.js'
import { answerQuestion, nextQuestion } from './fluxerQuiz.js'
import { fluxerShow } from './fluxerCards.js'
import { fs } from './fluxerStrings.js'

const RIGHT = '#22c55eff'
const WRONG = '#ef4444ff'
const BOX_W = 560
const BOX_H = 96
// Dónde va cada respuesta: arriba, izquierda, derecha, abajo.
const SPOTS = [
  { x: 680, y: 330 },
  { x: 120, y: 525 },
  { x: 1240, y: 525 },
  { x: 680, y: 720 },
]
// La respuesta de cada flecha según cuántas haya.
const CHOICE = { up: 0, left: 1, right: 2, down: 3 }
const DUEL = { left: 0, right: 1 }
const READ_AT_LEAST = 500

export default function FluxerQuizPlay(props) {
  const [phase, setPhase] = createSignal('loading')
  const [game, setGame] = createSignal(props.game || { id: Number(props.id), total: 0, score: 0, correct: 0 })
  const [question, setQuestion] = createSignal(null)
  const [marked, setMarked] = createSignal(null)
  const [picked, setPicked] = createSignal(null)
  const [result, setResult] = createSignal(null)
  const [rewards, setRewards] = createSignal([])
  const [left, setLeft] = createSignal(1)
  const [error, setError] = createSignal('')
  let holder = null
  let timer = null
  let deadline = 0
  let answeredAt = 0
  let gone = false

  onCleanup(() => {
    gone = true
    clearInterval(timer)
  })

  const timeLeft = () => Math.max(0, deadline - Date.now())
  const tick = () => {
    const q = question()
    if (!q || gone) return
    const limit = q.seconds * 1000
    setLeft(limit ? Math.min(1, timeLeft() / limit) : 0)
    if (phase() === 'asking' && timeLeft() === 0) answer(null)
  }

  const fail = (e) => {
    clearInterval(timer)
    setError((e && e.message) || fs.quizFailed)
    setPhase('failed')
  }

  const next = async () => {
    clearInterval(timer)
    setPhase('loading')
    try {
      const r = await nextQuestion(game().id)
      if (gone) return
      setGame(r.game)
      if (r.rewards.length) setRewards(r.rewards)
      setMarked(null)
      setPicked(null)
      setResult(null)
      if (!r.question) return setPhase('finished')
      setQuestion(r.question)
      deadline = Date.now() + r.question.leftMs
      tick()
      timer = setInterval(tick, 100)
      setPhase('asking')
    } catch (e) {
      fail(e)
    }
  }

  async function answer(choice) {
    if (phase() !== 'asking') return
    const q = question()
    clearInterval(timer)
    setPicked(choice)
    setPhase('checking')
    try {
      const r = await answerQuestion(game().id, q.id, choice, q.seconds * 1000 - timeLeft())
      if (gone) return
      setGame(r.game)
      setResult(r.result)
      if (r.rewards.length) setRewards(r.rewards)
      answeredAt = Date.now()
      setPhase('answered')
    } catch (e) {
      fail(e)
    }
  }

  const goOn = () => {
    if (phase() !== 'answered' || Date.now() - answeredAt < READ_AT_LEAST) return
    if (game().finished) setPhase('finished')
    else next()
  }

  onMount(async () => {
    await fontsReady()
    if (holder) holder.setFocus()
    next()
  })

  const spots = () => {
    const n = question() ? question().answers.length : 0
    return n === 2 ? [SPOTS[1], SPOTS[2]] : SPOTS.slice(0, n)
  }
  const press = (dir) => {
    if (phase() !== 'asking') return true
    const q = question()
    const choice = q.answers.length === 2 ? DUEL[dir] : CHOICE[dir]
    if (choice != null && choice < q.answers.length) setMarked(choice)
    return true
  }
  const leave = () => {
    if (phase() === 'finished' || phase() === 'failed') return router.back()
    const running = phase() === 'asking'
    fluxerShow({
      kind: 'card',
      title: fs.quizLeaveTitle,
      text: game().daily ? fs.quizLeaveDaily(running) : fs.quizLeaveFree,
      buttons: [{ id: 'leave', label: fs.quizLeave }, { id: 'cancel', label: fs.quizKeepPlaying, primary: true }],
      onAnswer: (id) => id === 'leave' && !gone && router.back(),
    })
  }

  const boxColor = (i) => {
    const r = result()
    if (phase() === 'answered' && r) {
      if (i === r.rightChoice) return RIGHT
      if (i === picked()) return WRONG
      return theme().os(0.06)
    }
    if (phase() === 'checking' && i === picked()) return theme().focus
    return i === marked() ? theme().focus : theme().os(0.1)
  }
  const boxInk = (i) => {
    const r = result()
    if (phase() === 'answered' && r && (i === r.rightChoice || i === picked())) return '#ffffffff'
    return i === marked() || (phase() === 'checking' && i === picked()) ? theme().onFocus : theme().onSurface
  }
  const verdict = () => {
    const r = result()
    if (!r) return ''
    if (r.correct) return `${fs.quizRight}  +${fs.quizPoints(r.points)}`
    return picked() == null ? fs.quizTimeUp : fs.quizWrong
  }
  const hint = () => {
    if (phase() === 'asking') return fs.quizKeysHint
    if (phase() === 'answered') return game().finished ? fs.quizSeeResult : fs.quizNext
    return ''
  }

  return (
    <view
      width={1920}
      height={1080}
      forwardFocus={() => {
        if (holder) holder.setFocus()
        return true
      }}
      onUp={() => press('up')}
      onDown={() => press('down')}
      onLeft={() => press('left')}
      onRight={() => press('right')}
      onEnter={() => {
        if (phase() === 'asking' && marked() != null) answer(marked())
        else if (phase() === 'answered') goOn()
        else if (phase() === 'finished' || phase() === 'failed') router.back()
        return true
      }}
      onBack={() => {
        leave()
        return true
      }}
    >
      <view ref={(n) => (holder = n)} width={1} height={1} autofocus />
      <view width={1920} height={1080} colorTl={theme().background} colorTr={theme().surface} colorBl={theme().surface} colorBr={theme().surface} />
      <text fontFamily={uiFont('bold')} fontSize={30} x={100} y={50} lineHeight={40} color={theme().os(0.7)}>
        {fs.quiz}
      </text>
      <Show when={question() && phase() !== 'finished'}>
        <text fontFamily={uiFont('medium')} fontSize={26} x={1820} y={54} mountX={1} lineHeight={34} color={theme().os(0.7)}>
          {`${fs.quizQuestion(question().number, question().total)}  ·  ${fs.quizPoints(game().score)}${game().streak > 1 ? `  ·  ${fs.quizStreak(game().streak)}` : ''}`}
        </text>
        <view x={100} y={104} width={1720} height={8} borderRadius={4} color={theme().os(0.12)} />
        <view x={100} y={104} width={Math.max(8, 1720 * left())} height={8} borderRadius={4} color={left() < 0.25 ? WRONG : theme().focus} />
        <text fontFamily={fontFor(question().text, 'bold')} fontSize={40} x={960} y={140} mountX={0.5} lineHeight={50} maxWidth={1600} maxLines={2} textAlign="center" contain="width" width={1600} color={theme().onSurface}>
          {question().text}
        </text>
        <Show when={question().detail || question().category}>
          <text fontFamily={fontFor(question().detail || question().category)} fontSize={24} x={960} y={250} mountX={0.5} lineHeight={32} maxWidth={1600} maxLines={1} color={theme().os(0.6)}>
            {question().detail || question().category}
          </text>
        </Show>
        <Show when={question().imageUrl} keyed>
          {(url) => <view x={720} y={438} width={480} height={270} borderRadius={12} src={url} textureOptions={{ resizeMode: { type: 'contain' } }} />}
        </Show>
        <For each={question().answers}>
          {(text, i) => {
            const spot = () => spots()[i()] || SPOTS[0]
            return (
              <view x={spot().x} y={spot().y} width={BOX_W} height={BOX_H}>
                <view width={BOX_W} height={BOX_H} borderRadius={14} color={boxColor(i())} />
                <text fontFamily={fontFor(text, 'medium')} fontSize={30} x={BOX_W / 2} y={BOX_H / 2} mountX={0.5} mountY={0.5} maxWidth={BOX_W - 40} maxLines={2} lineHeight={36} textAlign="center" contain="width" width={BOX_W - 40} color={boxInk(i())}>
                  {text}
                </text>
              </view>
            )
          }}
        </For>
        <Show when={phase() === 'answered'}>
          <text fontFamily={uiFont('bold')} fontSize={34} x={960} y={850} mountX={0.5} lineHeight={44} color={result() && result().correct ? RIGHT : WRONG}>
            {verdict()}
          </text>
          <Show when={result() && result().explanation}>
            <text fontFamily={fontFor(result().explanation)} fontSize={24} x={960} y={900} mountX={0.5} lineHeight={32} maxWidth={1600} maxLines={2} textAlign="center" contain="width" width={1600} color={theme().os(0.75)}>
              {result().explanation}
            </text>
          </Show>
        </Show>
        <text fontFamily={uiFont()} fontSize={22} x={960} y={1000} mountX={0.5} lineHeight={30} color={theme().os(0.5)}>
          {hint() || ' '}
        </text>
      </Show>
      <Show when={phase() === 'finished'}>
        <text fontFamily={uiFont('bold')} fontSize={44} x={960} y={230} mountX={0.5} lineHeight={54} color={theme().onSurface}>
          {game().correct === game().total && game().total > 0 ? fs.quizPerfectGame : fs.quizResult}
        </text>
        <text fontFamily={uiFont('bold')} fontSize={96} x={960} y={330} mountX={0.5} lineHeight={110} color={theme().focus}>
          {fs.quizPoints(game().score)}
        </text>
        <text fontFamily={uiFont('medium')} fontSize={30} x={960} y={470} mountX={0.5} lineHeight={40} color={theme().os(0.8)}>
          {`${fs.quizHits(game().correct, game().total)}  ·  ${fs.quizBestStreak}: ${game().bestStreak}`}
        </text>
        <Show when={rewards().length}>
          <text fontFamily={uiFont('bold')} fontSize={28} x={960} y={570} mountX={0.5} lineHeight={38} color={theme().onSurface}>
            {fs.quizWon}
          </text>
          <view x={960 - (rewards().length * 200 - 40) / 2} y={620}>
            <For each={rewards().slice(0, 8)}>
              {(r, i) => (
                <view x={i() * 200} width={160} height={210}>
                  <Show when={r.imageUrl}>
                    <view width={160} height={160} borderRadius={r.avatar ? 80 : 16} src={r.imageUrl} />
                  </Show>
                  <text fontFamily={fontFor(r.name)} fontSize={20} x={80} y={170} mountX={0.5} lineHeight={26} maxWidth={190} maxLines={1} color={theme().os(0.8)}>
                    {r.name}
                  </text>
                </view>
              )}
            </For>
          </view>
        </Show>
        <text fontFamily={uiFont()} fontSize={24} x={960} y={950} mountX={0.5} lineHeight={32} color={theme().os(0.55)}>
          {`OK · ${fs.quizBack}`}
        </text>
      </Show>
      <Show when={phase() === 'loading' && !question()}>
        <Spinner x={928} y={560} size={64} />
      </Show>
      <Show when={phase() === 'failed'}>
        <text fontFamily={uiFont()} fontSize={28} x={960} y={520} mountX={0.5} lineHeight={38} maxWidth={1400} maxLines={3} textAlign="center" contain="width" width={1400} color={theme().os(0.75)}>
          {error()}
        </text>
        <text fontFamily={uiFont()} fontSize={24} x={960} y={640} mountX={0.5} lineHeight={32} color={theme().os(0.55)}>
          {`OK · ${fs.quizBack}`}
        </text>
      </Show>
    </view>
  )
}
