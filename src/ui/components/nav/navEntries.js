// Which destinations the nav shows and in what order. Every bar and sidebar style reads this one
// answer, so a button toggle or a Kids Mode rule reaches all of them alike.
import $L from '../../../services/i18n.js'
import * as settings from '../../../state/settings.js'
import { seerrState } from '../../../state/seerr.js'
import { shell, shellApp } from '../../../state/shell/shellState.js'
import { routeForLibrary } from '../../../state/libraryRoutes.js'
import { focusActivePage } from '../../../state/pages.js'
import { goHome } from '../library/goHome.js'
import { browseRefresh } from '../../../state/browseCache.js'
import { isKidsMode } from '../../../utils/kidsMode.js'
import { isLiveTvLibrary, librariesForNav } from '../../../utils/liveTvLibrary.js'
import { isGameLibrary } from '../../../utils/gameLibrary.js'
import { isInGroup, state as partyState } from '../../../state/watchParty.js'
import { friendsState } from './friends.js'
import { relaunchToUpdate } from '../../../fluxer/fluxerUpdate.js' // FLUXER
import { fluxerShow } from '../../../fluxer/fluxerCards.js' // FLUXER
import { hubHome } from '../../../fluxer/fluxerHubHome.js'
import { platformsTitle } from '../../../fluxer/fluxerRows.js'
import { fs } from '../../../fluxer/fluxerStrings.js'
import { gamingOn } from '../../../fluxer/fluxerGamingMode.js'
import { quizOfferedTo } from '../../../fluxer/fluxerQuizOffer.js'
import { menuLists, refreshMenuLists } from '../../../fluxer/fluxerMenuLists.js'
import { activeOwner } from '../../../fluxer/fluxerHub.js'

const ICON_BY_COLLECTION_TYPE = {
  movies: 'movie_rounded',
  tvshows: 'tv_rounded',
  music: 'music_note_rounded',
  books: 'menu_book_rounded',
  audiobooks: 'menu_book_rounded',
  livetv: 'live_tv_rounded',
  homevideos: 'photo_library_rounded',
  photos: 'photo_library_rounded',
  boxsets: 'collections_bookmark_rounded',
  playlists: 'playlist_play_rounded',
}

const libraryIcon = (lib) => {
  if (isGameLibrary(lib.Id, lib.CollectionType, lib.Name)) return 'icons/nav_sports_esports.webp'
  return `icons/nav_${ICON_BY_COLLECTION_TYPE[(lib.CollectionType || '').toLowerCase()] || 'video_library_rounded'}.webp`
}

