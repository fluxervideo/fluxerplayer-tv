// FluxerPlayer: el Inicio nuevo: la pestaña elegida, lo que se ve en los botones (logros y reto de hoy) y a dónde lleva cada uno.
import {createSignal} from 'solid-js';
import {router} from '../app/router.js';
import {getStore} from '../state/store.js';
import * as settings from '../state/settings.js';
import {shellApp} from '../state/shell/shellState.js';
import {browseRefresh} from '../state/browseCache.js';
import {getPosterSizeOptions} from '../pages/Settings/settingsOptions.js';
import {activeOwner, hubMe} from './fluxerHub.js';
import {hubHome, newHomeOn} from './fluxerHubHome.js';
import {fluxerShow} from './fluxerCards.js';
import {gamingEnabled, loadRewards} from './fluxerGaming.js';
import {quizHome, quizOffered} from './fluxerQuiz.js';
import {platformsTitle} from './fluxerRows.js';
import $L from '../services/i18n.js';
import {fs} from './fluxerStrings.js';

// ── Pestañas ───────────────────────────────────────────────────────────────

const [tab, setTab] = createSignal('all');
export {tab as homeTab};
export const pickTab = (id) => setTab(id);

const inTab = (item, which) => (which === 'movies' ? item.Type === 'Movie' : ['Series', 'Season', 'Episode'].includes(item.Type));
const ONLY_FOR_YOU = ['profile', 'play', 'shortcuts', 'topics'];
const filtered = new WeakMap();

/** La fila con lo de la pestaña; null si no le queda nada. */
export const rowInTab = (row, which) => {
	if (row.fluxerPanel === 'profile' && !gamingEnabled()) return null;
	if (which === 'all' || row.isPlaceholder || row.fluxerAd || row.fluxerPanel === 'genres') return row;
	if (row.isWatchPartyRow) return row;
	if (ONLY_FOR_YOU.includes(row.fluxerPanel)) return null;
	const kept = filtered.get(row);
	if (kept && kept.which === which) return kept.row;
	const items = (row.items || []).filter((item) => inTab(item, which));
	const out = !items.length ? null : items.length === row.items.length ? row : {...row, items, hasMore: false};
	filtered.set(row, {which, row: out});
	return out;
};

// ── Lo que se ve en los botones ────────────────────────────────────────────

const EXTRAS_MS = 15 * 60 * 1000;
const QUIZ_MS = 20 * 1000;
const [extras, setExtras] = createSignal({owner: '', achievements: null, worn: null, daily: null, group: null});
export {extras as homeExtras};
let readAt = 0;
let quizAt = 0;

const put = (owner, patch) => {
	if (owner !== activeOwner()) return;
	setExtras({...(extras().owner === owner ? extras() : {achievements: null, worn: null, daily: null, group: null}), ...patch, owner});
};

const readRewards = async (owner) => {
	const data = await loadRewards();
	if (!data) return;
	const eq = data.equipped || {};
	const badge = (eq.badges || [])[0] || null;
	put(owner, {
		achievements: {owned: data.achievements.filter((a) => a.owned).length, total: data.achievements.length},
		worn: {title: eq.title || '', badge: badge && badge.image_url || '', frame: badge ? badge.frame_url || data.frames[badge.rarity] || '' : ''}
	});
};

/** Al enseñar el Inicio: los logros cada cuarto de hora y el reto también al volver de jugar. */
export const refreshHomeExtras = (force) => {
	const owner = activeOwner();
	if (!owner || !newHomeOn()) return;
	const now = Date.now();
	if (force || extras().owner !== owner || now - readAt > EXTRAS_MS) {
		readAt = now;
		if (gamingEnabled()) readRewards(owner).catch(() => {});
		hubMe().then((me) => me && put(owner, {group: ((me.customer && me.customer.groups) || [])[0] || null})).catch(() => {});
	}
	if (quizOffered() && (force || now - quizAt > QUIZ_MS)) {
		quizAt = now;
		quizHome().then((home) => put(owner, {daily: home.daily && home.daily.status === 'done' && home.daily.game ? home.daily.game.score : null})).catch(() => {});
	}
};

// ── A dónde lleva cada cosa ────────────────────────────────────────────────

const go = (view, route, data) => () => {
	if (view) getStore().navSection = view;
	router.to(route, data || {});
};

/** El menú de la rueda; sin `all`, solo ordenar y el tamaño (o solo el tamaño, `size`). `held`: se abre con OK aún pulsado. */
export const openGear = (all = true, size = false, held = false, side = false) => fluxerShow({kind: 'gear', settings: all, arrange: !size, held, side});
export const openArrange = (key) => router.to('/fluxer/arrange', key ? {key} : {});

