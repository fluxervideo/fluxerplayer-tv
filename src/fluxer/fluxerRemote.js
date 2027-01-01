// FluxerPlayer: control remoto desde el Hub. Las órdenes llegan por la sesión
// del servidor (un SendString con el argumento «FluxerRemote»); mientras
// alguien mira esta tele en el Hub, la app le manda su estado: pantalla,
// ajustes y datos del aparato. Cambiar algo desde aquí es como cambiarlo en
// la app.

import * as settings from '../state/settings.js';
import * as jellyfinApi from '../services/jellyfinApi.js';
import {serverLogger} from '../services/serverLogger.js';
import {router} from '../app/router.js';
import {scheduleUpdateCheck} from '../state/shell/update.js';
import {getPlatform} from '../platform.js';
import {fluxerSearch, fluxerWake, handleMessage} from '../services/remoteControl.js';
import {showSaverNow} from '../state/shell/idle.js';
import {createRemoteSearch} from '../services/remoteSearch.js';
import {activeOwner, appRequest, hubPostJpeg} from './fluxerHub.js';
import {startLive, stopLive} from './fluxerLive.js';
import {isLockedSetting} from './fluxerSettings.js';
import {refreshHubHome} from './fluxerHubHome.js';
import {shell} from '../state/shell/shellState.js';
import {removeSavedServer, switchUser} from '../state/auth.js';
import {flushSettingsPush} from '../state/settingsSync.js';
import {enterApp} from '../state/shell/gate.js';
import {getActiveServer, getAllServersArray, getUniqueServers} from '../services/multiServerManager.js';
import {completeLogin, deviceField, pollLogin, removeUser, sessionFromHub, signOut} from './fluxerLogin.js';
import {fluxerUsers, ownerKey} from './fluxerStore.js';
import {remoteApplyTheme, remoteCurrentTheme, remoteThemes} from './fluxerThemes.js';
import {navEntries, navVisibility, openEntry} from '../ui/components/nav/navEntries.js';
import {getStore} from '../state/store.js';
import {fs} from './fluxerStrings.js';
import {directIsAnonymous, startDirect} from './fluxerDirect.js';
import {installRequest, lastReportSignedIn, reportInstall} from './fluxerInstall.js';
import {saverCategoryId, saverCategoryOptions, saverOptions, saverStyle, saverVideoId, saverVideoOptions} from './fluxerSaver.js';
import {fluxerShow, removeCard} from './fluxerCards.js';
import {checkForUpdates, downloadOtaUpdate} from '../services/versionChecker.js';
import {canUpdateItself, hasRoom, relaunchToUpdate} from './fluxerUpdate.js';

/** Lo que entiende esta versión; el Hub solo manda órdenes a quien lo ha dicho (hello). */
export const PROTOCOL = 7;

const MAX_TEXT = 500;
const HEARTBEAT = 20000;

const version = () => process.env.REACT_APP_VERSION || '0.0.0';

let watchUntil = 0;
let beat = null;
let debounce = null;
let unlisten = null;
let lastRoute = null;
let helloFor = null;
let savedThemes = null;

const MAX_SHOT = 2900 * 1024;

const watched = () => Date.now() < watchUntil;
const route = () => {
	try {
		return (router.state && router.state.path) || null;
	} catch (e) {
		return null;
	}
};

/** Al abrir la sesión: le dice al Hub que esta tele acepta órdenes. Una vez por usuario. */
export const remoteHello = async (attempt = 0) => {
	const deviceId = jellyfinApi.getDeviceId();
	const owner = activeOwner();
	if (!deviceId || (owner && helloFor === owner)) return;
	const ok = owner && await appRequest('remote/hello', {
		method: 'POST',
		quiet: true,
		body: {device_id: deviceId, protocol: PROTOCOL, app_version: version(), platform: getPlatform()}
	});
	if (ok) {
		helloFor = owner;
		// Protocolo 3: las órdenes llegan directas del Hub (fluxerDirect.js).
		if (ok.direct) startDirect(ok.direct, deviceId, owner);
	} else if (attempt < 3) {
		// Al entrar puede que el token del Hub aún no esté.
		setTimeout(() => remoteHello(attempt + 1), 30000 * (attempt + 1));
	}
};

/** Sin sesión abierta: el Hub maneja la app por su instalación (protocolo 6). */
const anonymous = () => !activeOwner();