// `store` is read so a computed that calls this re-runs when the libraries, Seerr or the settings
// change, and `friendsTick` is a count the style bumps on onFriendsChange, so the Friends button
// and its badge follow the plugin's answers. [prefs] are the settings Settings' live preview tries.
export const navVisibility = (store, friendsTick = 0, prefs = null) => {
  const s = store.settingsVersion >= 0 ? prefs || settings.all() : {}
  const seerr = store.seerrAvailable || store.seerrName ? seerrState() : seerrState()
  const libraries = store.libraries || []
  const kids = isKidsMode(s)
  const hasLiveTv = libraries.some(isLiveTvLibrary)
  const showLiveTv = !kids && s.showLiveTvButton !== false && hasLiveTv
  const navLibraries = librariesForNav(libraries, showLiveTv, { hideLiveTv: kids })
  const friends = friendsTick >= 0 ? friendsState() : { social: false, badge: 0 }
  return {
    // FLUXER
    showPlatforms: !kids && ((hubHome() || {}).platforms || []).length > 0,
    showUniverses: !kids && (hubHome() || {}).universes === true,
    showTopics: !kids && (hubHome() || {}).topics === true,
    showGaming: gamingOn(s),
    showQuiz: gamingOn(s) && quizOfferedTo(activeOwner()),
    // Con el modo Gaming, plataformas, sagas y géneros se abren en el menú.
    menu: gamingOn(s) && !kids ? (setTimeout(() => refreshMenuLists(activeOwner()), 0), menuLists()) : null,
    showShuffle: s.showShuffleButton !== false,
    showGenres: s.showGenresButton !== false,
    showFavorites: s.showFavoritesButton !== false,
    showLiveTv,
    showSeerr: !kids && !!(seerr.enabled || seerr.issuesOnly) && s.showSeerrButton !== false,
    showCalendar: !kids && s.showCalendarButton !== false && !!(seerr.pluginInfo && seerr.pluginInfo.calendarAvailable === true),
    showSyncPlay: !kids && s.syncplayEnabled !== false && s.showSyncPlayButton !== false,
    navLibraries,
    showLibraries: !kids && s.showLibrariesInToolbar !== false && navLibraries.length > 0,
    showMessages: s.showServerMessagesButton === true && shell.messages > 0,
    // Only where the Achievement Badges plugin has friends switched on, so it never takes a color
    // slot for a button that can't open.
    showFriends: friends.social && s.showFriendsButton === true,
    friendsBadge: friends.badge,
    librariesIndividually: s.showLibrariesIndividually === true,
    seerrLabel: seerr.displayName || store.seerrName || 'Seerr',
    // Watch Parties is marked while a room is open or a SyncPlay group is joined. The store's flag
    // means something wider (a title can be picked for a room), so it's only read to recompute.
    watchPartyActive: store.watchPartyActive !== null && (isInGroup() || !!(partyState().party && partyState().party.room)),
    unreadCount: shell.unread,
    alwaysExpanded: s.navbarAlwaysExpanded === true,
    showClock: s.showClock !== false,
    fluxerUpdate: shell.fluxerUpdate || '', // FLUXER: la versión lista
    fluxerRemote: shell.fluxerRemote === true, // FLUXER: aviso de asistencia
  }
}

// FLUXER: un submenú del modo Gaming (el menú lateral lo abre como el de las
// bibliotecas): «Ver todas» y cada opción.
const submenu = (vis, list, all, route) => {
  const items = vis.menu ? vis.menu[list] : []
  return items.length ? { libraries: [{ key: `all:${list}`, label: all, route }].concat(items) } : {}
}

// FLUXER: el submenú «Mi cuenta» del modo Gaming.
const accountItems = () => [
  { key: 'fx:subscription', label: fs.mySubscription, route: '/settings', data: { initial: 'fluxerAccount' } },
  { key: 'fx:profiles', label: fs.switchProfile, action: 'account' },
  { key: 'fx:avatars', label: fs.myAvatars, route: '/fluxer/avatars' },
  { key: 'fx:speed', label: fs.speedTest, route: '/settings', data: { initial: 'fluxerSpeedTest' } },
]

// FLUXER: con el modo Gaming el menú lateral se parte en secciones, como en Android:
// «Contenido» tras Buscar, «Logros y juegos», y una raya antes de Mi cuenta y de Ajustes.
const sections = (entries) => {
  const at = (key) => entries.find((e) => e.key === key)
  const first = entries.find((e) => e.key !== 'home' && e.key !== 'search')
  if (first && first.key !== 'fluxerRewards' && first.key !== 'fluxerAccount' && first.key !== 'settings') first.section = fs.menuContent
  const games = at('fluxerRewards')
  if (games) games.section = fs.menuGames
  const account = at('fluxerAccount')
  if (account) account.section = ''
  const settingsEntry = at('settings')
  if (settingsEntry) settingsEntry.section = ''
}

const libraryEntry = (lib) => ({ key: `library:${lib._serverId || ''}:${lib._serverUserId || ''}:${lib.Id}`, view: lib.Id, label: lib.Name, icon: libraryIcon(lib), library: lib })

