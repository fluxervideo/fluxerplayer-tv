// FluxerPlayer: la página de una saga. A la izquierda la saga y la película
// elegida sobre su fondo; a la derecha sus películas en orden. Si la saga tiene
// portada se entra con ella de fondo, sin ninguna elegida. La de un universo
// (`universe` y `name`) puede llevar también series.
import { For, Index, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, untrack } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fitText, fontsReady, textWidth } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { toast } from '../state/store.js'
import { playThemeUrl, releaseThemeMusic } from '../state/themeMusic.js'
import { detailsData } from '../state/libraryRoutes.js'
import { getServerUrl } from '../services/jellyfinApi.js'
import { getImageUrl } from '../utils/helpers.js'
import { fluxerShow } from './fluxerCards.js'
import { isSeries, loadSagaById, loadSagas, nextPart, partMessage, partNote, partProgress, partWatched, requestPart, sagaCover } from './fluxerSagas.js'
import { usePosterBand } from './FluxerBand.jsx'
import FluxerCatalan from './FluxerCatalan.jsx'
import { playKey } from './fluxerPlayKey.js'
import { useTrouble } from './fluxerTrouble.js'
import { sagaHold } from './fluxerHold.js'
import { openItemMenu } from '../ui/components/modals/ItemMenuHost.jsx'
import { fs } from './fluxerStrings.js'

const CLEAR = '#00000000'
const COVER = { resizeMode: { type: 'cover' } }
const PANEL_X = 1020
const PANEL_W = 900
const ROW_H = 168
const LEFT = 110
const SIDE_W = 840
const BTN_H = 68