/** Al Hub: con sesión, por la cuenta; sin ella, por la instalación. */
const post = (path, body) => {
	if (!anonymous()) return appRequest(`remote/${path}`, {method: 'POST', quiet: true, body});
	const rest = {...body};
	delete rest.device_id;
	return installRequest(path, rest);
};

/**
 * La instalación, al Hub (al abrir la app y en la pantalla de entrar; el
 * usuario no ve nada). Sin sesión, abre el canal de la instalación.
 */
export const reportInstallation = async ({onlyIfChanged = false} = {}) => {
	if (onlyIfChanged && lastReportSignedIn() === false && directIsAnonymous()) return;
	const device = jellyfinApi.getDeviceInfo() || {};
	const {direct} = await reportInstall({
		// Igual que al pedir código (app-login/start): el mismo aparato en Emby.
		device_id: device.deviceId ? deviceField(device.deviceId, 100) : undefined,
		device_name: device.deviceName ? deviceField(device.deviceName, 80) : undefined,
		client_name: device.appName ? deviceField(device.appName, 60) : undefined,
		app_version: version(),
		platform: getPlatform(),
		os: typeof navigator !== 'undefined' ? String(navigator.userAgent || '').slice(0, 120) : undefined,
		ui: 'tv',
		channel: settings.get('fluxerBetaUpdates') ? 'beta' : 'stable',
		protocol: PROTOCOL
	});
	const deviceId = jellyfinApi.getDeviceId();
	if (direct && deviceId && anonymous()) startDirect(direct, deviceId, null);
};

const secret = (key) => key.toLowerCase().indexOf('apikey') >= 0;

const typeOf = (value) => {
	if (typeof value === 'boolean') return 'bool';
	if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'num';
	if (Array.isArray(value)) return 'list';
	return 'text';
};

const scalar = (v) => v === null || ['string', 'number', 'boolean'].indexOf(typeof v) >= 0;

// El salvapantallas: listas con sus nombres (los vídeos cambian en el Hub).
const SAVER = {
	fluxerSaver: {value: saverStyle, options: () => saverOptions()},
	fluxerSaverCategory: {value: saverCategoryId, options: () => saverCategoryOptions()},
	fluxerSaverVideo: {value: saverVideoId, options: (all) => saverVideoOptions({settings: all})}
};

const saverEntry = (key, all) => {
	const options = SAVER[key].options(all);
	const labels = {};
	options.forEach((o) => { labels[o.value] = o.label; });
	const entry = {k: key, t: 'enum', v: SAVER[key].value(all), o: options.map((o) => o.value), ol: labels};
	if (isLockedSetting(key)) entry.l = true;
	return entry;
};

const currentSettings = () => {
	const all = settings.all();
	const list = [];
	Object.keys(all).forEach((key) => {
		if (secret(key) || key === 'fluxerOwner') return;
		if (SAVER[key]) {
			list.push(saverEntry(key, all));
			return;
		}
		let value = all[key];
		if (Array.isArray(value) ? !value.every(scalar) : !scalar(value) || value === null) return;
		let readOnly = false;
		if (typeof value === 'string' && value.length > MAX_TEXT) {
			value = value.slice(0, MAX_TEXT);
			readOnly = true;
		}
		if (Array.isArray(value) && JSON.stringify(value).length > MAX_TEXT) {
			value = value.slice(0, 20);
			readOnly = true;
		}
		const entry = {k: key, t: typeOf(value), v: value};
		if (isLockedSetting(key)) entry.l = true;
		if (readOnly) entry.ro = true;
		list.push(entry);
	});
	return list;
};

/** Cambia un ajuste como si lo cambiara el usuario (se guarda y se sincroniza como siempre). */
const setSetting = (key, value) => {
	if (typeof key !== 'string' || secret(key)) return 'invalid';
	const all = settings.all();
	if (!Object.prototype.hasOwnProperty.call(all, key)) return 'unknown';
	if (isLockedSetting(key)) return 'locked';
	if (SAVER[key] && !SAVER[key].options(all).some((o) => o.value === value)) return 'invalid';
	const current = all[key];
	if (typeof current === 'boolean' && typeof value !== 'boolean') return 'invalid';
	if (typeof current === 'number' && (typeof value !== 'number' || !isFinite(value))) return 'invalid';
	if (typeof current === 'string' && (typeof value !== 'string' || value.length > 4000)) return 'invalid';
	if (Array.isArray(current) && !(Array.isArray(value) && value.length <= 100 && value.every(scalar))) return 'invalid';
	if (current !== null && typeof current === 'object' && !Array.isArray(current)) return 'invalid';
	settings.set(key, value);
	return null;
};

