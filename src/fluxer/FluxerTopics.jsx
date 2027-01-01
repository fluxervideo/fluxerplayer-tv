// FluxerPlayer: «Temáticas» del menú. Arriba el grupo elegido, debajo los grupos, sus subgrupos, sus años si va
// por años, y los títulos.
import { For, Index, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js'
import Grid from '../ui/components/Grid.jsx'
import Spinner from '../ui/components/Spinner.jsx'
import LibraryTile from '../ui/components/library/LibraryTile.jsx'
import { slideMs } from '../ui/components/library/motion.js'
import { fitText, fontsReady, textWidth } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { focusNav, focusSideNav } from '../app/focus.js'
import { routeForItem } from '../state/libraryRoutes.js'
import { hubTitles } from './fluxerRows.js'
import { loadTopics, topicTitles } from './fluxerTopics.js'
import { TILE, itemImage, tileCard, tileOpts } from './fluxerTiles.js'
import { useTrouble } from './fluxerTrouble.js'
import { fs } from './fluxerStrings.js'

const CLEAR = '#00000000'
const COVER = { resizeMode: { type: 'cover' } }
const SIDE = 100
const HERO_H = 393
const HERO_X = 653
const CARD_W = 300
const CARD_H = 169
const CARD_GAP = 21
const CARDS_Y = HERO_H + 18
const CHIP_H = 66
const CHIP_GAP = 15
const CHIPS_Y = CARDS_Y + CARD_H + 33
const YEAR_H = 52
const YEARS_Y = CHIPS_Y + CHIP_H + 14
// Debajo de los subgrupos, o de los años si los hay.
const gridTop = (years) => (years ? YEARS_Y + YEAR_H : CHIPS_Y + CHIP_H) + 24
// En los títulos, la página sube y arriba quedan los subgrupos.
const LIFT = CHIPS_Y - 30
const viewHeight = (years) => 1080 - gridTop(years) + LIFT
// Los títulos se piden al servidor de tantos en tantos.
const BATCH = 60
// Pasando con el mando, lo que se espera antes de pedirlos.
const SETTLE_MS = 350

// Lo que se desliza una fila para que lo elegido quede en el centro.
const centered = (x, w, total) => Math.max(0, Math.min(x + w / 2 - (1920 - SIDE * 2) / 2, total - (1920 - SIDE * 2)))

export default function FluxerTopics(props) {
  const [topics, setTopics] = createSignal(null)
  const [loading, setLoading] = createSignal(true)
  const [topicAt, setTopicAt] = createSignal(0)
  const [subAt, setSubAt] = createSignal(0)
  const [yearAt, setYearAt] = createSignal(0)
  const [zone, setZone] = createSignal('topics')
  const [focused, setFocused] = createSignal(false)
  // Del subgrupo elegido: {cards, pending, failed}, o null mientras se lee.
  const [shown, setShown] = createSignal(null)
  const cache = {}
  // Lo que dio el Hub de cada subgrupo (con todos sus años).
  const hub = {}
  let strip = null
  let grid = null
  let wait = null
  let request = 0
  onCleanup(() => {
    request = -1
    clearTimeout(wait)
  })

  const topic = () => (topics() || [])[topicAt()] || null
  const subs = () => (topic() ? topic().subtopics : [])
  const sub = () => subs()[subAt()] || null
  const years = () => (sub() && sub().years) || []
  // El año elegido, si el subgrupo va por años.
  const edition = () => (years().length ? years()[Math.min(yearAt(), years().length - 1)] : null)
  const keyOf = () => (edition() == null ? sub().path : `${sub().path}@${edition()}`)
  const GRID_Y = () => gridTop(years().length > 0)
  const VIEW_H = () => viewHeight(years().length > 0)
  const cards = () => (shown() && shown().cards) || []

  // Los siguientes que se pueden ver, si queda alguno.
  const take = async (had) => {
    let { cards: list, pending } = had
    const before = list.length
    while (pending.length && list.length === before) {
      const items = await hubTitles(pending.slice(0, BATCH))
      pending = pending.slice(BATCH)
      list = list.concat(items.map((it, i) => tileCard(it, before + i, { subtitle: it.ProductionYear ? String(it.ProductionYear) : '', badges: true })))
    }
    return { ...had, cards: list, pending }
  }
  const load = async () => {
    clearTimeout(wait)
    const s = sub()
    if (!s || request < 0) return
    const mine = ++request
    const year = edition()
    const key = keyOf()
    let next
    try {
      const titles = hub[s.path] || (await topicTitles(s))
      if (titles) hub[s.path] = titles
      if (mine !== request) return
      const mineOnly = titles && (year == null ? titles : titles.filter((t) => Number(t.edition) === year))
      next = titles ? await take({ cards: [], pending: mineOnly }) : { cards: [], pending: [], failed: true }
    } catch (e) {
      next = { cards: [], pending: [], failed: true }
    }
    if (!next.failed) cache[key] = next
    if (mine === request) setShown(next)
  }
  let more = false
  const loadMore = async () => {
    const had = shown()
    const key = keyOf()
    if (more || !had || !had.pending.length) return
    more = true
    // Si falla, se vuelve a intentar al seguir bajando.
    const next = await take(had).catch(() => null)
    more = false
    if (!next || request < 0) return
    cache[key] = next
    if (shown() === had) setShown(next)
  }
  const pick = () => {
    clearTimeout(wait)
    if (request >= 0) request++
    const had = cache[keyOf()] || null
    if (grid) grid.reset()
    setShown(had)
    if (!had) wait = setTimeout(load, SETTLE_MS)
  }
  const loadAll = async () => {
    setLoading(true)
    const list = await loadTopics()
    if (request < 0) return
    // Desde un botón del Inicio se entra ya en la suya.
    const at = props.topic ? (list || []).findIndex((t) => t.id === props.topic) : -1
    if (at > 0) setTopicAt(at)
    setTopics(list)
    setLoading(false)
    load()
  }
  const trouble = useTrouble(() => !loading() && !topics(), () => loadAll(), () => fs.topicsLoadFailed)
  onMount(async () => {
    await fontsReady()
    loadAll()
  })

  const focusZone = () => {
    if (zone() === 'grid' && grid && cards().length) grid.setFocus()
    else if (strip) strip.setFocus()
  }
  const go = (to) => {
    setZone(to)
    focusZone()
  }
  const toGrid = () => {
    if (cards().length) go('grid')
    else if (shown() && shown().failed) {
      setShown(null)
      load()
    }
  }
  const chooseTopic = (i) => {
    if (i < 0 || i >= topics().length) return
    if (i === topicAt()) return
    setTopicAt(i)
    setSubAt(0)
    setYearAt(0)
    pick()
  }
  const chooseSub = (i) => {
    if (i < 0 || i >= subs().length || i === subAt()) return
    setSubAt(i)
    setYearAt(0)
    pick()
  }
  const chooseYear = (i) => {
    if (i < 0 || i >= years().length || i === yearAt()) return
    setYearAt(i)
    pick()
  }
  const step = (by) => {
    if (zone() === 'grid' || !topic()) {
      if (by < 0) focusSideNav()
      return true
    }
    const at = zone() === 'topics' ? topicAt() : zone() === 'years' ? yearAt() : subAt()
    if (by < 0 && at === 0) focusSideNav()
    else if (zone() === 'topics') chooseTopic(at + by)
    else if (zone() === 'years') chooseYear(at + by)
    else chooseSub(at + by)
    return true
  }

  const hero = createMemo(() => {
    if (!topic()) return ''
    if (topic().heroImage) return topic().heroImage
    const first = cards()[0] && cards()[0].raw
    const tags = first && first.BackdropImageTags
    return tags && tags.length ? itemImage(first, 'Backdrop', tags[0], { maxWidth: 1280, quality: 85 }) : ''
  })
  const chips = createMemo(() => {
    let x = 0
    return subs().map((s) => {
      const w = Math.ceil(textWidth(s.name, 24, 'medium')) + 92
      const chip = { ...s, x, w, font: fontFor(s.name, 'medium') }
      x += w + CHIP_GAP
      return chip
    })
  })
  const topicsX = () => centered(topicAt() * (CARD_W + CARD_GAP), CARD_W, (topics() || []).length * (CARD_W + CARD_GAP) - CARD_GAP)
  const yearChips = createMemo(() => {
    let x = 0
    return years().map((y) => {
      const label = String(y)
      const w = Math.ceil(textWidth(label, 22, 'medium')) + 48
      const chip = { label, x, w }
      x += w + CHIP_GAP
      return chip
    })
  })
  const yearsX = () => {
    const list = yearChips()
    const last = list[list.length - 1]
    const c = list[yearAt()]
    return c ? centered(c.x, c.w, last.x + last.w) : 0
  }
  const chipsX = () => {
    const last = chips()[chips().length - 1]
    const c = chips()[subAt()]
    return c ? centered(c.x, c.w, last.x + last.w) : 0
  }
  const bg = (a) => theme().background.slice(0, 7) + a
  const at = (z) => zone() === z && focused()
  const SLIDE = { x: { duration: 200, easing: 'ease-out' } }
  const message = () => {
    if (loading()) return ''
    if (!topics()) return trouble()
    if (!topics().length) return fs.noTopics
    return ''
  }
  const titlesMessage = () => (topic() && shown() && !cards().length ? (shown().failed ? fs.topicTitlesFailed : fs.noTopicTitles) : '')

  return (
    <view
      width={1920}
      height={1080}
      forwardFocus={() => {
        focusZone()
        return true
      }}
      onLeft={() => step(-1)}
      onRight={() => step(1)}
      onUp={() => {
        if (zone() === 'grid') go(years().length ? 'years' : 'subtopics')
        else if (zone() === 'years') go('subtopics')
        else if (zone() === 'subtopics') go('topics')
        else focusNav()
        return true
      }}
      onDown={() => {
        if (!topic()) return true
        if (zone() === 'topics') go('subtopics')
        else if (zone() === 'subtopics' && years().length) go('years')
        else if (zone() === 'subtopics' || zone() === 'years') toGrid()
        return true
      }}
      onEnter={() => {
        if (!topic()) {
          if (!loading()) loadAll()
        } else if (zone() === 'topics') go('subtopics')
        else if (zone() === 'subtopics' && years().length) go('years')
        else toGrid()
        return true
      }}
      onBack={() => {
        if (zone() === 'grid') go(years().length ? 'years' : 'subtopics')
        else router.back()
        return true
      }}
    >
      <view ref={(n) => (strip = n)} width={1} height={1} autofocus onFocusChanged={setFocused} />
      <view width={1920} height={1080} color={theme().background} />
      <view y={zone() === 'grid' ? -LIFT : 0} width={1920} height={1080 + LIFT} transition={tx({ y: { duration: 220, easing: 'ease-out' } })}>
        <view x={HERO_X} width={1920 - HERO_X} height={HERO_H}>
          <Show when={hero()} keyed>
            {(url) => <view width={1920 - HERO_X} height={HERO_H} src={url} textureOptions={COVER} />}
          </Show>
        </view>
        <view x={HERO_X - 1} width={760} height={HERO_H} colorLeft={bg('ff')} colorRight={bg('00')} />
        <view x={HERO_X - 1} width={1921 - HERO_X} height={120} colorTop={bg('80')} colorBottom={bg('00')} />
        <view x={HERO_X - 1} y={HERO_H - 235} width={1921 - HERO_X} height={236} colorTop={bg('00')} colorBottom={bg('ff')} />
        <view>
          <Show when={topic()}>
            <text fontFamily={fontFor(topic().title, 'bold')} fontSize={57} x={SIDE} y={HERO_H - (topic().description ? 160 : 90)} lineHeight={66} maxWidth={960} maxLines={1} color={theme().onSurface}>
              {topic().title || ' '}
            </text>
            <text fontFamily={fontFor(topic().description)} fontSize={25} x={SIDE} y={HERO_H - 84} lineHeight={34} maxWidth={960} maxLines={2} color={theme().os(0.82)}>
              {topic().description || ' '}
            </text>
          </Show>
        </view>
        <view x={SIDE - topicsX()} y={CARDS_Y} width={(CARD_W + CARD_GAP) * 100} height={CARD_H} transition={tx(SLIDE)}>
          <For each={topics() || []}>
            {(t, i) => {
              const on = () => topicAt() === i()
              const hot = () => on() && at('topics')
              const name = fitText(t.name, 26, 'bold', CARD_W - 36)
              return (
                <view
                  x={i() * (CARD_W + CARD_GAP)}
                  width={CARD_W}
                  height={CARD_H}
                  pivot={0.5}
                  scale={hot() ? 1.06 : 1}
                  alpha={on() || zone() === 'topics' ? 1 : 0.6}
                  transition={tx({ scale: { duration: 150 } })}
                  onPointerClick={() => {
                    go('topics')
                    chooseTopic(i())
                    return true
                  }}
                >
                  <view width={CARD_W} height={CARD_H} borderRadius={18} color={theme().background} />
                  <view width={CARD_W} height={CARD_H} borderRadius={18} colorTl={theme().accentA(0.45)} colorTr={theme().accentA(0.28)} colorBl={theme().accentA(0.28)} colorBr={theme().accentA(0.12)} />
                  <view>
                    <Show when={t.cardImage}>
                      <view width={CARD_W} height={CARD_H} borderRadius={18} src={t.cardImage} textureOptions={COVER} />
                    </Show>
                  </view>
                  <view y={CARD_H - 90} width={CARD_W} height={90} borderRadius={[0, 0, 18, 18]} colorTop="#00000000" colorBottom="#000000cc" />
                  <text fontFamily={fontFor(name, 'bold')} fontSize={26} x={18} y={CARD_H - 48} lineHeight={34} color="#ffffff">
                    {name || ' '}
                  </text>
                  <view width={CARD_W} height={CARD_H} borderRadius={18} color={CLEAR} border={{ width: 4, color: hot() ? hex(theme().focus) : on() ? hex(theme().accent) : 0 }} />
                </view>
              )
            }}
          </For>
        </view>
        <view x={SIDE - chipsX()} y={CHIPS_Y} width={10000} height={CHIP_H} transition={tx(SLIDE)}>
          <Index each={chips()}>
            {(c, i) => {
              const on = () => subAt() === i
              const ink = () => (on() ? theme().onAccent : theme().onSurface)
              return (
                <view
                  x={c().x}
                  width={c().w}
                  height={CHIP_H}
                  borderRadius={CHIP_H / 2}
                  color={on() ? theme().accent : theme().os(0.1)}
                  border={{ width: 4, color: on() && at('subtopics') ? hex(theme().onSurface) : 0 }}
                  onPointerClick={() => {
                    go('subtopics')
                    chooseSub(i)
                    return true
                  }}
                >
                  <view x={24} y={18} width={30} height={30} src={c().icon} color={ink()} />
                  <text fontFamily={c().font} fontSize={24} x={64} y={18} lineHeight={30} color={ink()}>
                    {c().name || ' '}
                  </text>
                </view>
              )
            }}
          </Index>
        </view>
        <view x={SIDE - yearsX()} y={YEARS_Y} width={10000} height={YEAR_H} alpha={years().length ? 1 : 0} transition={tx(SLIDE)}>
          <Index each={yearChips()}>
            {(c, i) => {
              const on = () => yearAt() === i
              return (
                <view
                  x={c().x}
                  width={c().w}
                  height={YEAR_H}
                  borderRadius={YEAR_H / 2}
                  color={on() ? theme().accent : theme().os(0.1)}
                  border={{ width: 4, color: on() && at('years') ? hex(theme().onSurface) : 0 }}
                  onPointerClick={() => {
                    go('years')
                    chooseYear(i)
                    return true
                  }}
                >
                  <text fontFamily={uiFont('medium')} fontSize={22} x={24} y={14} lineHeight={26} color={on() ? theme().onAccent : theme().onSurface}>
                    {c().label}
                  </text>
                </view>
              )
            }}
          </Index>
        </view>
        <view x={80} y={GRID_Y()} width={1840} height={VIEW_H()} clipping>
          <Show when={cards().length}>
            <Grid
              ref={(n) => (grid = n)}
              x={10}
              items={cards()}
              tile={LibraryTile}
              cols={TILE.cols}
              tileW={TILE.w}
              tileH={TILE.h}
              gap={TILE.gap}
              viewH={VIEW_H()}
              opts={tileOpts()}
              slideMs={slideMs(200)}
              onGridEnd={loadMore}
              onGridSelect={(card) => {
                const [path, data] = routeForItem(card.raw)
                router.to(path, data)
              }}
            />
          </Show>
        </view>
        <view>
          <Show when={topic() && !shown()}>
            <Spinner x={928} y={GRID_Y() + 120} size={64} />
          </Show>
        </view>
        <view>
          <Show when={titlesMessage()}>
            <text fontFamily={uiFont()} fontSize={26} x={960} y={GRID_Y() + 120} mountX={0.5} color={theme().os(0.75)}>
              {titlesMessage()}
            </text>
          </Show>
        </view>
      </view>
      <view>
        <Show when={loading()}>
          <Spinner x={928} y={508} size={64} />
        </Show>
      </view>
      <view>
        <Show when={message()}>
          <text fontFamily={uiFont()} fontSize={28} x={960} y={490} mountX={0.5} color={theme().onSurface}>
            {message()}
          </text>
          <view x={860} y={550} width={200} height={68} borderRadius={14} color={theme().accent}>
            <text fontFamily={uiFont('bold')} fontSize={24} x={100} y={21} mountX={0.5} lineHeight={28} color={theme().onAccent}>
              {fs.retry}
            </text>
          </view>
        </Show>
      </view>
    </view>
  )
}