const image = (item, type, tag, o) => getImageUrl(item._serverUrl || getServerUrl(), item.Id, type, { ...o, tag })
const backdropOf = (part) => {
  const tags = part && part.item && part.item.BackdropImageTags
  return tags && tags.length ? image(part.item, 'Backdrop', tags[0], { maxWidth: 1280, quality: 85 }) : ''
}
const posterOf = (part) => {
  const tag = part.item && part.item.ImageTags && part.item.ImageTags.Primary
  return tag ? image(part.item, 'Primary', tag, { maxHeight: 300, quality: 85 }) : part.poster_url || ''
}
const metaOf = (part) => {
  const min = part.item ? Math.round((part.item.RunTimeTicks || 0) / 600000000) : 0
  const rating = part.item && part.item.CommunityRating
  return [
    part.year && String(part.year),
    min > 0 && (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`),
    rating > 0 && `${rating.toFixed(1).replace('.', ',')}/10`,
  ].filter(Boolean).join('  ·  ')
}

export default function FluxerSaga(props) {
  const [data, setData] = createSignal(null)
  const [loading, setLoading] = createSignal(true)
  const [sagaId, setSagaId] = createSignal(String(props.sagaId))
  const [cover, setCover] = createSignal('')
  const [onCover, setOnCover] = createSignal(false)
  const [index, setIndex] = createSignal(0)
  const [zone, setZone] = createSignal('list')
  const [button, setButton] = createSignal(0)
  const [backdrop, setBackdrop] = createSignal('')
  const [focused, setFocused] = createSignal(false)
  const musicOwner = {}
  let gone = false
  let wait = null
  onCleanup(() => {
    gone = true
    clearTimeout(wait)
    releaseThemeMusic(musicOwner)
  })

  const saga = createMemo(() => {
    const d = data()
    return d && (d.sagas.find((s) => String(s.id) === sagaId()) || d.sagas[0] || null)
  })
  // La suya o, dentro de un universo, la de él.
  const music = createMemo(() => (saga() && saga().music) || props.music || '')
  createEffect(() => {
    const url = props.page.active() && music()
    untrack(() => (url ? playThemeUrl(musicOwner, url) : releaseThemeMusic(musicOwner)))
  })
  const parts = () => (saga() ? saga().parts : [])
  const part = () => parts()[index()] || null
  const others = () => (data() ? data().sagas.filter((s) => s !== saga()) : [])

  // Pasando rápido no se carga el fondo de cada una.
  const showBackdrop = (now) => {
    clearTimeout(wait)
    const url = backdropOf(part())
    if (now) setBackdrop(url)
    else wait = setTimeout(() => setBackdrop(url), 220)
  }
  const start = () => {
    setIndex(nextPart(parts()))
    setOnCover(!!cover())
    setZone(cover() ? 'button' : 'list')
    setButton(0)
    setBackdrop('')
    showBackdrop(true)
  }
  const load = async (first) => {
    const [loaded, poster] = await Promise.all([
      (props.tmdbId ? loadSagas(props.tmdbId, !first) : loadSagaById(props.sagaId)).catch(() => null),
      first ? sagaCover(sagaId()) : cover(),
    ])
    if (gone) return
    if (loaded && loaded.sagas.length) {
      if (props.universe && props.name) loaded.sagas[0].name = props.name
      setData(loaded)
      if (first) {
        // De w500 a w780: aquí se ve grande.
        setCover(poster.replace('image.tmdb.org/t/p/w500/', 'image.tmdb.org/t/p/w780/'))
        start()
      }
    }
    setLoading(false)
  }
  onMount(async () => {
    await fontsReady()
    load(true)
  })
  const trouble = useTrouble(() => !loading() && !saga(), () => load(true), () => fs.sagaLoadFailed)
  // Al volver, lo que haya visto.
  createEffect(on(props.page.active, (active) => active && data() && load(false), { defer: true }))

  const select = (i) => {
    if (i < 0 || i >= parts().length) return
    setOnCover(false)
    setZone('list')
    setIndex(i)
    showBackdrop()
  }
  const ask = (p) => {
    const left = data().left
    const can = p.status === 'missing' && left > 0
    fluxerShow({
      kind: 'card',
      title: p.year ? `${p.title} (${p.year})` : p.title,
      text: [partMessage(p, left), p.overview && fitText(p.overview, 23, 'regular', 2600)].filter(Boolean).join('\n\n'),
      buttons: can
        ? [{ id: 'cancel', label: fs.back }, { id: 'request', label: isSeries(p) ? fs.sagaRequestSeries : fs.sagaRequest, primary: true }]
        : [{ id: 'cancel', label: fs.back, primary: true }],
      onAnswer: async (id) => {
        if (id !== 'request') return
        try {
          const now = await requestPart(p.tmdb_id, isSeries(p))
          toast(now === null ? fs.sagaRequestSent : `${fs.sagaRequestSent} ${fs.sagaRequestsLeft(now)}`)
          load(false)
        } catch (e) {
          toast((e.status === 422 && e.data && e.data.message) || fs.sagaRequestFailed)
        }
      },
    })
  }
  const open = (p, play) => {
    if (!p) return
    if (!p.item) return ask(p)
    router.to(`/details/${p.item.Id}`, { ...detailsData(p.item), card: p.item, ...(props.detailStyle ? { detailStyle: props.detailStyle } : {}), ...(play && !isSeries(p) ? { autoPlay: true } : {}) })
  }
  let menued = false
  const hold = sagaHold({
    at: () => (saga() && zone() === 'list' && part() && part().item ? part() : null),
    press: () => open(part(), false),
    menu: (p, held) => (menued = openItemMenu(p.item, { held })),
  })
  const play = () => playKey(part() && part().item)
  const nextSaga = () => {
    const all = data().sagas
    const next = all[(all.indexOf(saga()) + 1) % all.length]
    setSagaId(String(next.id))
    setCover('')
    start()
    setZone('button')
    sagaCover(next.id).then((poster) => {
      if (gone || !poster || sagaId() !== String(next.id)) return
      setCover(poster.replace('image.tmdb.org/t/p/w500/', 'image.tmdb.org/t/p/w780/'))
      if (zone() === 'button') setOnCover(true)
    })
  }

  const buttons = createMemo(() => {
    const p = part()
    if (!p) return []
    const label = p.item ? (isSeries(p) ? fs.sagaEpisodes : partProgress(p) > 0 ? fs.sagaResume : fs.sagaPlay) : p.status === 'missing' ? (isSeries(p) ? fs.sagaRequestSeries : fs.sagaRequest) : fs.sagaMoreInfo
    const list = [{ label: onCover() ? `${label}: ${p.title}` : label, run: () => open(p, true) }]
    if (others().length) {
      const all = data().sagas
      list.push({ label: fs.sagaOther(all[(all.indexOf(saga()) + 1) % all.length].name), run: nextSaga })
    }
    return list.map((b) => {
      const text = fitText(b.label, 24, 'bold', SIDE_W - 60)
      return { ...b, text, w: Math.ceil(textWidth(text, 24, 'bold')) + 60 }
    })
  })
  const overview = () => (part() && ((part().item && part().item.Overview) || part().overview)) || ''
  const summary = () => {
    const have = parts().filter((p) => p.item).length
    const seen = parts().filter(partWatched).length
    const count = parts().some(isSeries) ? [fs.sagaTitles, fs.sagaTitlesCount] : [fs.sagaMovies, fs.sagaMoviesCount]
    return [have === parts().length ? count[0](have) : count[1](have, parts().length), seen > 0 && fs.sagaWatched(seen)].filter(Boolean).join('  ·  ')
  }
  // Un tramo por película; con muchas, una sola barra.
  const bars = createMemo(() => {
    const all = parts()
    if (all.length > 24) return [{ x: 0, w: 640, on: all.filter(partWatched).length / all.length, base: 0.28 }]
    const w = (640 - 6 * (all.length - 1)) / Math.max(1, all.length)
    return all.map((p, i) => ({ x: i * (w + 6), w, on: partWatched(p) ? 1 : partProgress(p), base: p.item ? 0.32 : 0.12 }))
  })

  // La elegida, en el centro; solo se dibujan las de alrededor.
  const listY = () => {
    const total = parts().length * ROW_H
    if (total <= 1080 - 60) return (1080 - total) / 2
    return -Math.max(-30, Math.min(total - 1080 + 30, index() * ROW_H - (1080 - ROW_H) / 2))
  }
  const around = createMemo(() => {
    const out = []
    for (let i = Math.max(0, index() - 7); i <= Math.min(parts().length - 1, index() + 7); i++) out.push(i)
    return out
  })

  const Row = (p) => {
    const it = () => parts()[p.i] || {}
    const on = () => !onCover() && index() === p.i
    const hot = () => on() && zone() === 'list' && focused()
    const seen = () => partWatched(it())
    const link = (i) => (parts()[i] && partWatched(parts()[i]) ? theme().accent : theme().os(0.2))
    const ink = () => theme().os(it().item ? 1 : 0.55)
    const title = () => fitText(it().title || '', 28, 'bold', 560)
    const info = usePosterBand(() => it().item)
    return (
      <view y={p.i * ROW_H} width={PANEL_W} height={ROW_H}>
        <view
          x={24}
          y={4}
          width={PANEL_W - 60}
          height={ROW_H - 8}
          borderRadius={18}
          color={on() ? theme().accentA(hot() ? 0.22 : 0.1) : CLEAR}
          border={{ width: 4, color: hot() ? hex(theme().focus) : 0 }}
          onPointerOver={() => select(p.i)}
          onPointerClick={() => open(it(), false) || true}
        />
        <view x={68} width={3} height={58} color={p.i > 0 ? link(p.i - 1) : CLEAR} />
        <view x={68} y={110} width={3} height={58} color={p.i < parts().length - 1 ? link(p.i) : CLEAR} />
        <view
          x={44}
          y={59}
          width={50}
          height={50}
          borderRadius={25}
          color={seen() ? theme().accent : CLEAR}
          border={{ width: 3, color: hex(seen() || partProgress(it()) > 0 ? theme().accent : theme().os(it().item ? 0.5 : 0.2)) }}
        />
        <view>
        <Show
          when={seen()}
          fallback={
            <text fontFamily={uiFont('bold')} fontSize={22} x={69} y={71} mountX={0.5} lineHeight={26} color={ink()}>
              {String(p.i + 1)}
            </text>
          }
        >
          <view x={54} y={69} width={30} height={30} src="icons/checkRounded.webp" color={theme().onAccent} />
        </Show>
        </view>
        <view x={118} y={14} width={93} height={140} borderRadius={8} color={theme().os(0.08)} />
        <view>
        <Show when={it().item !== undefined && posterOf(it())} keyed>
          {(url) => <view x={118} y={14} width={93} height={140} borderRadius={8} src={url} textureOptions={COVER} alpha={it().item ? 1 : 0.4} />}
        </Show>
        </view>
        <view>
        <Show when={partProgress(it()) > 0}>
          <view x={118} y={147} width={93} height={7} color="#0000008a" />
          <view x={118} y={147} width={93 * partProgress(it())} height={7} color={theme().accent} />
        </Show>
        </view>
        <view>
        <Show when={info() && info().catalan}>
          <FluxerCatalan x={124} y={20} h={22} />
        </Show>
        </view>
        <text fontFamily={fontFor(title(), 'bold')} fontSize={28} x={236} y={partNote(it()) ? 32 : 48} lineHeight={34} maxLines={1} color={ink()}>
          {title() || ' '}
        </text>
        <text fontFamily={fontFor(metaOf(it()))} fontSize={22} x={236} y={partNote(it()) ? 72 : 88} lineHeight={28} color={theme().os(0.65)}>
          {metaOf(it()) || ' '}
        </text>
        <text fontFamily={fontFor(partNote(it()))} fontSize={22} x={236} y={104} lineHeight={28} maxWidth={600} maxLines={1} color={theme().os(0.65)}>
          {partNote(it()) || ' '}
        </text>
      </view>
    )
  }

  const empty = () => !!saga() && !onCover() && !backdrop()
  const bg = (a) => theme().background.slice(0, 7) + a
  return (
    <view
      width={1920}
      height={1080}
      autofocus
      onFocusChanged={(has) => {
        setFocused(has)
        // Al cerrar el menú, puede haberla marcado como vista.
        if (has && menued) {
          menued = false
          load(false)
        }
      }}
      onCaptureEnter={hold.down}
      onCaptureEnterRelease={hold.up}
      onMenu={hold.menu}
      onPlay={play}
      onPlayPause={play}
      onUp={() => {
        if (zone() === 'button') {
          if (button() > 0) setButton(button() - 1)
        } else if (index() > 0) select(index() - 1)
        else if (cover()) {
          setIndex(nextPart(parts()))
          setOnCover(true)
          setZone('button')
          setButton(0)
        }
        return true
      }}
      onDown={() => {
        if (zone() === 'list') select(index() + 1)
        else if (button() < buttons().length - 1) setButton(button() + 1)
        else if (onCover()) select(index())
        return true
      }}
      onLeft={() => {
        if (parts().length) setZone('button')
        return true
      }}
      onRight={() => {
        if (zone() === 'button' && parts().length) select(index())
        return true
      }}
      onEnter={() => {
        if (!saga()) {
          if (!loading()) {
            setLoading(true)
            load(true)
          }
        } else if (zone() === 'list') open(part(), false)
        else if (buttons()[button()]) buttons()[button()].run()
        return true
      }}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view width={1920} height={1080} color={theme().background} />
      <view>
      <Show when={onCover() ? cover() : backdrop()} keyed>
        {(url) => <view width={PANEL_X} height={1080} src={url} textureOptions={COVER} />}
      </Show>
      </view>
      {/* Sin fondo propio (aún sin estrenar, por ejemplo), negro. */}
      <view width={PANEL_X} height={1080} color="#000000ff" alpha={empty() ? 1 : 0} />
      <view width={PANEL_X} height={540} alpha={empty() ? 0 : 1} colorTop={bg('d9')} colorBottom={bg(onCover() ? '30' : '80')} />
      <view y={540} width={PANEL_X} height={540} alpha={empty() ? 0 : 1} colorTop={bg(onCover() ? '30' : '80')} colorBottom={bg(onCover() ? 'b0' : 'f5')} />
      <view x={PANEL_X - 200} width={200} height={1080} colorLeft={bg('00')} colorRight={bg('ff')} />
      <view x={PANEL_X} width={PANEL_W} height={1080} color={theme().background} />
      <view x={PANEL_X} width={PANEL_W} height={1080} color={theme().os(0.05)} />

      <view>
      <Show when={saga()}>
        <text fontFamily={uiFont('bold')} fontSize={22} x={LEFT} y={110} lineHeight={28} letterSpacing={5} color={theme().accent}>
          {(props.universe || fs.saga).toUpperCase()}
        </text>
        <text fontFamily={fontFor(saga().name, 'bold')} fontSize={textWidth(saga().name, 54, 'bold') > SIDE_W ? 36 : 54} x={LEFT} y={142} lineHeight={62} maxWidth={SIDE_W} maxLines={1} color={theme().onSurface}>
          {saga().name || ' '}
        </text>
        <view x={LEFT} y={224}>
          <Index each={bars()}>
            {(b) => (
              <view x={b().x} width={b().w} height={9}>
                <view width={b().w} height={9} borderRadius={4} color={theme().os(b().base)} />
                <view width={Math.max(0.01, b().w * b().on)} height={9} borderRadius={4} color={b().on > 0 ? theme().accent : CLEAR} />
              </view>
            )}
          </Index>
        </view>
        <text fontFamily={uiFont()} fontSize={24} x={LEFT} y={250} lineHeight={30} color={theme().os(0.8)}>
          {summary()}
        </text>

        <view x={LEFT} y={1010 - buttons().length * (BTN_H + 16)}>
          <view>
          <Show when={!onCover() && part()}>
            <text fontFamily={fontFor(part().title, 'bold')} fontSize={40} y={-300} lineHeight={48} maxWidth={SIDE_W} maxLines={1} color={theme().onSurface}>
              {part().title || ' '}
            </text>
            <text fontFamily={fontFor(metaOf(part()) + partNote(part()), 'medium')} fontSize={24} y={-244} lineHeight={30} maxWidth={SIDE_W} maxLines={1} color={theme().os(0.8)}>
              {[metaOf(part()), partNote(part())].filter(Boolean).join('  ·  ') || ' '}
            </text>
            <text fontFamily={fontFor(overview())} fontSize={24} y={-198} lineHeight={34} maxWidth={SIDE_W} maxLines={5} color={theme().os(0.85)}>
              {overview() || ' '}
            </text>
          </Show>
          </view>
          <Index each={buttons()}>
            {(b, i) => {
              const on = () => zone() === 'button' && button() === i && focused()
              return (
                <view
                  y={i * (BTN_H + 16)}
                  width={b().w}
                  height={BTN_H}
                  borderRadius={14}
                  color={i === 0 ? theme().accent : theme().os(0.15)}
                  border={{ width: 4, color: on() ? hex(theme().onSurface) : 0 }}
                  onPointerOver={() => {
                    setZone('button')
                    setButton(i)
                  }}
                >
                  <text fontFamily={fontFor(b().text, 'bold')} fontSize={24} x={30} y={21} lineHeight={28} color={i === 0 ? theme().onAccent : theme().onSurface}>
                    {b().text}
                  </text>
                </view>
              )
            }}
          </Index>
        </view>

        <view x={PANEL_X} width={PANEL_W} height={1080} clipping>
          <view y={listY()} width={PANEL_W} height={Math.max(1, parts().length * ROW_H)} transition={tx({ y: { duration: 180, easing: 'ease-out' } })}>
            <For each={around()}>{(i) => <Row i={i} />}</For>
          </view>
        </view>
      </Show>
      </view>
      <view>
      <Show when={loading() && !saga()}>
        <Spinner x={928} y={508} size={64} />
      </Show>
      </view>
      <view>
      <Show when={!loading() && !saga()}>
        <text fontFamily={uiFont()} fontSize={28} x={960} y={490} mountX={0.5} color={theme().onSurface}>
          {trouble()}
        </text>
        <view x={860} y={550} width={200} height={BTN_H} borderRadius={14} color={theme().accent}>
          <text fontFamily={uiFont('bold')} fontSize={24} x={100} y={21} mountX={0.5} lineHeight={28} color={theme().onAccent}>
            {fs.retry}
          </text>
        </view>
      </Show>
      </view>
    </view>
  )
}