const NAV = {home: '/home', search: '/search', settings: '/settings', favorites: '/favorites'};

const navigate = (to, item) => {
	fluxerWake();
	if (to === 'back') {
		router.back();
		return null;
	}
	if (to === 'item') {
		if (typeof item !== 'string' || !item || item.length > 100) return 'invalid';
		router.to(`/details/${encodeURIComponent(item)}`);
		return null;
	}
	if (to === 'search' && typeof item === 'string' && item.trim()) {
		// Con texto, la búsqueda ya hecha (como si lo hubiera escrito).
		if (item.length > 100) return 'invalid';
		const search = createRemoteSearch(null);
		search.receive({String: item.trim()});
		fluxerSearch(search);
		return null;
	}
	if (!NAV[to]) return 'unknown';
	router.to(NAV[to]);
	return null;
};

/** Los favoritos de la cuenta abierta, con lo justo para listarlos y abrir su ficha. */
const favoritesList = async () => {
	try {
		const res = await jellyfinApi.api.getFavorites(300);
		return ((res && res.Items) || []).map((i) => ({
			id: String(i.Id || ''),
			name: String(i.Name || ''),
			type: String(i.Type || ''),
			year: i.ProductionYear || undefined,
			series: i.SeriesName || undefined,
			season: i.ParentIndexNumber ?? undefined,
			episode: i.IndexNumber ?? undefined
		}));
	} catch (e) {
		return [];
	}
};

const action = async (name) => {
	switch (name) {
		case 'reload_home':
			await refreshHubHome();
			return null;
		case 'check_update':
			scheduleUpdateCheck();
			return null;
		case 'install_update':
			return installUpdate();
		case 'clear_cache':
			await clearCache();
			return null;
		case 'clear_data':
			return clearData();
		case 'wake':
			fluxerWake();
			return null;
		case 'screensaver':
			return showSaverNow() ? null : 'failed';
		case 'system':
			return null;
		case 'send_logs': {
			const ok = await post('logs', {device_id: jellyfinApi.getDeviceId(), log: String(serverLogger.exportText() || '').slice(-900000)});
			return ok ? null : 'failed';
		}
		default:
			// La caché de imágenes la lleva el navegador de la tele.
			return 'unknown';
	}
};

// --- Captura, temas y cuentas ---------------------------------------------

/**
 * Una foto de lo que pinta la app (no del sistema: sin permisos). El lienzo se borra tras cada pintado: se pinta uno a propósito
 * y se lee en ese mismo momento. El vídeo va por debajo y sale en negro.
 */
const screenshot = async () => {
	const renderer = typeof window !== 'undefined' && window.__moonfin ? window.__moonfin.renderer : null;
	const canvas = (renderer && renderer.canvas) || document.querySelector('canvas');
	if (!renderer || !canvas || !renderer.stage || typeof renderer.stage.drawFrame !== 'function') return 'unsupported';
	let data = null;
	for (const width of [1280, 800]) {
		const out = document.createElement('canvas');
		out.width = width;
		out.height = Math.round((width * canvas.height) / canvas.width) || Math.round(width * 9 / 16);
		const g = out.getContext('2d');
		g.fillStyle = '#000';
		g.fillRect(0, 0, out.width, out.height);
		try {
			renderer.stage.requestRender();
			renderer.stage.drawFrame();
			g.drawImage(canvas, 0, 0, out.width, out.height);
		} catch (e) {
			return 'unsupported';
		}
		data = String(out.toDataURL('image/jpeg', 0.75)).replace(/^data:image\/jpeg;base64,/, '');
		if (data.length <= MAX_SHOT) break;
		data = null;
	}
	if (!data) return 'too_big';
	const ok = await post('screenshot', {device_id: jellyfinApi.getDeviceId(), mime: 'image/jpeg', data});
	return ok ? null : 'failed';
};

const themesList = async () => {
	const {list, saved} = await remoteThemes();
	savedThemes = saved;
	return list;
};