// The classic bar's order, or with `side` the sidebar's, which moves Watch Parties after Calendar.
// `splitLibraries` lists each library on its own whatever Show Libraries Individually says, and
// `nowPlaying` adds Now Playing last for Reel and Mosaic while music plays. An entry that opens a
// page has a view (the nav section id) and a route, and one that opens something else an action.
export const navEntries = (vis, { side = false, splitLibraries = false, nowPlaying = false } = {}) => {
  const entries = []
  const add = (shown, entry) => {
    if (shown) entries.push(entry)
  }
  const syncPlay = { key: 'syncplay', label: $L('Watch Parties'), icon: 'icons/nav_syncplay.webp', action: 'party', active: vis.watchPartyActive }
  add(true, { key: 'home', view: 'home', label: $L('Home'), icon: 'icons/nav_home.webp', route: '/home' })
  add(true, { key: 'search', view: 'search', label: $L('Search'), icon: 'icons/nav_search.webp', route: '/search' })
  add(vis.showPlatforms, { key: 'fluxerPlatforms', view: 'fluxerPlatforms', label: vis.showPlatforms ? platformsTitle() || fs.platforms : '', icon: 'icons/nav_fluxer_platforms.webp', route: '/fluxer/platforms', ...submenu(vis, 'platforms', fs.allPlatforms, '/fluxer/platforms') }) // FLUXER
  add(!!(vis.menu && vis.menu.sagas.length), { key: 'fluxerSagas', view: 'fluxerSagas', label: fs.sagas, icon: 'icons/nav_collections_bookmark_rounded.webp', route: '/fluxer/sagas', ...submenu(vis, 'sagas', fs.allSagas, '/fluxer/sagas') }) // FLUXER
  add(vis.showUniverses, { key: 'fluxerUniverses', view: 'fluxerUniverses', label: fs.universes, icon: 'icons/nav_fluxer_universes.webp', route: '/fluxer/universes', ...submenu(vis, 'universes', fs.allUniverses, '/fluxer/universes') }) // FLUXER
  add(vis.showTopics, { key: 'fluxerTopics', view: 'fluxerTopics', label: fs.topics, icon: 'icons/nav_fluxer_topics.webp', route: '/fluxer/topics' }) // FLUXER
  add(vis.showShuffle, { key: 'shuffle', label: $L('Surprise me'), icon: 'icons/nav_featured_seasonal_and_gifts.webp', action: 'shuffle' })
  add(vis.showGenres, { key: 'genres', view: 'genres', label: $L('Genres'), icon: 'icons/nav_genres.webp', route: '/genres', ...submenu(vis, 'genres', fs.allGenres, '/genres') }) // FLUXER: submenu
  add(vis.showFavorites, { key: 'favorites', view: 'favorites', label: $L('Favorites'), icon: 'icons/nav_favorites.webp', route: '/favorites' })
  add(vis.showLiveTv, { key: 'livetv', view: 'livetv', label: $L('Live TV'), icon: 'icons/nav_live_tv.webp', route: '/livetv' })
  add(vis.showSyncPlay && !side, syncPlay)
  add(vis.showSeerr, { key: 'discover', view: 'seerr', label: vis.seerrLabel, icon: 'icons/nav_seerr.webp', route: '/seerr' })
  add(vis.showCalendar, { key: 'calendar', view: 'calendar', label: $L('Calendar'), icon: 'icons/nav_calendar_month_rounded.webp', route: '/calendar' })
  add(vis.showSyncPlay && side, syncPlay)
  if (vis.showLibraries && (splitLibraries || vis.librariesIndividually)) {
    vis.navLibraries.forEach((lib) => entries.push(libraryEntry(lib)))
  } else {
    add(vis.showLibraries, { key: 'libraries', label: $L('Libraries'), icon: 'icons/nav_libraries.webp', libraries: vis.navLibraries.map(libraryEntry) })
  }
  add(vis.showMessages, { key: 'messages', label: $L('Messages'), icon: 'icons/nav_messages.webp', action: 'messages', badge: vis.unreadCount })
  add(vis.showFriends, { key: 'friends', label: $L('Friends'), icon: 'icons/nav_friends.webp', action: 'friends', badge: vis.friendsBadge })
  add(vis.showGaming, { key: 'fluxerRewards', view: 'fluxerRewards', label: fs.myAchievements, icon: 'icons/nav_fluxer_rewards.webp', route: '/fluxer/achievements' }) // FLUXER
  add(vis.showQuiz, { key: 'fluxerQuiz', view: 'fluxerQuiz', label: fs.quiz, icon: 'icons/nav_fluxer_quiz.webp', route: '/fluxer/quiz' }) // FLUXER
  add(vis.showGaming && side, { key: 'fluxerAccount', label: fs.myAccount, icon: 'icons/person.webp', libraries: accountItems() }) // FLUXER
  add(true, { key: 'settings', view: 'settings', label: $L('Settings'), icon: 'icons/nav_settings.webp', route: '/settings' })
  add(vis.fluxerRemote, { key: 'fluxerRemote', label: fs.remoteNoticeTitle, icon: 'icons/acc_shield.webp', action: 'fluxerRemote' }) // FLUXER
  add(vis.fluxerUpdate, { key: 'fluxerUpdate', label: fs.updateTo(vis.fluxerUpdate), icon: 'icons/restartAltRounded.webp', action: 'fluxerUpdate' }) // FLUXER
  add(nowPlaying, { key: 'music', label: $L('Now Playing'), icon: 'icons/nav_music_note_rounded.webp', route: '/nowplaying' })
  entries.forEach((e, i) => {
    e.slot = i + 1
  })
  if (vis.showGaming && side) sections(entries) // FLUXER
  return entries
}

