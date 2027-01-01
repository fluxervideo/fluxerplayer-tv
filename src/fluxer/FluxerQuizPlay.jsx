// FluxerPlayer: una partida de Fluxer Quiz. Las respuestas van en cruz (arriba,
// izquierda, derecha y abajo; con dos, izquierda y derecha): una flecha la marca
// y OK la manda. El tiempo lo cuenta el Hub desde que da la pregunta. En medio,
// la imagen (que puede irse descubriendo por cuadros) o las fotos; el sonido
// suena mientras se contesta.
import { For, Show, createEffect, createSignal, on, onCleanup, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { router } from '../app/router.js'
import { hubQuizSource } from './fluxerQuiz.js'
import { themeSongUrl } from './fluxerLibraryQuiz.js'
import { fluxerShow } from './fluxerCards.js'
import { troubleText } from './fluxerTrouble.js'
import { fs } from './fluxerStrings.js'
import { pixelStep, pixelSteps } from './fluxerPixelate.js'
import * as settings from '../state/settings.js'
import { playSound, prepareSounds, quizMusic } from './fluxerSounds.js'
import { RELEASE_KEY } from './FluxerQuiz.jsx'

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
// Los últimos segundos, con tictac; si la pregunta es muy corta, no.
const TICKS = 5
const LONG_ENOUGH = 8
const QUIZ_SOUNDS = ['music', 'pick', 'right', 'wrong', 'streak', 'tick', 'time', 'end'].map((n) => `quiz_${n}`)
// La imagen de en medio y sus cuadros, que se van quitando con el tiempo.
const MEDIA = { x: 720, y: 438, w: 480, h: 270 }
const TILE_COLS = 6
const TILE_ROWS = 4
const TILE_COUNT = TILE_COLS * TILE_ROWS

// El orden en que se quitan, el mismo para cada pregunta.
const tileOrder = (seed) => {
  const order = Array.from({ length: TILE_COUNT }, (_, i) => i)
  let n = seed || 1
  for (let i = order.length - 1; i > 0; i--) {
    n = (n * 1103515245 + 12345) % 2147483648
    const j = n % (i + 1)
    const t = order[i]
    order[i] = order[j]
    order[j] = t
  }
  return order
}

let sound = null
const stopClip = () => {
  if (!sound) return
  try {
    sound.pause()
    sound.removeAttribute('src')
    sound.load()
  } catch (e) { /* ya parado */ }
}
const playClip = (url) => {
  stopClip()
  if (!url || typeof document === 'undefined') return
  if (!sound) {
    sound = document.createElement('audio')
    sound.style.display = 'none'
    document.body.appendChild(sound)
  }
  sound.src = url
  const p = sound.play()
  if (p && p.catch) p.catch(() => {})
}

export default function FluxerQuizPlay(props) {
  const [phase, setPhase] = createSignal('loading')
  // La partida: la del Hub o, en la libre, mezclada con preguntas de la biblioteca (fluxerLibraryQuiz.js).
  const source = props.source || hubQuizSource(props.game || { id: Number(props.id), total: 0, score: 0, correct: 0 })
  const [game, setGame] = createSignal(source.game())
  const [question, setQuestion] = createSignal(null)
  const [marked, setMarked] = createSignal(null)
  const [picked, setPicked] = createSignal(null)
  const [result, setResult] = createSignal(null)
  const [rewards, setRewards] = createSignal([])
  const [left, setLeft] = createSignal(1)
  const [error, setError] = createSignal('')
  // La imagen pixelada en cada paso (null: no se pudo; se destapa por trozos).
  const [pixels, setPixels] = createSignal(null)
  let holder = null
  let timer = null
  let deadline = 0
  let answeredAt = 0
  let gone = false
  // «Elegir al soltar la cruceta»: al soltar la dirección marcada se responde si no
  // se pulsa otra en medio segundo, como en Android.
  const releasePicks = settings.get(RELEASE_KEY) === true
  const RELEASE_WAIT = 500
  const ARROWS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' }
  let held = null
  let releaseTimer = null
  let releasedAfter = 0
  const cancelRelease = () => {
    clearTimeout(releaseTimer)
    releaseTimer = null
  }
  const onKeyUp = (e) => {
    const dir = ARROWS[e.keyCode]
    if (!releasePicks || !dir || dir !== held) return
    held = null
    if (phase() !== 'asking' || marked() == null) return
    const q = question()
    releasedAfter = q.seconds * 1000 - timeLeft()
    cancelRelease()
    releaseTimer = setTimeout(() => {
      releaseTimer = null
      answer(marked(), releasedAfter)
    }, RELEASE_WAIT)
  }
  if (releasePicks && typeof window !== 'undefined') window.addEventListener('keyup', onKeyUp, true)

  onCleanup(() => {
    gone = true
    clearInterval(timer)
    cancelRelease()
    if (releasePicks && typeof window !== 'undefined') window.removeEventListener('keyup', onKeyUp, true)
    stopClip()
  })

  // Los sonidos de la partida. Si la pregunta lleva el suyo, ni música ni tictac.
  prepareSounds(QUIZ_SOUNDS)
  let second = null
  const quietQuestion = () => !!(question() && question().sound) || !!(question() && question().audioUrl)
  createEffect(
    on(phase, (now) => {
      if (now === 'asking') {
        second = null
        if (!quietQuestion()) quizMusic(true)
        return
      }
      quizMusic(false)
      if (now === 'checking' && picked() != null) playSound('quiz_pick')
      else if (now === 'answered' && result() && !result().lost) {
        const streak = game().streak || 0
        if (result().correct) playSound(streak > 0 && streak % 3 === 0 ? 'quiz_streak' : 'quiz_right')
        else playSound(picked() == null ? 'quiz_time' : 'quiz_wrong')
      } else if (now === 'finished') playSound('quiz_end')
    }, { defer: true }),
  )
  onCleanup(() => quizMusic(false))
  const tickSound = (q) => {
    if (phase() !== 'asking' || quietQuestion() || q.seconds < LONG_ENOUGH) return
    const now = Math.ceil(timeLeft() / 1000)
    if (now === second || now > TICKS || now < 1) return
    second = now
    playSound('quiz_tick')
  }

  const timeLeft = () => Math.max(0, deadline - Date.now())
  const tick = () => {
    const q = question()
    if (!q || gone) return
    const limit = q.seconds * 1000
    setLeft(limit ? Math.min(1, timeLeft() / limit) : 0)
    tickSound(q)
    if (phase() === 'asking' && timeLeft() === 0) {
      if (releaseTimer) answer(marked(), releasedAfter)
      else answer(null)
    }
  }

  const fail = (e) => {
    clearInterval(timer)
    const own = e && e.message
    setError(own || fs.quizFailed)
    if (!own) troubleText(fs.quizFailed).then(setError)
    setPhase('failed')
  }

  const next = async () => {
    clearInterval(timer)
    setPhase('loading')
    try {
      let r = await source.next()
      // Una de la biblioteca cuya sintonía no se puede poner se cambia por otra.
      while (r.question && r.question.sound) {
        const url = await themeSongUrl(r.question.sound)
        if (gone) return
        if (url) {
          r = { ...r, question: { ...r.question, audioUrl: url } }
          break
        }
        if (!source.replace()) break
        r = await source.next()
      }
      if (gone) return
      setGame(r.game)
      if (r.rewards.length) setRewards(r.rewards)
      setMarked(null)
      setPicked(null)
      setResult(null)
      if (!r.question) return setPhase('finished')
      setPixels(null)
      if (r.question.reveal === 'pixels' && r.question.imageUrl && !r.question.photos.length) {
        const steps = await pixelSteps(r.question.imageUrl, MEDIA.w, MEDIA.h)
        if (gone) return
        setPixels(steps)
      }
      setQuestion(r.question)
      playClip(r.question.audioUrl)
      deadline = Date.now() + r.question.leftMs
      tick()
      timer = setInterval(tick, 100)
      setPhase('asking')
    } catch (e) {
      fail(e)
    }
  }

  async function answer(choice, after) {
    if (phase() !== 'asking') return
    const q = question()
    cancelRelease()
    clearInterval(timer)
    stopClip()
    setPicked(choice)
    setPhase('checking')
    try {
      const r = await source.answer(q, choice, after != null ? after : q.seconds * 1000 - timeLeft())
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

  // Los cuadros que aún tapan la imagen: al principio casi todos, al final ninguno.
  const hidden = () => Math.round(TILE_COUNT * Math.max(0, Math.min(1, left())) * 0.92)
  const spots = () => {
    const n = question() ? question().answers.length : 0
    return n === 2 ? [SPOTS[1], SPOTS[2]] : SPOTS.slice(0, n)
  }
  const press = (dir) => {
    if (phase() !== 'asking') return true
    const q = question()
    const choice = q.answers.length === 2 ? DUEL[dir] : CHOICE[dir]
    cancelRelease()
    held = dir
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
    if (r.lost) return fs.quizHubLost
    if (r.correct) return `${fs.quizRight}  +${fs.quizPoints(r.points)}`
    return picked() == null ? fs.quizTimeUp : fs.quizWrong
  }
  const hint = () => {
    if (phase() === 'asking') return releasePicks ? fs.quizKeysReleaseHint : fs.quizKeysHint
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
        <Show when={!question().photos.length && question().imageUrl} keyed>
          {(url) => <view x={MEDIA.x} y={MEDIA.y} width={MEDIA.w} height={MEDIA.h} borderRadius={12} src={url} textureOptions={{ resizeMode: { type: question().reveal ? 'cover' : 'contain' } }} />}
        </Show>
        <Show when={pixels() && phase() !== 'answered'}>
          <view x={MEDIA.x} y={MEDIA.y} width={MEDIA.w} height={MEDIA.h} borderRadius={12} src={pixels()[pixelStep(left())]} />
        </Show>
        <Show when={question().reveal && !pixels() && question().imageUrl && !question().photos.length && phase() !== 'answered'}>
          <For each={tileOrder(question().id)}>
            {(tile, i) => (
              <view
                x={MEDIA.x + (tile % TILE_COLS) * (MEDIA.w / TILE_COLS)}
                y={MEDIA.y + Math.floor(tile / TILE_COLS) * (MEDIA.h / TILE_ROWS)}
                width={MEDIA.w / TILE_COLS + 1}
                height={MEDIA.h / TILE_ROWS + 1}
                color={theme().surface}
                alpha={i() < hidden() ? 1 : 0}
              />
            )}
          </For>
        </Show>
        <For each={question().photos}>
          {(url, i) => {
            const two = () => question().photos.length > 1
            const w = () => (two() ? (MEDIA.w - 10) / 2 : MEDIA.w)
            return <view x={MEDIA.x + i() * (w() + 10)} y={MEDIA.y} width={w()} height={MEDIA.h} borderRadius={12} src={url} textureOptions={{ resizeMode: { type: 'cover' } }} />
          }}
        </For>
        <For each={question().answers}>
          {(text, i) => {
            const spot = () => spots()[i()] || SPOTS[0]
            const photo = () => question().answerImages[i()] || ''
            const textW = () => (photo() ? BOX_W - 120 : BOX_W - 40)
            return (
              <view x={spot().x} y={spot().y} width={BOX_W} height={BOX_H}>
                <view width={BOX_W} height={BOX_H} borderRadius={14} color={boxColor(i())} />
                <Show when={photo()}>
                  <view x={8} y={8} width={BOX_H - 16} height={BOX_H - 16} borderRadius={10} src={photo()} textureOptions={{ resizeMode: { type: 'cover' } }} />
                </Show>
                <text fontFamily={fontFor(text, 'medium')} fontSize={30} x={photo() ? BOX_H + (BOX_W - BOX_H) / 2 : BOX_W / 2} y={BOX_H / 2} mountX={0.5} mountY={0.5} maxWidth={textW()} maxLines={2} lineHeight={36} textAlign="center" contain="width" width={textW()} color={boxInk(i())}>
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