/** Las cuentas de Fluxer de esta tele (las de «¿Quién va a ver?»), con la abierta. */
const accountsList = async () => {
	const [all, fluxer, active] = await Promise.all([getAllServersArray(), fluxerUsers(), getActiveServer()]);
	return all
		.filter((e) => fluxer.includes(ownerKey(e.url, e.userId)))
		.slice(0, 20)
		.map((e) => ({
			id: `${e.serverId}:${e.userId}`,
			name: e.username || '',
			server: e.name || '',
			active: Boolean(active) && active.serverId === e.serverId && active.userId === e.userId
		}));
};

// --- Menú -----------------------------------------------------------------

// Lo mismo que el menú de la app, con cada biblioteca suelta. Sin los avisos (actualizar, asistencia).
const menuEntries = () => {
	const store = getStore();
	if (!store) return [];
	const out = [];
	navEntries(navVisibility(store), {side: true}).forEach((e) => {
		if (e.key === 'fluxerUpdate' || e.key === 'fluxerRemote') return;
		if (e.libraries) e.libraries.forEach((l) => out.push(l));
		else out.push(e);
	});
	return out;
};

/** Para el Hub: un botón por opción del menú y del de perfil. */
const menuList = () => [
	...menuEntries().map((e) => ({id: e.key, label: String(e.label || e.key), group: 'menu'})),
	{id: 'profile', label: fs.profileMenu, group: 'profile'},
	{id: 'add_user', label: fs.addUser, group: 'profile'}
];

/** Abre una opción del menú como si la pulsara el usuario. */
const menuOpen = (id) => {
	if (typeof id !== 'string' || !id || id.length > 200) return 'invalid';
	fluxerWake();
	const nav = {$store: getStore(), $router: router};
	if (id === 'profile') {
		openEntry(nav, {action: 'account'});
		return null;
	}
	if (id === 'add_user') {
		router.to('/login', {mode: 'addUser'}, {inHistory: false});
		return null;
	}
	const entry = menuEntries().find((e) => e.key === id);
	if (!entry) return 'unknown';
	openEntry(nav, entry);
	return null;
};

const goIn = () => setTimeout(() => router.to('/', {resume: true}, {inHistory: false}), 0);

/** Abre otra cuenta guardada, como al elegirla en el menú de cuenta. */
const switchAccount = async (id) => {
	const account = (await accountsList()).find((a) => a.id === id);
	if (!account) return 'unknown';
	if (account.active) return null;
	const all = await getAllServersArray();
	const entry = all.find((e) => `${e.serverId}:${e.userId}` === id);
	if (!entry) return 'unknown';
	fluxerWake();
	await flushSettingsPush().catch(() => {});
	if (await switchUser(entry.serverId, entry.userId).catch(() => false)) {
		goIn();
		return null;
	}
	const session = await sessionFromHub(ownerKey(entry.url, entry.userId)).catch(() => null);
	if (!session || !(await completeLogin(session).catch(() => false))) return 'failed';
	await enterApp(router);
	return null;
};

/** Una cuenta nueva ya aceptada en el Hub para esta tele: se recoge con el secreto y se entra. */
const addAccount = async (secretValue) => {
	if (typeof secretValue !== 'string' || !secretValue || secretValue.length > 200) return 'invalid';
	const poll = await pollLogin(secretValue);
	if (poll.status !== 'approved' || !poll.session) return 'expired';
	fluxerWake();
	await flushSettingsPush().catch(() => {});
	if (!(await completeLogin(poll.session).catch(() => false))) return 'failed';
	await enterApp(router);
	return null;
};

// --- Pantallas, reproducir y títulos (protocolo 5) --------------------------

/** Abre una pantalla de Fluxer: la recarga (con el método y el importe, si vienen), el test de velocidad, la cuenta o avisar de un problema. */
const openScreen = async (command) => {
	fluxerWake();
	switch (command.name) {
		case 'recharge': {
			const method = typeof command.method === 'string' && command.method && command.method.length <= 40 ? command.method : null;
			const amount = typeof command.amount === 'number' && command.amount > 0 && command.amount <= 1000 ? command.amount : null;
			router.to('/settings', {initial: 'fluxerRecharge', initialData: {preMethod: method, preAmount: amount}});
			return null;
		}
		case 'speed_test':
			router.to('/settings', {initial: 'fluxerSpeedTest'});
			return null;
		case 'account':
			router.to('/settings');
			return null;
		case 'report': {
			const item = await loadItem(command.item);
			if (!item) return 'unknown';
			fluxerShow({kind: 'report', item});
			return null;
		}
		default:
			return 'unknown';
	}
};

