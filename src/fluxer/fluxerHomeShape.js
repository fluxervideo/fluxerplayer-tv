// FluxerPlayer: cómo se reparten las filas propias del Inicio nuevo: las apaisadas (lo que se está viendo y lo
// recomendado) y las de botones. Las demás las reparte rowStack.js.
import { followsAll, rowTypeId, rowTypesOf } from '../utils/homeRowTypes.js'
import { homeTiles } from './fluxerHome.js'

const WIDE = ['resume', 'nextup', 'continue-nextup']
const SCALE = { small: 0.85, default: 1, large: 1.2, xlarge: 1.4, grandparents: 1.4 }
const HEAD = 56
const GAP = 22
const AIR = 18
const SPACING = 30

export const sizeScale = (s) => SCALE[s.homeRowsPosterSize] || 1

/** Sin un tipo elegido, lo que se está viendo y lo recomendado van apaisados. */
export const isWideRow = (row, rt) => !row.isPlaceholder && (row.fluxerKind === 'recommended' || WIDE.includes(row.id)) && followsAll(rt, rowTypeId(row))

const wideCards = (row, x, s) => {
  const k = sizeScale(s)
  const w = Math.round(372 * k)
  const h = Math.round(210 * k)
  return row.items.map((item, i) => ({ key: `${row.key}-${item.Id}-${i}`, x: x + i * (w + GAP), w, h, item, raw: item, watching: WIDE.includes(row.id), rowKey: row.key }))
}

// La misma mientras no cambien las suyas, para no volver a dibujarla.
const kept = new WeakMap()
const wideRow = (rows, s, look) => {
  const had = kept.get(rows[0])
  if (had && had.look === look && had.size === s.homeRowsPosterSize && had.second === rows[1]) return had.row
  const row = buildWide(rows, s, look)
  kept.set(rows[0], { look, size: s.homeRowsPosterSize, second: rows[1], row })
  return row
}
const buildWide = (rows, s, look) => {
  const cards = []
  const heads = []
  let x = 0
  rows.forEach((row) => {
    if (cards.length) x += GAP
    const own = wideCards(row, x, s)
    heads.push({ x, title: row.title })
    cards.push(...own)
    const last = own[own.length - 1]
    x = last.x + last.w + GAP
  })
  return strip(rows[0], 'wide', cards, heads, cards[0].h, look)
}

const strip = (row, kind, cards, heads, cardH, look) => {
  const head = heads.length ? HEAD : 8
  return {
    ...row, fluxerStrip: kind, cards, heads, seeAll: null, look, band: false,
    box: { titleY: 0, subtitleY: 0, scrollerY: head - AIR, cardsY: head, laneH: cardH + AIR * 2, panelY: 0, h: head + cardH + AIR + SPACING, top: 0 },
  }
}

// Los botones, todos en la línea: cada uno con lo que le toca de ancho (`grow`).
const filled = (tiles, room, gap, h, kind) => {
  const parts = tiles.reduce((sum, t) => sum + (t.grow || 1), 0)
  const each = (room - gap * (tiles.length - 1)) / parts
  let x = 0
  return tiles.map((tile) => {
    const w = Math.floor(each * (tile.grow || 1))
    const card = { key: tile.id, x, w, h, tile, kind: tile.me ? 'me' : kind }
    x += w + gap
    return card
  })
}

const panelRow = (row, look) => {
  const key = JSON.stringify(homeTiles(row.fluxerPanel, row.items))
  const had = kept.get(row)
  if (had && had.look === look && had.key === key) return had.row
  const built = buildPanel(row, look)
  kept.set(row, { look, key, row: built })
  return built
}
const buildPanel = (row, look) => {
  const kind = row.fluxerPanel
  const tiles = homeTiles(kind, row.items)
  if (!tiles.length) return null
  const room = look.viewW - look.pad * 2
  if (kind === 'genres' || kind === 'topics') {
    const h = kind === 'genres' ? 116 : 290
    const w = Math.round(h * (kind === 'genres' ? 2.1 : 16 / 9))
    return strip(row, kind, tiles.map((tile, i) => ({ key: tile.id, x: i * (w + GAP), w, h, tile, kind: kind === 'genres' ? 'genre' : 'topic' })), [{ x: 0, title: row.title }], h, look)
  }
  const h = kind === 'shortcuts' ? 116 : 180
  return strip(row, kind, filled(tiles, room, kind === 'shortcuts' ? 14 : GAP, h, kind === 'shortcuts' ? 'button' : 'card'), [], h, look)
}

/**
 * Las filas del Inicio nuevo, en su orden. `shape(filas)` reparte las de carátulas. Con pocos a medias, lo
 * recomendado va en su misma línea si es lo siguiente.
 */
export const shapeHome = (rows, s, look, shape) => {
  const rt = rowTypesOf(s)
  const out = []
  let wide = null
  const flush = () => {
    if (wide) out.push(wideRow(wide, s, look))
    wide = null
  }
  rows.forEach((row) => {
    if (row.fluxerPanel && !row.isPlaceholder) {
      flush()
      const panel = panelRow(row, look)
      if (panel) out.push(panel)
    } else if (isWideRow(row, rt)) {
      if (wide && row.fluxerKind === 'recommended' && wide.length === 1 && wide[0].items.length <= 2) wide.push(row)
      else {
        flush()
        wide = [row]
      }
    } else {
      flush()
      out.push(...shape([row]))
    }
  })
  flush()
  return out
}
