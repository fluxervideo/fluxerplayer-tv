// FluxerPlayer: vista de Favoritos propia de Fluxer (la que sale por defecto).
//
// Arriba lo enfocado (logo, datos, siguiente episodio y resumen) sobre su
// fondo; debajo las pestañas Todo / Películas / Series y el filtro Todos /
// Pendientes / Vistas. «Todo» va en filas por tipo; Películas, Series o un
// grupo abierto con «Ver todo», en cuadrícula. Las vistas de Moonfin siguen
// como opciones en los ajustes de la pantalla.
import { For, Index, Show, batch, createEffect, createMemo, on, onCleanup, onMount } from 'solid-js'
import Grid from '../ui/components/Grid.jsx'
import Row from '../ui/components/Row.jsx'
import Spinner from '../ui/components/Spinner.jsx'
import Chrome from '../ui/components/library/Chrome.jsx'
import SidePanel from '../ui/components/library/SidePanel.jsx'
import LibraryTile from '../ui/components/library/LibraryTile.jsx'
import { Kept, keyed, pageTimers } from '../ui/components/library/pageKit.js'
import { roundButton } from '../ui/components/library/roundButton.js'
import { colorNum } from '../ui/components/library/libraryChrome.js'
import { focusMs, slideMs } from '../ui/components/library/motion.js'
import { fitText, fontsReady, textWidth } from '../ui/components/library/measure.js'
import { goHome } from '../ui/components/library/goHome.js'
import { unifiedMode } from '../ui/components/library/multiServer.js'
import { menuHold } from '../ui/components/modals/menuHold.js'
import { fontFor, uiFont } from '../ui/text.js'
import { hex } from '../ui/color.js'
import { theme, themeColorKey } from '../ui/theme.js'
import { legacy } from '../ui/tier.js'
import { toCard } from '../ui/models.js'
import { reactive } from '../state/reactive.js'
import { getStore } from '../state/store.js'
import * as settings from '../state/settings.js'
import { routeForItem } from '../state/libraryRoutes.js'
import { router } from '../app/router.js'
import { focusNav, focusSideNav } from '../app/focus.js'
import { api, getServerUrl } from '../services/jellyfinApi.js'
import * as connectionPool from '../services/connectionPool.js'
import { withoutBlockedItems } from '../services/parentalControls.js'
import { getFromStorage, saveToStorage } from '../services/storage.js'
import * as userDataSync from '../services/userDataSync.js'
import { onFavoritesChanged } from './fluxerFavoritesChanges.js'
import { formatDuration, getBackdropId, getImageUrl } from '../utils/helpers.js'
import { tileOpts } from './fluxerTiles.js'
import { setFavoritesView } from './fluxerFavoritesView.js'
import { fs } from './fluxerStrings.js'
import {
  ALL_TYPES, GROUPS, SORTS, STATUSES, TABS, bucket, cardName, episodeCode, filtersFor, gridGroup, groupOf, groupsFor,
  matchesStatus, scopeTypes, sortLocally, sortOf, statusCounts,
} from './fluxerFavorites.js'

const FIELDS = 'OriginalTitle,ProductionYear,ImageTags,BackdropImageTags,ParentBackdropItemId,ParentBackdropImageTags,OfficialRating,' +
  'CommunityRating,CriticRating,RunTimeTicks,UserData,Status,Overview,Genres,SeriesName,SeriesId,ParentIndexNumber,IndexNumber,' +
  'ParentLogoItemId,ParentLogoImageTag,ParentThumbItemId,ParentThumbImageTag,AlbumPrimaryImageTag,MediaStreams,ProviderIds,SortName,DateCreated,PremiereDate'
const GROUP_LIMIT = 20
const PAGE = 60
const BAR_Y = 372
const BODY_Y = 452
const BODY_H = 1080 - BODY_Y
const CONTAIN = { resizeMode: { type: 'contain', x: 0, y: 1 } }
const COVER = { resizeMode: { type: 'cover' } }
const SIZES = ['small', 'medium', 'large', 'extraLarge']
const VIEWS = ['fluxer', 'home', 'library']
const COLS = { small: 9, medium: 7, large: 6, extraLarge: 5 }
const SHEET = { titleGap: 32, labelGap: 16, radioH: 54, restInk: '#ffffffcc' }

// Año, edad, duración y géneros, con la edad y el estado como etiquetas.
const infoParts = (it) => {
  const out = []
  if (!it) return out
  if (it.ProductionYear) out.push({ text: String(it.ProductionYear) })
  if (it.OfficialRating) out.push({ chip: it.OfficialRating })
  if (it.RunTimeTicks && it.Type !== 'Series') {
    const d = formatDuration(it.RunTimeTicks)
    if (d && d !== '0m') out.push({ text: d })
  }
  const genres = (it.Genres || []).slice(0, 2)
  if (genres.length) out.push({ text: genres.join(', ') })
  return out
}