export const sizeOptions = getPosterSizeOptions;
export const cardSize = () => settings.get('homeRowsPosterSize') || 'default';
export const setCardSize = (value) => settings.set('homeRowsPosterSize', value);

export const reloadHome = () => {
	refreshHomeExtras(true);
	browseRefresh({newMediaBar: true});
};

/** El menú del avatar: lo de la cuenta. */
export const openProfileMenu = () => {
	const items = [
		{id: 'subscription', icon: 'person', label: fs.mySubscription, run: go('settings', '/settings', {initial: 'fluxerAccount'})},
		{id: 'profiles', icon: 'person_add_alt_outlined', label: fs.switchProfile, run: () => shellApp() && shellApp().openAccount()}
	];
	if (gamingEnabled()) items.push({id: 'avatars', icon: 'palette', label: fs.myAvatars, run: go('', '/fluxer/avatars')});
	items.push(
		{id: 'speed', icon: 'speed_rounded', label: fs.speedTest, run: go('settings', '/settings', {initial: 'fluxerSpeedTest'})},
		{id: 'refresh', icon: 'refresh', label: fs.homeReload, run: reloadHome}
	);
	fluxerShow({
		kind: 'homeMenu', title: fs.homeProfile, items,
		onAnswer: (id) => {
			const item = items.find((it) => it.id === id);
			if (item) setTimeout(item.run, 0);
		}
	});
};

const hasLibraries = () => (getStore().libraries || []).length > 0;

export const homeLinks = {
	platforms: () => ((hubHome() || {}).platforms || []).length ? {id: 'platforms', label: platformsTitle() || fs.platforms, icon: 'icons/nav_fluxer_platforms.webp', color: '#1e6fd9ff', ink: '#ffffffff', open: go('fluxerPlatforms', '/fluxer/platforms')} : null,
	sagas: () => ({id: 'sagas', label: fs.sagas, icon: 'icons/nav_collections_bookmark_rounded.webp', color: '#e6e0ffff', ink: '#4327a0ff', open: go('fluxerSagas', '/fluxer/sagas')}),
	universes: () => ((hubHome() || {}).universes === true ? {id: 'universes', label: fs.universes, icon: 'icons/nav_fluxer_universes.webp', color: '#0b6e7fff', ink: '#ffffffff', open: go('fluxerUniverses', '/fluxer/universes')} : null),
	libraries: () => (hasLibraries() ? {id: 'libraries', label: $L('Libraries'), icon: 'icons/nav_libraries.webp', color: '#fdf6ecff', ink: '#b81d33ff', open: go('', '/fluxer/libraries')} : null),
	genres: () => (settings.get('showGenresButton') === false ? null : {id: 'genres', label: $L('Genres'), icon: 'icons/nav_genres.webp', color: '#1e8e4fff', ink: '#ffffffff', open: go('genres', '/genres')}),
	topics: () => ((hubHome() || {}).topics === true ? {id: 'topics', label: fs.topics, icon: 'icons/nav_fluxer_topics.webp', color: '#c75a0cff', ink: '#ffffffff', open: go('fluxerTopics', '/fluxer/topics')} : null),
	favorites: () => (settings.get('showFavoritesButton') === false ? null : {id: 'favorites', label: $L('Favorites'), icon: 'icons/nav_favorites.webp', color: '#a31228ff', ink: '#ffffffff', open: go('favorites', '/favorites')}),
	search: () => ({id: 'search', label: $L('Search'), icon: 'icons/nav_search.webp', open: go('search', '/search')}),
	account: () => ({id: 'account', label: fs.myAccount, icon: 'icons/person.webp', color: '#2a3b5fff', ink: '#ffffffff', open: go('settings', '/settings', {initial: 'fluxerAccount'})}),
	gear: () => ({id: 'settings', label: $L('Settings'), icon: 'icons/nav_settings.webp', color: '#15233fff', ink: '#ffffffff', open: () => openGear(true)}),
	edit: () => ({id: 'edit', label: fs.editHome, icon: 'icons/core_edit.webp', color: '#3a3f4bff', ink: '#ffffffff', open: () => openGear(false)})
};

// ── Los botones de cada fila ───────────────────────────────────────────────