// The entry for the page on screen, or Home when the page isn't one the nav lists.
export const currentEntryIndex = (entries, view) => {
  const i = entries.findIndex((e) => e.view && e.view === view)
  return i >= 0 ? i : 0
}

// A badge count reads 9+ past nine, so the circle stays small enough for a collapsed icon.
export const badgeText = (n) => (n > 9 ? '9+' : String(n))
export const badgeWidth = (text) => Math.max(22, text.length * 9 + 12)

// What picking an entry does, shared by every style. `nav` holds the store and router.
export const openEntry = (nav, entry) => {
  if (!entry) return
  const app = shellApp()
  if (entry.library) {
    nav.$store.navSection = entry.library.Id
    nav.$router.to(routeForLibrary(entry.library), { library: entry.library })
    return
  }
  if (entry.action === 'fluxerUpdate') return relaunchToUpdate() // FLUXER
  if (entry.action === 'fluxerRemote') // FLUXER: el usuario puede cortar la asistencia
    return fluxerShow({
      kind: 'card',
      title: fs.remoteNoticeTitle,
      text: fs.assistConnectedText,
      buttons: [{ id: 'keep', label: fs.assistKeep }, { id: 'close', label: fs.assistClose, primary: true }],
      onAnswer: (id) => id === 'close' && import('../../../fluxer/fluxerRemote.js').then((m) => m.endGrant('closed')),
    })
  if (entry.action === 'account') {
    if (app) app.openAccount()
    return
  }
  if (entry.action === 'party') {
    if (app) app.openParty()
    return
  }
  if (entry.action === 'messages') {
    if (app) app.openMessages()
    return
  }
  if (entry.action === 'shuffle') {
    if (app) app.openShuffle()
    return
  }
  if (entry.action === 'friends') {
    nav.$store.navSection = 'settings'
    nav.$router.to('/settings', { initial: 'friends' })
    return
  }
  // Home from Home refreshes the media bar and goes nowhere, and the other pages reopen only when
  // they aren't already showing.
  if (entry.route && nav.$router.currentRoute && nav.$router.currentRoute.path === entry.route) {
    if (entry.route === '/home') browseRefresh({ newMediaBar: true })
    focusActivePage()
    return
  }
  // Home drops the screens opened since and comes back from the history, rather than a second Home
  // being built on top of it.
  if (entry.route === '/home') return goHome(nav)
  if (entry.view) nav.$store.navSection = entry.view
  if (entry.route) nav.$router.to(entry.route, entry.data || {}) // FLUXER: data
}

// The title Mosaic's Home tile shows: the media bar's first title with a backdrop. Home hands the
// bar's items over with setNavFeatured.
let featured = []
export const setNavFeatured = (items) => {
  featured = Array.isArray(items) ? items : []
}
export const navFeatured = () =>
  featured.find((it) => it && (it._externalBackdropUrl || (it.BackdropImageTags && it.BackdropImageTags.length) || (it.ParentBackdropImageTags && it.ParentBackdropImageTags.length))) || null