const loadItem = async (id) => {
	if (typeof id !== 'string' || !id || id.length > 100) return null;
	return jellyfinApi.api.getItem(id).catch(() => null);
};

const itemsOf = (res) => (res && Array.isArray(res.Items) ? res.Items : []);

/** Reproduce un título por donde se quedó (o desde el principio). Una serie, por el episodio que toca; una temporada, por el primero sin ver. */
const play = async (id, fromStart) => {
	const item = await loadItem(id);
	if (!item) return 'unknown';
	let target = item;
	if (item.Type === 'Series' || item.Type === 'Season') {
		const seriesId = item.Type === 'Series' ? item.Id : item.SeriesId;
		if (!seriesId) return 'unknown';
		let next = null;
		if (item.Type === 'Series') next = itemsOf(await jellyfinApi.api.getNextUp(1, seriesId).catch(() => null))[0] || null;
		if (!next) {
			const episodes = itemsOf(await jellyfinApi.api.getEpisodes(seriesId, item.Type === 'Season' ? item.Id : null).catch(() => null));
			next = episodes.find((e) => !(e.UserData && e.UserData.Played)) || episodes[0] || null;
		}
		if (!next) return 'unknown';
		target = next;
	}
	const data = target.UserData || {};
	const ticks = fromStart || data.Played ? 0 : Number(data.PlaybackPositionTicks) || 0;
	fluxerWake();
	handleMessage({MessageType: 'Play', Data: {ItemIds: [String(target.Id || id)], StartPositionTicks: ticks > 0 ? ticks : undefined, PlayCommand: 'PlayNow'}});
	return null;
};

/** Visto / no visto y favorito / no favorito, como en la ficha. */
const mark = async (id, played, favorite) => {
	if (typeof id !== 'string' || !id || id.length > 100) return 'invalid';
	if (typeof played !== 'boolean' && typeof favorite !== 'boolean') return 'invalid';
	if (typeof played === 'boolean') await jellyfinApi.api.setWatched(id, played);
	if (typeof favorite === 'boolean') await jellyfinApi.api.setFavorite(id, favorite);
	return null;
};

const brief = (i, next = false) => {
	const data = i.UserData || {};
	const out = {
		id: String(i.Id || ''),
		name: String(i.Name || ''),
		type: String(i.Type || ''),
		year: i.ProductionYear || undefined,
		series: i.SeriesName || undefined,
		season: i.ParentIndexNumber ?? undefined,
		episode: i.IndexNumber ?? undefined,
		played: Boolean(data.Played),
		percent: typeof data.PlayedPercentage === 'number' ? Math.round(data.PlayedPercentage) : undefined
	};
	if (next) out.next = true;
	return out;
};

/** Listas para elegir qué reproducir: «Seguir viendo» (a medias y los siguientes episodios) o los episodios de una serie. */
const browse = async (what, id) => {
	if (what === 'resume') {
		const [resume, next] = await Promise.all([jellyfinApi.api.getResumeItems(40), jellyfinApi.api.getNextUp(40)]);
		const ids = new Set(itemsOf(resume).map((i) => i.Id));
		return [null, {resume: [...itemsOf(resume).map((i) => brief(i)), ...itemsOf(next).filter((i) => !ids.has(i.Id)).map((i) => brief(i, true))]}];
	}
	if (what === 'episodes') {
		const item = await loadItem(id);
		if (!item) return ['unknown', null];
		const seriesId = item.Type === 'Series' ? item.Id : item.SeriesId;
		if (!seriesId) return ['unknown', null];
		const episodes = itemsOf(await jellyfinApi.api.getEpisodes(seriesId));
		return [null, {episodes: {
			series_id: String(seriesId),
			series: item.Type === 'Series' ? item.Name : item.SeriesName,
			items: episodes.slice(0, 500).map((e) => brief(e))
		}}];
	}
	return ['unknown', null];
};

// --- Cuentas y servidores (protocolo 5) -------------------------------------

/** Los servidores guardados en la tele. */
const serversList = async () => {
	const [unique, all, active] = await Promise.all([getUniqueServers(), getAllServersArray(), getActiveServer()]);
	return unique.slice(0, 20).map((s) => ({
		id: s.serverId,
		name: s.name || '',
		users: all.filter((e) => e.serverId === s.serverId && e.userId).length,
		active: Boolean(active) && active.serverId === s.serverId
	}));
};