const WHITE = '#ffffffff';
const COLORS = ['#d7263dff', '#b06f00ff', '#5b2a86ff', '#1e6fd9ff', '#d1408aff', '#8a4b2dff', '#0e8074ff', '#3f7f2cff'];
const GENRE_ICONS = [
	[/ficci|sci-fi|science fic/, 'rocket'], [/acci|action/, 'fire'], [/avent|advent/, 'travel'], [/comed/, 'smile'], [/terror|horror/, 'ghost'],
	[/anima|anime/, 'brush'], [/document/, 'nature'], [/famil|infant|kids|children/, 'child'], [/drama/, 'art'], [/romance|rom[aá]nt/, 'heart'],
	[/crim|policia/, 'crime'], [/mister|myster|suspen|thriller|intriga/, 'search'], [/m[uú]sic/, 'music'], [/hist[oó]r/, 'castle'], [/guerra|war|b[eé]lic/, 'bolt'],
	[/fantas/, 'star'], [/deport|sport/, 'sports'], [/western|oeste/, 'sun'], [/reality|talk|televis|tv/, 'tv']
];
const genreIcon = (name) => {
	const text = String(name || '').toLowerCase();
	const found = GENRE_ICONS.find(([words]) => words.test(text));
	return `icons/fluxer/${found ? found[1] : 'film'}.webp`;
};

const profileTiles = () => {
	const {achievements: done} = extras();
	const known = done && done.total > 0;
	return [
		{id: 'me', me: true, label: (getStore().user || {}).Name || '', color: '#15233fff', ink: WHITE, grow: 1.6, open: go('fluxerRewards', '/fluxer/achievements')},
		{id: 'achievements', label: fs.myAchievements, subtitle: known ? fs.homeProgress(done.owned, done.total) : fs.homeAchievementsHint, part: known ? done.owned / done.total : null, icon: 'icons/fluxer/trophy.webp', color: '#ffc83cff', ink: '#33240aff', open: go('fluxerRewards', '/fluxer/rewards')},
		{id: 'avatars', label: fs.myAvatars, subtitle: fs.homeAvatarsHint, icon: 'icons/fluxer/face.webp', color: '#1e6fd9ff', ink: WHITE, open: go('', '/fluxer/avatars')},
		{id: 'rewards', label: fs.rewardsMenu, subtitle: fs.homeRewardsHint, icon: 'icons/nav_featured_seasonal_and_gifts.webp', color: '#c23a72ff', ink: WHITE, open: go('fluxerRewards', '/fluxer/achievements')}
	];
};

const playTiles = () => {
	const out = [];
	if (settings.get('showShuffleButton') !== false) out.push({id: 'surprise', label: $L('Surprise me'), subtitle: fs.homeSurpriseHint, icon: 'icons/fluxer/surprise.webp', color: '#c23a72ff', ink: WHITE, open: () => shellApp() && shellApp().openShuffle()});
	if (quizOffered()) out.push({id: 'quiz', label: fs.quiz, subtitle: extras().daily == null ? fs.homeQuizHint : fs.homeDaily(extras().daily), icon: 'icons/fluxer/game.webp', color: '#7038ccff', ink: WHITE, open: go('fluxerQuiz', '/fluxer/quiz')});
	if (out.length > 1) out[0].grow = 1.2;
	return out;
};

const genreTiles = (items) => items.slice(0, 24).map((g, i) => ({
	id: g.Id, label: g.Name, icon: genreIcon(g.Name), color: COLORS[i % COLORS.length], ink: WHITE,
	open: go('', `/genrebrowse/${g.Id}`, {genre: {id: g.Id, name: g.Name, itemCount: g.ChildCount || 0, backdropUrl: '', _unifiedGenre: true, _names: g._names}})
})).concat([{id: 'all', label: fs.homeAllGenres, icon: 'icons/home_grid_view_rounded.webp', color: '#3a3f4bff', ink: WHITE, open: go('genres', '/genres')}]);

const topicTiles = (items) => items.map(({topic}, i) => ({
	id: String(topic.id), label: topic.name, subtitle: topic.subtopics.map((sub) => sub.name).filter(Boolean).slice(0, 4).join(' · '),
	image: topic.cardImage, icon: (topic.subtopics[0] || {}).icon, color: COLORS[i % COLORS.length], ink: WHITE,
	open: go('fluxerTopics', '/fluxer/topics', {topic: topic.id})
}));

/** Los botones de una fila de ese tipo: {id, label, subtitle, icon, image, color, ink, part, grow, open}. */
export const homeTiles = (kind, items) => {
	if (kind === 'profile') return profileTiles();
	if (kind === 'play') return playTiles();
	if (kind === 'genres') return genreTiles(items);
	if (kind === 'topics') return topicTiles(items);
	return ['libraries', 'platforms', 'sagas', 'universes', 'genres', 'topics', 'favorites', 'account', 'gear', 'edit'].map((id) => homeLinks[id]()).filter(Boolean);
};
