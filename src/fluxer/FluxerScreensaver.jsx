// FluxerPlayer: los salvapantallas propios: un reloj digital que se mueve despacio y un vídeo en bucle.
// `visible` manda el fundido, como en el de Moonfin. `onVideo(si)` avisa de que se ve el vídeo, que
// va por debajo de la app.
import { Index, Show, createEffect, createSignal, on, onCleanup, onMount } from 'solid-js'
import * as settings from '../state/settings.js'
import { shiftedNow } from '../utils/clock.js'
import { claimSharedVideo, releaseSharedVideo } from '../utils/sharedVideoOwner.js'
import { resetVideoBox } from '../utils/videoCover.js'
import { saverVideo } from './fluxerSaver.js'

const FADE = { duration: 1000, easing: 'ease-in-out' }
const MARGIN = 20
const PXS = 30 * 0.35
const FONT = 178
const DIGIT = 165
const COLON = 81
const HALF = 161
const RETRY_MS = 10000
const STALL_MS = 40000

const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0')
const clockColor = (dim) => {
  const k = 0.75 - (Math.max(0, Math.min(90, dim)) / 90) * 0.57
  return `#${hex2(0x7b * k)}${hex2(0x6b * k)}${hex2(0xff * k)}ff`
}

function Clock(props) {
  const s = settings.all()
  const half = s.clockDisplay === '12-hour'
  const width = DIGIT * 6 + COLON * 2 + (half ? HALF : 0)
  const height = 214
  const read = () => {
    const now = shiftedNow(s.timeOffsetHours)
    const two = (n) => String(n).padStart(2, '0')
    const hours = now.getHours()
    return { text: `${half ? String(hours % 12 || 12).padStart(2) : two(hours)}:${two(now.getMinutes())}:${two(now.getSeconds())}`, half: hours < 12 ? 'AM' : 'PM' }
  }
  const [time, setTime] = createSignal(read())
  let mover
  let tick = null
  let next = null
  const second = () => {
    setTime(read())
    tick = setTimeout(second, 1000 - (Date.now() % 1000))
  }
  onMount(() => {
    second()
    const maxX = 1920 - width - MARGIN
    const maxY = 1080 - height - MARGIN
    let x = MARGIN + Math.random() * (maxX - MARGIN)
    let y = MARGIN + Math.random() * (maxY - MARGIN)
    let dx = Math.random() > 0.5 ? 1 : -1
    let dy = Math.random() > 0.5 ? 1 : -1
    mover.x = Math.round(x)
    mover.y = Math.round(y)
    const leg = () => {
      const toX = dx > 0 ? maxX - x : x - MARGIN
      const toY = dy > 0 ? maxY - y : y - MARGIN
      const dist = Math.max(1, Math.min(toX, toY))
      x += dx * dist
      y += dy * dist
      const ms = Math.round((dist / PXS) * 1000)
      mover.animate({ x, y }, { duration: ms, easing: 'linear' }).start()
      if (toX <= toY) dx = -dx
      if (toY <= toX) dy = -dy
      next = setTimeout(leg, ms)
    }
    next = setTimeout(leg, 50)
  })
  onCleanup(() => {
    clearTimeout(tick)
    clearTimeout(next)
  })
  // Cada carácter en un hueco fijo, para que la hora no baile. El cero de esta letra va tachado; la O, no.
  const at = (i) => i * DIGIT - Math.floor(i / 3) * (DIGIT - COLON)
  return (
    <view ref={mover} width={width} height={height}>
      <Index each={time().text.split('')}>
        {(char, i) => (
          <text x={at(i) + (char() === ':' ? COLON : DIGIT) / 2} mountX={0.5} fontFamily="neon-display-bold" fontSize={FONT} lineHeight={height} color={clockColor(props.dim)}>
            {char() === '0' ? 'O' : char()}
          </text>
        )}
      </Index>
      <Show when={half}>
        <text x={DIGIT * 6 + COLON * 2 + HALF / 2} y={72} mountX={0.5} fontFamily="neon-display-bold" fontSize={71} lineHeight={86} color={clockColor(props.dim)}>
          {time().half}
        </text>
      </Show>
    </view>
  )
}

export default function FluxerScreensaver(props) {
  const raw = Number(settings.get('screensaverDimmingLevel'))
  const dim = Math.max(0, Math.min(90, isFinite(raw) ? raw : 50))
  const [shown, setShown] = createSignal(false)
  const [playing, setPlaying] = createSignal(false)
  let gone = false
  let v = null
  let detach = null
  let timer = null
  let turn = 0

  const letGo = () => {
    turn++
    clearTimeout(timer)
    if (v) v.onplaying = v.ontimeupdate = v.onended = v.onerror = null
    if (detach) detach()
    detach = null
  }
  const again = (ms) => {
    clearTimeout(timer)
    timer = setTimeout(open, ms)
  }
  // También al acabar: los enlaces de YouTube caducan, así que cada vuelta pide uno nuevo.
  const open = async (source) => {
    const video = saverVideo()
    if (gone || !video) return
    letGo()
    const mine = turn
    const sources = await import('../ui/components/home/trailerSources.js')
    const s = await sources.stream(source || { videoId: video.id }, 'Screensaver', false).catch(() => null)
    if (gone || mine !== turn) return
    if (!s) return again(RETRY_MS)
    v = sources.video()
    resetVideoBox(v)
    v.muted = false
    v.volume = 1
    let failed = false
    const fail = () => {
      if (failed || gone || mine !== turn) return
      failed = true
      if (s.fallback) open(s.fallback)
      else again(RETRY_MS)
    }
    v.onplaying = () => {
      setPlaying(true)
      if (props.onVideo) props.onVideo(true)
    }
    v.ontimeupdate = () => again(STALL_MS)
    v.onended = () => again(500)
    v.onerror = fail
    detach = sources.attach(v, s, 0, fail)
    again(STALL_MS)
    const p = v.play()
    if (p && p.catch) p.catch(() => {})
  }
  const stop = () => {
    if (gone) return
    gone = true
    const mine = v
    letGo()
    if (props.onVideo) props.onVideo(false)
    if (mine) {
      mine.pause()
      mine.removeAttribute('src')
      mine.load()
    }
    releaseSharedVideo('fluxerSaver')
  }
  onMount(() => {
    if (props.style !== 'videos') return
    // Otro que pida el vídeo se lo lleva.
    claimSharedVideo('fluxerSaver', () => {
      gone = true
      letGo()
      if (props.onVideo) props.onVideo(false)
    })
    open()
  })
  onCleanup(() => props.style === 'videos' && stop())
  createEffect(
    on(
      () => props.visible,
      (on) => {
        if (on) requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
        else if (props.style === 'videos') {
          setPlaying(false)
          stop()
        }
      },
    ),
  )
  return (
    <view width={1920} height={1080} alpha={props.visible && shown() ? 1 : 0} transition={{ alpha: FADE }}>
      <view width={1920} height={1080} color="#000000ff" alpha={playing() ? dim / 100 : 1} transition={{ alpha: FADE }} />
      <view>
        <Show when={props.style === 'digitalClock'}>
          <Clock dim={dim} />
        </Show>
      </view>
    </view>
  )
}