/** Quita una cuenta guardada que no es la abierta, como «Quitar» en «¿Quién va a ver?». */
const removeAccount = async (id) => {
	const account = (await accountsList()).find((a) => a.id === id);
	if (!account) return 'unknown';
	if (account.active) return 'active';
	const entry = (await getAllServersArray()).find((e) => `${e.serverId}:${e.userId}` === id);
	if (!entry) return 'unknown';
	await removeUser(entry);
	return null;
};

/** Quita un servidor que no es el abierto, con sus cuentas. */
const removeServerById = async (id) => {
	if (typeof id !== 'string' || !id) return 'unknown';
	const servers = await serversList();
	const server = servers.find((s) => s.id === id);
	if (!server) return 'unknown';
	if (server.active) return 'active';
	for (const entry of (await getAllServersArray()).filter((e) => e.serverId === id && e.userId)) {
		await removeUser(entry).catch(() => {});
	}
	await removeSavedServer(id);
	return null;
};

/** Cierra la sesión abierta. Se contesta antes: luego el Hub ya no puede hablar con esta sesión. */
const signOutNow = () => {
	setTimeout(() => {
		signOut().catch(() => {});
	}, 2000);
	return null;
};

// --- Actualizar y datos (protocolo 5) ---------------------------------------

/** Busca versión nueva (aunque estén apagados los avisos), la descarga y reinicia con ella. Se contesta antes de reiniciar. */
const installUpdate = async () => {
	if (!canUpdateItself()) return 'unsupported';
	const next = await checkForUpdates(true, {includeDismissed: true}).catch(() => null);
	if (!next) return 'no_update';
	if (!next.ota) return 'unsupported';
	fluxerWake();
	const restart = () => setTimeout(relaunchToUpdate, 1500);
	if (next.ota.ready) {
		restart();
		return null;
	}
	// Sin sitio para dos versiones, el cargador borra la que está en marcha: entonces, la ventana de siempre.
	if (!(await hasRoom(next.ota.manifest))) {
		window.dispatchEvent(new Event('moonfin:show-update'));
		return null;
	}
	downloadOtaUpdate(next.ota.manifest, () => {}).then(() => {
		shell.fluxerUpdate = next.latestVersion;
		restart();
	}, (e) => console.warn('[VERSION] Download from the Hub failed:', e));
	return null;
};

const TEMPORARY = ['_cache', '_temp', '_preview'];

/** Vacía las cachés guardadas y recarga el inicio. La sesión y los ajustes se quedan. */
const clearCache = async () => {
	try {
		const keys = [];
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i);
			if (key && TEMPORARY.some((t) => key.includes(t))) keys.push(key);
		}
		keys.forEach((k) => localStorage.removeItem(k));
	} catch (e) { /* sin almacenamiento */ }
	try {
		if (typeof caches !== 'undefined') await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
	} catch (e) { /* sin caché */ }
	await refreshHubHome();
};

/** Borra los datos de la app (cuentas, ajustes y cachés) y la vuelve a abrir. La versión descargada se queda. */
const clearData = () => {
	setTimeout(async () => {
		for (const entry of await getAllServersArray().catch(() => [])) {
			if (entry.userId) await removeUser(entry).catch(() => {});
		}
		try {
			const keys = [];
			for (let i = 0; i < localStorage.length; i++) {
				const key = localStorage.key(i);
				if (key && !key.startsWith('moonfin_update')) keys.push(key);
			}
			keys.forEach((k) => localStorage.removeItem(k));
			sessionStorage.clear();
		} catch (e) { /* sin almacenamiento */ }
		relaunchToUpdate();
	}, 1000);
	return null;
};

const tryGet = (fn) => {
	try {
		const v = fn();
		return v === undefined || v === '' ? null : v;
	} catch (e) {
		return null;
	}
};