const logoOf = (it) => {
  if (!it) return ''
  const server = it._serverUrl || getServerUrl()
  if (it.Type === 'Episode') {
    const id = it.ParentLogoItemId || it.SeriesId
    return it.ParentLogoImageTag && id ? getImageUrl(server, id, 'Logo', { maxWidth: 800, quality: 80, tag: it.ParentLogoImageTag }) : ''
  }
  return it.ImageTags && it.ImageTags.Logo ? getImageUrl(server, it.Id, 'Logo', { maxWidth: 800, quality: 80, tag: it.ImageTags.Logo }) : ''
}

export default function FluxerFavorites(props) {
  const store = getStore()
  const later = pageTimers()
  const st = reactive({
    controls: [], boxes: [], texts: [], rows: [], cards: [], rowsY: 0, opts: {}, cols: 1, tileW: 0, tileH: 0,
    focused: null, backdrop: '', logo: '', logoW: 640, nextUp: '', loading: true, emptyText: '', panel: '', panelRows: [],
    open: null,
  })
  const my = {
    zone: 'body', gen: 0, tab: 'all', status: 'all', sortKey: 'SortName', size: 'medium', open: null, totals: {}, pending: null,
    watched: null, groups: [], items: [], total: 0, fetched: 0, paging: false, rowFocus: 0, unified: false, all: null, nextUp: {},
    landed: false,
  }
  let chromeRef = null
  let grid = null
  let panelRef = null
  const rowRefs = {}
  const boxes = keyed(() => st.boxes, (b) => b.k)
  const texts = keyed(() => st.texts, (t) => t.k)
  const rows = keyed(() => st.rows, (r) => r.key)
  const total = () => GROUPS.reduce((a, g) => a + (my.totals[g.key] || 0), 0)

  // --- Datos ---------------------------------------------------------------
  const query = (types, filters, start, limit, withItems = true) => {
    const s = sortOf(my.sortKey)
    return api.getItems({
      Recursive: true, Filters: filters, IncludeItemTypes: types, StartIndex: start, Limit: limit, EnableTotalRecordCount: true,
      ...(withItems ? { SortBy: s.field, SortOrder: s.order, Fields: FIELDS } : {}),
    })
  }
  const count = (types, filters) => query(types, filters, 0, 0, false).then((r) => (r && r.TotalRecordCount) || 0)

  const loadCounts = async (gen) => {
    const totals = await Promise.all(GROUPS.map((g) => count(g.types, 'IsFavorite').catch(() => 0)))
    const scope = scopeTypes(my.tab)
    const [pending, watched] = await Promise.all([
      count(scope, 'IsFavorite,IsUnplayed').catch(() => null),
      count(scope, 'IsFavorite,IsPlayed').catch(() => null),
    ])
    if (gen !== my.gen) return
    GROUPS.forEach((g, i) => {
      my.totals[g.key] = totals[i]
    })
    my.pending = pending
    my.watched = watched
  }

  // Varios servidores: se pide todo una vez y aquí se agrupa, filtra y ordena.
  const loadUnified = async (gen) => {
    if (!my.all) {
      const all = await connectionPool.getFavoritesFromAllServers({ includeItemTypes: ALL_TYPES, fields: FIELDS }).catch(() => [])
      if (gen !== my.gen) return
      my.all = bucket(withoutBlockedItems(all))
    }
    GROUPS.forEach((g) => {
      my.totals[g.key] = my.all[g.key].length
    })
    const counts = statusCounts(my.all, my.tab)
    my.pending = counts.pending
    my.watched = counts.watched
    const pick = (key) => sortLocally(my.all[key].filter((it) => matchesStatus(it, my.status)), my.sortKey)
    const gridKey = gridGroup(my.tab, my.open)
    if (gridKey) {
      my.items = pick(gridKey)
      my.total = my.items.length
      my.fetched = my.total
    } else {
      my.groups = groupsFor(my.status)
        .map((g) => {
          const items = pick(g.key)
          return { key: g.key, items: items.slice(0, GROUP_LIMIT), total: items.length }
        })
        .filter((g) => g.items.length)
    }
  }

  const loadGroups = async (gen) => {
    const list = groupsFor(my.status)
    const got = await Promise.all(list.map((g) => query(g.types, filtersFor(my.status, g.key), 0, GROUP_LIMIT).catch(() => null)))
    if (gen !== my.gen) return
    my.groups = list
      .map((g, i) => ({ key: g.key, items: withoutBlockedItems((got[i] && got[i].Items) || []), total: (got[i] && got[i].TotalRecordCount) || 0 }))
      .filter((g) => g.items.length)
  }

  const loadPage = async (gen) => {
    const key = gridGroup(my.tab, my.open)
    const g = groupOf(key)
    if (!g) return
    const r = await query(g.types, filtersFor(my.status, key), my.fetched, PAGE)
    if (gen !== my.gen) return
    const fetched = (r && r.Items) || []
    my.fetched += fetched.length
    my.total = (r && r.TotalRecordCount) || my.fetched
    my.items = my.items.concat(withoutBlockedItems(fetched))
  }

  const reload = async ({ keepCounts = false, refetch = false } = {}) => {
    const gen = ++my.gen
    if (refetch) my.all = null
    my.items = []
    my.fetched = 0
    my.total = 0
    my.groups = []
    my.rowFocus = 0
    batch(() => {
      st.loading = true
      st.cards = []
      st.rows = []
      st.rowsY = 0
      st.open = my.open
      showFocused(null)
      chrome()
    })
    try {
      if (my.unified) await loadUnified(gen)
      else {
        const counts = keepCounts && Object.keys(my.totals).length ? null : loadCounts(gen)
        await Promise.all([counts, gridGroup(my.tab, my.open) ? loadPage(gen) : loadGroups(gen)])
      }
    } catch (e) {
      console.error('Failed to load favorites:', e)
    }
    if (gen !== my.gen) return
    st.loading = false
    show()
    land()
  }

  const loadMore = async () => {
    if (my.unified || my.paging || !gridGroup(my.tab, my.open) || my.fetched >= my.total) return
    my.paging = true
    const gen = my.gen
    try {
      await loadPage(gen)
      if (gen === my.gen) show()
    } catch (e) {
      console.error('Failed to load more favorites:', e)
    } finally {
      my.paging = false
    }
  }

  // --- Lo que se ve -------------------------------------------------------
  const gridCard = (it, i, o) => {
    const title = fitText(cardName(it), 20, 'medium', o.cardW - 6)
    const server = it._serverUrl || getServerUrl()
    const landscape = it.Type === 'Episode' || it.Type === 'MusicVideo'
    let image = ''
    if (landscape && it.ImageTags && it.ImageTags.Primary) image = getImageUrl(server, it.Id, 'Primary', { maxWidth: 560, quality: 80, tag: it.ImageTags.Primary })
    else if (landscape && it.ParentThumbItemId && it.ParentThumbImageTag) image = getImageUrl(server, it.ParentThumbItemId, 'Thumb', { maxWidth: 560, quality: 80, tag: it.ParentThumbImageTag })
    else if (it.ImageTags && it.ImageTags.Primary) image = getImageUrl(server, it.Id, 'Primary', { maxHeight: 420, quality: 85, tag: it.ImageTags.Primary })
    else if (it.AlbumId && it.AlbumPrimaryImageTag) image = getImageUrl(server, it.AlbumId, 'Primary', { maxHeight: 420, quality: 85, tag: it.AlbumPrimaryImageTag })
    return {
      key: `${it.Id}-${i}`, idx: i, icon: it.Type === 'Person' ? 'lib_person' : 'lib_movie', title, titleFont: fontFor(title, 'medium'),
      subtitle: '', subtitleFont: uiFont(), fav: false, played: !!(it.UserData && it.UserData.Played), clip: null, image, raw: it,
    }
  }

  const gridOpts = (cardType) => {
    const base = tileOpts()
    const wide = cardType === 'landscape'
    const cols = wide ? Math.max(3, Math.round(COLS[my.size] * 0.6)) : COLS[my.size] || 7
    const cellW = Math.floor(1840 / cols)
    const cardW = cellW - 30
    const posterH = wide ? Math.round((cardW * 9) / 16) : cardType === 'poster' ? Math.round(cardW * 1.5) : cardW
    return { cols, cellW, cellH: posterH + 123, opts: { ...base, cellW, cellH: posterH + 123, cardW, cardH: posterH + 70, posterH } }
  }

  const show = () => {
    batch(() => {
      const key = gridGroup(my.tab, my.open)
      if (key) {
        const m = gridOpts(groupOf(key).cardType)
        st.cols = m.cols
        st.tileW = m.cellW
        st.tileH = m.cellH
        st.opts = { ...m.opts, slide: slideMs(200) }
        const items = userDataSync.applyAll(my.items)
        st.cards = items.map((it, i) => gridCard(it, i, m.opts))
        st.rows = []
      } else {
        let y = 0
        st.rows = my.groups.map((g) => {
          const group = groupOf(g.key)
          const type = group.cardType
          const items = userDataSync.applyAll(g.items)
          const cards = items.map((it, i) => {
            const card = toCard(it, type, i)
            return { ...card, title: cardName(it), titleFont: fontFor(cardName(it), 'medium') }
          })
          if (g.total > items.length) {
            const label = fs.favSeeAll(g.total)
            cards.push({ ...toCard({ Id: 'fluxer-see-all-' + g.key, Name: label, Type: 'Folder' }, type, cards.length), image: '', raw: { _fluxerSeeAll: g.key, Name: label } })
          }
          const h = Row.heightFor('media', cards, type)
          const row = { key: g.key, title: `${fs.favGroups[g.key]}  ${g.total}`, type, y, h, items: cards }
          y += h
          return row
        })
        st.cards = []
      }
      const empty = key ? !st.cards.length : !st.rows.length
      st.emptyText = !st.loading && empty
        ? (my.status === 'pending' ? fs.favNothingPending : my.status === 'watched' ? fs.favNothingWatched : fs.favNone)
        : ''
      chrome()
    })
  }

  // El título, la barra de pestañas y filtros, el orden y los ajustes.
  const chrome = () => {
    const t = theme()
    const ms = focusMs(160)
    const controls = [roundButton('home', 'lib_home_plain', 48, 26, ms, { next: { down: '@bar', right: 'stay' } })]
    const bx = []
    const title = my.open ? `${fs.favorites} · ${fs.favGroups[my.open]}` : fs.favorites
    const tw = textWidth(title, 38, 'bold')
    const countText = total() ? fs.favCount(my.open ? my.totals[my.open] || 0 : total()) : ''
    const tx = [
      { k: 'title', text: title, size: 38, font: fontFor(title, 'bold'), color: t.onSurface, x: 172, y: 30 },
      { k: 'count', text: countText, size: 22, font: uiFont(), color: t.os(0.55), x: 172 + tw + 18, y: 42 },
    ]
    if (!my.open) {
      const next = { up: 'home', down: 'out' }
      let x = 52
      const tabs = [
        ['all', fs.favTabAll, total()],
        ['movies', fs.favTabMovies, my.totals.movie || 0],
        ['series', fs.favTabSeries, my.totals.series || 0],
      ]
      tabs.forEach(([key, label0, n]) => {
        const label = n ? `${label0} ${n}` : label0
        const active = my.tab === key
        const w = Math.ceil(textWidth(label, 21, active ? 'bold' : 'medium')) + 50
        controls.push({
          id: 'tab-' + key, group: 'bar', kind: 'tab', tab: key, x, y: BAR_Y, w, h: 55, r: 27.5, ms,
          base: active ? t.accent : '', ring: true, ringBorder: { w: 3, color: colorNum(t.focus) },
          label, lfont: uiFont(active ? 'bold' : 'medium'), lsize: 21, lx: 25, ly: 13, lh: 29, lmax: w,
          labelOff: active ? t.onAccent : t.os(0.75), labelOn: active ? t.onAccent : t.os(0.95), next,
        })
        x += w
      })
      bx.push({ k: 'tabbar', x: 48, y: BAR_Y - 4, w: x - 48 + 4, h: 63, r: 31.5, color: t.os(0.08) })
      x += 26
      bx.push({ k: 'divider', x, y: BAR_Y + 12, w: 2, h: 32, r: 1, color: t.os(0.2) })
      x += 28
      STATUSES.forEach((status) => {
        const n = status === 'pending' ? my.pending : status === 'watched' ? my.watched : null
        const name = status === 'pending' ? fs.favStatusPending : status === 'watched' ? fs.favStatusWatched : fs.favStatusAll
        const label = n == null ? name : `${name} ${n}`
        const active = my.status === status
        const w = Math.ceil(textWidth(label, 20, active ? 'bold' : 'medium')) + 44
        if (!active) bx.push({ k: 'chip-' + status, x, y: BAR_Y + 3, w, h: 49, r: 24.5, color: '#00000000', border: { width: 2, color: hex(t.os(0.3)) } })
        controls.push({
          id: 'status-' + status, group: 'bar', kind: 'status', status, x, y: BAR_Y + 3, w, h: 49, r: 24.5, ms,
          base: active ? '#ffffff' : '', ring: true, ringBorder: { w: 3, color: colorNum(t.focus) },
          label, lfont: uiFont(active ? 'bold' : 'medium'), lsize: 20, lx: 22, ly: 11, lh: 27, lmax: w,
          labelOff: active ? '#000000' : t.os(0.85), labelOn: active ? '#000000' : t.onSurface, next,
        })
        x += w + 12
      })
      const sortLabel = fs.favSort(fs.favSortNames[my.sortKey] || fs.favSortNames.SortName)
      const sw = Math.ceil(textWidth(sortLabel, 20, 'medium')) + 44
      controls.push({
        id: 'sort', group: 'bar', kind: 'sort', x: 1872 - 52 - 16 - sw, y: BAR_Y + 3, w: sw, h: 49, r: 24.5, ms,
        base: t.os(0.08), ring: true, ringBorder: { w: 3, color: colorNum(t.focus) },
        label: sortLabel, lfont: uiFont('medium'), lsize: 20, lx: 22, ly: 11, lh: 27, lmax: sw,
        labelOff: t.os(0.85), labelOn: t.onSurface, next,
      })
      controls.push(roundButton('settings', 'lib_settings_outline', 1872 - 52, BAR_Y + 1, ms, { group: 'bar', next }))
    }
    batch(() => {
      st.controls = controls
      st.boxes = bx
      st.texts = tx
    })
  }

  const showFocused = (it) => {
    st.focused = it
    st.nextUp = it && it.Type === 'Series' ? my.nextUp[it.Id] || '' : ''
    const s = settings.all()
    const logo = logoOf(it)
    if (logo !== st.logo) st.logoW = 640
    st.logo = logo
    if (!it || legacy || s.showHomeBackdrop === false) st.backdrop = ''
    else {
      const id = getBackdropId(it)
      const tag = id && (id === it.Id ? it.BackdropImageTags[0] : it.ParentBackdropImageTags && it.ParentBackdropImageTags[0])
      st.backdrop = id ? getImageUrl(it._serverUrl || getServerUrl(), id, 'Backdrop', { maxWidth: 1280, quality: 80, tag }) : ''
    }
    if (it && it.Type === 'Series' && !(it.Id in my.nextUp) && !it._serverAccessToken) {
      later(() => {
        if (st.focused !== it) return
        my.nextUp[it.Id] = ''
        api.getNextUp(1, it.Id).then((r) => {
          const code = episodeCode(r && r.Items && r.Items[0])
          my.nextUp[it.Id] = code
          if (st.focused === it) st.nextUp = code
        }).catch(() => {})
      }, 300)
    }
  }

  const hero = createMemo(() => {
    const it = st.focused
    if (!it) return null
    let px = 0
    const parts = infoParts(it).map((p, i) => {
      const label = p.chip || p.text
      const dotX = i > 0 ? px + 12 : -1
      if (i > 0) px += 24 + textWidth('•', 22)
      const w = p.chip ? textWidth(label, 19, 'medium') + 20 : textWidth(label, 22, 'medium')
      const part = { dotX, x: px, w, chip: !!p.chip, label, font: fontFor(label, 'medium') }
      px += w
      return part
    })
    const left = (it.UserData && it.UserData.UnplayedItemCount) || 0
    const extra = it.Type === 'Series' && left > 0 ? [st.nextUp ? fs.favNextUp(st.nextUp) : '', fs.favRemaining(left)].filter(Boolean).join(' · ') : ''
    const title = it.Type === 'Episode' ? it.SeriesName || it.Name || '' : it.Name || ''
    const overview = it.Overview || ''
    return { title, titleFont: fontFor(title, 'bold'), parts, extra, extraFont: fontFor(extra), overview, overviewFont: fontFor(overview) }
  })

  // --- Foco ------------------------------------------------------------------
  const land = () => {
    if (my.landed || st.panel) return
    if (st.cards.length || st.rows.length) {
      my.landed = true
      my.zone = 'body'
      later(() => focusZone(), 100)
    }
  }
  const focusZone = () => {
    if (props.page && !props.page.active()) return
    if (st.panel && panelRef) return panelRef.setFocus()
    if (my.zone === 'body') {
      if (st.cards.length && grid) return grid.setFocus()
      const row = st.rows[my.rowFocus]
      const node = row && rowRefs[row.key]
      if (node) return node.setFocus()
    }
    my.zone = 'chrome'
    if (chromeRef) chromeRef.setFocus()
  }
  const toChrome = (target) => {
    if (!chromeRef) return
    if (target.charAt(0) === '@') {
      if (!chromeRef.selectGroup(target.slice(1))) chromeRef.select('home')
    } else chromeRef.select(target)
    my.zone = 'chrome'
    focusZone()
  }
  const toBody = () => {
    if (!st.cards.length && !st.rows.length) return
    my.zone = 'body'
    focusZone()
  }
  const toBar = () => (my.open ? toChrome('home') : toChrome('@bar'))
  const scrollTo = (i) => {
    my.rowFocus = i
    st.rowsY = -st.rows[i].y
  }

  const openGroup = (key) => {
    if (key === 'movie' || key === 'series') return setTab(key === 'movie' ? 'movies' : 'series', true)
    my.open = key
    my.landed = false
    reload({ keepCounts: true })
  }
  const closeGroup = () => {
    if (!my.open) return false
    my.open = null
    my.landed = false
    reload({ keepCounts: true })
    return true
  }
  const setTab = (tab, focusBody = false) => {
    if (my.tab === tab && !my.open) return
    my.tab = tab
    my.open = null
    saveToStorage('fluxer_favorites_tab', tab)
    if (focusBody) my.landed = false
    reload()
  }
  const setStatus = (status) => {
    if (my.status === status) return
    my.status = status
    saveToStorage('fluxer_favorites_status', status)
    reload({ keepCounts: true })
  }
  const openItem = (it) => {
    if (!it) return
    if (it._fluxerSeeAll) return openGroup(it._fluxerSeeAll)
    if (it.Type === 'Person') return router.to(`/person/${it.Id}`)
    const [path, data] = routeForItem(it)
    router.to(path, data)
  }
  const currentItem = () => {
    if (st.cards.length) {
      const c = grid && grid.current()
      return c && c.raw
    }
    const row = st.rows[my.rowFocus]
    const node = row && rowRefs[row.key]
    const c = node && node.current()
    return c && c.raw
  }
  // Mantener OK abre el menú de la tarjeta.
  const hold = menuHold(
    () => {
      const it = currentItem()
      return it && !it._fluxerSeeAll ? it : null
    },
    () => openItem(currentItem()),
  )

  // --- Paneles -----------------------------------------------------------
  const openPanel = (which) => {
    if (which === 'sort') {
      const panelRows = [{ kind: 'title', label: fs.favSortBy }]
      SORTS.forEach((o, i) => panelRows.push({ kind: 'radio', id: `fav-sort-${i}`, value: o.key, label: fs.favSortNames[o.key], selected: my.sortKey === o.key }))
      st.panelRows = panelRows
    } else {
      st.panelRows = [
        { kind: 'header', label: fs.favorites },
        { kind: 'title', label: fs.favSettings },
        { kind: 'setting', id: 'fav-view', label: fs.favViewStyle, value: fs.favViews.fluxer },
        { kind: 'setting', id: 'fav-size', label: fs.favImageSize, value: fs.favSizes[my.size] },
      ]
    }
    const keep = st.panel === which
    st.panel = which
    if (!keep) focusZone()
  }
  const closePanel = () => {
    st.panel = ''
    focusZone()
  }
  const onSideSelect = (r) => {
    if (r.id.indexOf('fav-sort-') === 0) {
      my.sortKey = r.value
      saveToStorage('favorites_sortKey', r.value)
      st.panel = ''
      my.landed = false
      reload({ keepCounts: true })
      return
    }
    if (r.id === 'fav-view') {
      // La vista elegida sustituye a esta pantalla.
      st.panel = ''
      setFavoritesView(VIEWS[1])
      return
    }
    if (r.id === 'fav-size') {
      my.size = SIZES[(SIZES.indexOf(my.size) + 1) % SIZES.length]
      saveToStorage('favorites_imageSize', my.size)
      show()
    }
    openPanel('settings')
  }

  if (props.page) {
    createEffect(on(props.page.active, (active) => {
      if (active) store.navSection = 'favorites'
    }))
  }
  createEffect(on(createMemo(themeColorKey), () => st.controls.length && chrome(), { defer: true }))
  let unsub = null
  let offFavorites = null
  onMount(async () => {
    unsub = userDataSync.subscribe(() => show())
    offFavorites = onFavoritesChanged(() => reload({ refetch: true }))
    const stored = await Promise.all(['fluxer_favorites_tab', 'fluxer_favorites_status', 'favorites_sortKey', 'favorites_imageSize']
      .map((k) => getFromStorage(k).catch(() => null)))
    my.tab = TABS.includes(stored[0]) ? stored[0] : 'all'
    my.status = STATUSES.includes(stored[1]) ? stored[1] : 'all'
    my.sortKey = sortOf(stored[2]).key
    my.size = SIZES.includes(stored[3]) ? stored[3] : 'medium'
    my.unified = await unifiedMode()
    await fontsReady()
    reload()
  })
  onCleanup(() => {
    if (unsub) unsub()
    if (offFavorites) offFavorites()
  })

  const t = () => theme()
  const toNav = () => {
    focusNav()
    return true
  }
  return (
    <view
      width={1920}
      height={1080}
      onPointerFocus={(n) => {
        if (st.panel) return true
        for (let p = n; p; p = p.parent) {
          if (p === chromeRef) {
            my.zone = 'chrome'
            focusZone()
            return true
          }
          if (p === grid) {
            my.zone = 'body'
            focusZone()
            return true
          }
          const at = st.rows.findIndex((r) => rowRefs[r.key] === p)
          if (at >= 0) {
            my.zone = 'body'
            scrollTo(at)
            focusZone()
            return true
          }
        }
        return false
      }}
      forwardFocus={() => {
        focusZone()
        return true
      }}
      onLeft={() => true}
      onUp={() => {
        if (st.panel) return true
        if (my.zone !== 'body') return true
        if (!st.cards.length && my.rowFocus > 0) {
          scrollTo(my.rowFocus - 1)
          focusZone()
        } else toBar()
        return true
      }}
      onDown={() => {
        if (st.panel || my.zone !== 'body' || st.cards.length) return true
        if (my.rowFocus < st.rows.length - 1) {
          scrollTo(my.rowFocus + 1)
          focusZone()
        }
        return true
      }}
      onBack={() => {
        if (st.panel) return closePanel() || true
        if (closeGroup()) return true
        if (my.zone === 'body' && grid && st.cards.length && grid.scrolled()) {
          grid.focusIndex(0)
          return true
        }
        if (my.zone === 'body' && !st.cards.length && my.rowFocus > 0) {
          scrollTo(0)
          focusZone()
          return true
        }
        router.back()
        return true
      }}
    >
      <view width={1920} height={1080} colorTl={t().background} colorTr={t().surface} colorBl={t().surface} colorBr={t().surface} />
      {/* Fondo de lo enfocado en la mitad derecha, nítido, fundido hacia la izquierda y hacia abajo. */}
      <view x={672} y={0} width={1248} height={720} alpha={st.backdrop ? 1 : 0} transition={{ alpha: { duration: 300, easing: 'ease' } }}>
        <Show when={st.backdrop} keyed>
          {(url) => <view width={1248} height={720} src={url} textureOptions={COVER} />}
        </Show>
        <view width={1248} height={720} colorLeft={t().background} colorRight="#00000000" />
        <view width={1248} height={720} colorTop="#00000000" colorBottom={t().background} />
      </view>
      <view x={124} y={38} width={34} height={34} src="icons/favorite.webp" color={t().onSurface} />
      <view>
        <For each={texts.keys()}>
          {(k) => {
            const x = texts.item(k)
            return (
              <text fontFamily={x().font} fontSize={x().size} x={x().x} y={x().y} lineHeight={44} color={x().color}>
                {x().text}
              </text>
            )
          }}
        </For>
      </view>
      {/* Lo enfocado: logo (o el nombre), datos, siguiente episodio y resumen. */}
      <view>
        <Show when={hero()}>
          <Show
            when={st.logo}
            fallback={
              <text x={48} y={128} fontFamily={hero().titleFont} fontSize={46} lineHeight={56} maxWidth={1100} maxLines={1} color={t().onSurface}>
                {hero().title}
              </text>
            }
          >
            <view
              x={48}
              y={102}
              width={st.logoW}
              height={86}
              src={st.logo}
              textureOptions={CONTAIN}
              onEvent={{
                loaded: (_, e) => {
                  const d = e && e.dimensions
                  if (d && d.w && d.h) st.logoW = Math.min(640, (d.w / d.h) * 86)
                },
                failed: () => (st.logo = ''),
              }}
            />
          </Show>
          <view x={48} y={198} width={1200} height={34}>
            <Index each={hero().parts}>
              {(p) => (
                <view>
                  <Show when={p().dotX >= 0}>
                    <text x={p().dotX} fontFamily={uiFont()} fontSize={22} lineHeight={34} color={t().os(0.5)}>•</text>
                  </Show>
                  <Show
                    when={p().chip}
                    fallback={
                      <text x={p().x} fontFamily={p().font} fontSize={22} lineHeight={34} color={t().os(0.85)}>{p().label}</text>
                    }
                  >
                    <view x={p().x} y={4} width={p().w} height={27} borderRadius={Math.min(13, t().chipRadius)} color={t().chipBackground}>
                      <text x={10} y={1} fontFamily={p().font} fontSize={19} lineHeight={25} color={t().os(0.85)}>{p().label}</text>
                    </view>
                  </Show>
                </view>
              )}
            </Index>
          </view>
          <Show when={hero().extra}>
            <text x={48} y={238} fontFamily={hero().extraFont} fontSize={22} lineHeight={30} color={t().os(0.9)}>{hero().extra}</text>
          </Show>
          <Show when={hero().overview}>
            <text x={48} y={hero().extra ? 274 : 240} fontFamily={hero().overviewFont} fontSize={20} lineHeight={28} maxWidth={1000} maxLines={2} color={t().os(0.75)}>
              {hero().overview}
            </text>
          </Show>
        </Show>
      </view>
      <view>
        <For each={boxes.keys()}>
          {(k) => {
            const b = boxes.item(k)
            return <view x={b().x} y={b().y} width={b().w} height={b().h} borderRadius={b().r || 0} color={b().color} border={b().border} />
          }}
        </For>
      </view>
      {/* Películas, Series o un grupo abierto: cuadrícula. */}
      <view x={20} y={BODY_Y} width={1880} height={BODY_H} clipping onCaptureEnter={hold.down} onCaptureEnterRelease={hold.up} onMenu={hold.menu} onPlay={hold.play} onPlayPause={hold.play}>
        <Show when={st.cards.length ? 'g' + my.tab + (st.open || '') + my.status + my.sortKey + my.size : ''} keyed>
          {() => (
            <Kept gone={() => (grid = null)}>
              <view x={30} width={1840} height={BODY_H}>
                <Grid
                  ref={(n) => (grid = n)}
                  items={st.cards}
                  tile={LibraryTile}
                  cols={st.cols}
                  tileW={st.tileW}
                  tileH={st.tileH}
                  gap={20}
                  viewH={BODY_H}
                  viewW={1840}
                  opts={st.opts}
                  slideMs={st.opts.slide}
                  onGridFocus={(card) => showFocused(card.raw)}
                  onGridEnd={loadMore}
                  onGridSelect={(card) => openItem(card.raw)}
                />
              </view>
            </Kept>
          )}
        </Show>
      </view>
      {/* «Todo»: una fila por tipo. */}
      <view x={0} y={BODY_Y - 20} width={1920} height={BODY_H + 20} clipping onCaptureEnter={hold.down} onCaptureEnterRelease={hold.up} onMenu={hold.menu} onPlay={hold.play} onPlayPause={hold.play}>
        <view y={st.rowsY} width={1920} height={st.rows.reduce((a, r) => a + r.h, 0) + 20} transition={{ y: { duration: 220, easing: 'ease-out' } }}>
          <For each={rows.keys()}>
            {(k) => {
              const row = rows.item(k)
              return (
                <Row
                  ref={(n) => (rowRefs[k] = n)}
                  y={row().y}
                  title={row().title}
                  items={row().items}
                  type={row().type}
                  rowKey={k}
                  look="media"
                  onRowFocus={(card) => showFocused(card && card.raw && !card.raw._fluxerSeeAll ? card.raw : null)}
                  onRowSelect={(card) => card && openItem(card.raw)}
                />
              )
            }}
          </For>
        </view>
      </view>
      <view>
        <Show when={st.loading}>
          <Spinner x={928} y={BODY_Y + 200} size={64} />
        </Show>
      </view>
      <view>
        <Show when={st.emptyText}>
          <text fontFamily={uiFont()} fontSize={24} x={960} y={BODY_Y + 200} mountX={0.5} color={t().os(0.5)}>
            {st.emptyText}
          </text>
        </Show>
      </view>
      <Chrome
        ref={(n) => (chromeRef = n)}
        controls={st.controls}
        onChromeEdge={(dir) => {
          if (dir === 'down') toBody()
          else if (dir === 'left') focusSideNav()
          return true
        }}
        onChromeFocus={(id, c) => {
          if (c.kind === 'tab' && c.tab !== my.tab) setTab(c.tab)
        }}
        onChromeSelect={(id, c) => {
          if (id === 'home') return my.open ? closeGroup() : goHome()
          if (id === 'sort' || id === 'settings') return openPanel(id)
          if (c.kind === 'status') return setStatus(c.status)
          if (c.kind === 'tab') return later(() => toBody(), 100)
        }}
      />
      <view>
        <Show when={st.panel}>
          <Kept gone={() => (panelRef = null)}>
            <SidePanel ref={(n) => (panelRef = n)} rows={st.panelRows} metrics={SHEET} onSideSelect={onSideSelect} />
          </Kept>
        </Show>
      </view>
    </view>
  )
}