const systemInfo = async () => {
	const nav = typeof navigator !== 'undefined' ? navigator : {};
	const conn = nav.connection || {};
	const info = {
		app_version: version(),
		platform: getPlatform(),
		ui: 'tv',
		screen: tryGet(() => `${window.screen.width}×${window.screen.height}`),
		viewport: tryGet(() => `${window.innerWidth}×${window.innerHeight}`),
		pixel_ratio: tryGet(() => window.devicePixelRatio),
		locale: tryGet(() => nav.language),
		timezone: tryGet(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
		ram_mb: tryGet(() => (nav.deviceMemory ? nav.deviceMemory * 1024 : null)),
		cpus: tryGet(() => nav.hardwareConcurrency),
		network: tryGet(() => [conn.type || conn.effectiveType].filter(Boolean)),
		user_agent: tryGet(() => nav.userAgent)
	};
	// Samsung (Tizen).
	const webapis = typeof window !== 'undefined' ? window.webapis : null;
	if (webapis) {
		info.model = tryGet(() => webapis.productinfo.getRealModel()) || tryGet(() => webapis.productinfo.getModel());
		info.os = tryGet(() => `Tizen · firmware ${webapis.productinfo.getFirmware()}`);
		info.hdr10 = tryGet(() => webapis.avinfo.isHdrTvSupport());
		info.uhd = tryGet(() => webapis.productinfo.isUdPanelSupported());
	}
	// LG (webOS).
	const webOS = typeof window !== 'undefined' ? window.webOS : null;
	if (webOS && typeof webOS.deviceInfo === 'function') {
		await new Promise((resolve) => {
			const done = setTimeout(resolve, 1500);
			try {
				webOS.deviceInfo((d) => {
					info.model = d.modelName || d.modelNameAscii || info.model;
					info.os = `webOS ${d.sdkVersion || d.version || ''}`.trim();
					info.uhd = d.uhd ?? info.uhd;
					clearTimeout(done);
					resolve();
				});
			} catch (e) {
				clearTimeout(done);
				resolve();
			}
		});
	}
	Object.keys(info).forEach((k) => (info[k] === null || info[k] === undefined) && delete info[k]);
	return info;
};

const send = async ({full, system = false, lists = false, favorites = false, extra = null, result = null}) => {
	const deviceId = jellyfinApi.getDeviceId();
	if (!deviceId) return;
	lastRoute = route();
	const body = {
		device_id: deviceId,
		protocol: PROTOCOL,
		app_version: version(),
		platform: getPlatform(),
		ui: 'tv',
		watching: watched(),
		notice: shell.fluxerRemote === true,
		theme: remoteCurrentTheme()
	};
	if (lastRoute) body.route = lastRoute;
	if (full) body.settings = currentSettings();
	if (system) body.system = await systemInfo();
	// Sin sesión no hay nada de la cuenta: ni temas guardados, ni cuentas, ni favoritos.
	const ofAccount = !anonymous();
	if (lists && ofAccount) {
		body.themes = await themesList().catch(() => []);
		body.accounts = await accountsList().catch(() => []);
		body.servers = await serversList().catch(() => []);
		try {
			body.menu = menuList();
		} catch (e) { /* sin menú todavía */ }
	}
	if (favorites && ofAccount) body.favorites = await favoritesList();
	if (extra) Object.assign(body, extra);
	if (result) body.result = result;
	await post('state', body);
};

// Asistencia remota: la ventana con el número que el usuario le dice al
// administrador para darle permiso. Cerrarla o denegar es no darlo.
let grantCard = null;

const showGrantRequest = (code) => {
	closeGrantRequest();
	const card = {
		kind: 'card',
		title: fs.assistRequestTitle,
		text: `${fs.assistRequestText}\n\n${code.split('').join('  ')}`,
		buttons: [{id: 'deny', label: fs.assistDeny, primary: true}],
		onAnswer: () => {
			if (grantCard === card) {
				grantCard = null;
				clearTimeout(grantTimer);
			}
			endGrant('denied');
		}
	};
	grantCard = card;
	fluxerShow(card);
	// Se quita sola a los 3 minutos; el número sigue valiendo en el Hub.
	grantTimer = setTimeout(closeGrantRequest, 3 * 60 * 1000);
};

let grantTimer = null;

const closeGrantRequest = () => {
	clearTimeout(grantTimer);
	grantTimer = null;
	if (grantCard) removeCard(grantCard);
	grantCard = null;
};

/** El usuario deniega el permiso ('denied') o corta la asistencia ('closed'). */
export const endGrant = async (status) => {
	shell.fluxerRemote = false;
	const deviceId = jellyfinApi.getDeviceId();
	if (!deviceId) return;
	await appRequest('remote/grant', {method: 'POST', quiet: true, body: {device_id: deviceId, status}});
};

const stop = () => {
	watchUntil = 0;
	clearInterval(beat);
	beat = null;
	clearTimeout(debounce);
};

const changed = () => {
	if (!watched()) return;
	clearTimeout(debounce);
	debounce = setTimeout(() => send({full: true}), 700);
};

const startListening = () => {
	clearInterval(beat);
	beat = setInterval(() => {
		if (!watched()) return stop();
		// La pantalla se mira en cada pulso: el router no avisa a nadie de fuera.
		const now = route();
		if (now !== lastRoute) send({full: true});
		else send({full: false});
	}, HEARTBEAT);
	if (!unlisten) {
		settings.onChange(changed);
		unlisten = true;
	}
};

/** Una orden del Hub (el texto del argumento FluxerRemote). */
export const handleFluxerRemote = async (raw) => {
	let command;
	try {
		command = JSON.parse(raw);
	} catch (e) {
		return;
	}
	if (!command || typeof command !== 'object') return;
	const id = typeof command.id === 'string' ? command.id : null;
	let error = null;
	let withSystem = false;
	let withLists = false;
	let withFavorites = false;
	let extra = null;
	try {
		switch (command.op) {
			case 'watch': {
				const ttl = Math.min(300, Math.max(15, Number(command.ttl) || 60));
				const was = watched();
				watchUntil = Date.now() + ttl * 1000;
				startListening();
				withSystem = !was || command.system === true;
				withLists = withSystem;
				break;
			}
			case 'unwatch':
				stop();
				return;
			case 'set':
				error = setSetting(command.key, command.value);
				break;
			case 'nav':
				error = command.to === 'menu' ? menuOpen(command.item) : navigate(command.to, command.item);
				break;
			case 'action':
				error = await action(command.name);
				withSystem = command.name === 'system';
				withLists = withSystem;
				break;
			case 'notice':
				shell.fluxerRemote = command.on === true;
				break;
			case 'grant_request':
				if (!/^\d{4}$/.test(String(command.code || ''))) error = 'failed';
				else showGrantRequest(String(command.code));
				break;
			case 'grant':
				closeGrantRequest();
				shell.fluxerRemote = command.on === true;
				break;
			case 'screenshot':
				error = await screenshot();
				break;
			case 'live':
				if (command.on !== true) stopLive();
				else {
					const deviceId = jellyfinApi.getDeviceId();
					startLive(command.ttl, (bytes) => (anonymous()
						? hubPostJpeg('app/install/live', bytes, {install: true})
						: hubPostJpeg('app/remote/live', bytes, {query: `?device_id=${encodeURIComponent(deviceId)}`})));
				}
				break;
			case 'favorites':
				withFavorites = true;
				break;
			case 'theme':
				error = await remoteApplyTheme(command.theme, savedThemes || (await remoteThemes().then((r) => r.saved).catch(() => [])));
				withLists = true;
				break;
			case 'account':
				error = await switchAccount(command.account);
				withLists = true;
				break;
			case 'add_account':
				error = await addAccount(command.secret);
				withLists = true;
				break;
			// Protocolo 5.
			case 'screen':
				error = await openScreen(command);
				break;
			case 'play':
				error = await play(command.item, command.from_start === true);
				break;
			case 'mark':
				error = await mark(command.item, command.played, command.favorite);
				withFavorites = typeof command.favorite === 'boolean';
				break;
			case 'browse': {
				const [failure, data] = await browse(command.what, command.item);
				error = failure;
				extra = data;
				break;
			}
			case 'account_remove':
				error = await removeAccount(command.account);
				withLists = true;
				break;
			case 'server_remove':
				error = await removeServerById(command.server);
				withLists = true;
				break;
			case 'sign_out':
				error = signOutNow();
				break;
			default:
				error = 'unknown';
		}
	} catch (e) {
		error = 'failed';
	}
	const result = id ? {id, ok: error === null} : null;
	if (result && error) result.error = error;
	if (command.op !== 'watch' && !watched()) {
		await send({full: false, favorites: withFavorites, extra, result});
		return;
	}
	// Un ajuste tarda un poco en guardarse: el estado, cuando ya está.
	if (command.op === 'set') await new Promise((r) => setTimeout(r, 400));
	await send({full: true, system: withSystem, lists: withLists, favorites: withFavorites, extra, result});
};
