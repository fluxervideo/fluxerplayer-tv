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
import {fluxerSearch, fluxerWake} from '../services/remoteControl.js';
import {showSaverNow} from '../state/shell/idle.js';
import {createRemoteSearch} from '../services/remoteSearch.js';
import {activeOwner, appRequest} from './fluxerHub.js';
import {isLockedSetting} from './fluxerSettings.js';
import {refreshHubHome} from './fluxerHubHome.js';
import {shell} from '../state/shell/shellState.js';
import {switchUser} from '../state/auth.js';
import {flushSettingsPush} from '../state/settingsSync.js';
import {enterApp} from '../state/shell/gate.js';
import {getActiveServer, getAllServersArray} from '../services/multiServerManager.js';
import {completeLogin, pollLogin, sessionFromHub} from './fluxerLogin.js';
import {fluxerUsers, ownerKey} from './fluxerStore.js';
import {remoteApplyTheme, remoteCurrentTheme, remoteThemes} from './fluxerThemes.js';
import {navEntries, navVisibility, openEntry} from '../ui/components/nav/navEntries.js';
import {getStore} from '../state/store.js';
import {fs} from './fluxerStrings.js';
import {startDirect} from './fluxerDirect.js';
import {saverCategoryId, saverCategoryOptions, saverOptions, saverStyle, saverVideoId, saverVideoOptions} from './fluxerSaver.js';
import {fluxerShow, removeCard} from './fluxerCards.js';

/** Lo que entiende esta versión; el Hub solo manda órdenes a quien lo ha dicho (hello). */
export const PROTOCOL = 4;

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
		const res = await jellyfinApi.getFavorites(300);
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
		case 'wake':
			fluxerWake();
			return null;
		case 'screensaver':
			return showSaverNow() ? null : 'failed';
		case 'system':
			return null;
		case 'send_logs': {
			const ok = await appRequest('remote/logs', {
				method: 'POST',
				quiet: true,
				body: {device_id: jellyfinApi.getDeviceId(), log: String(serverLogger.exportText() || '').slice(-900000)}
			});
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
	const ok = await appRequest('remote/screenshot', {
		method: 'POST',
		quiet: true,
		body: {device_id: jellyfinApi.getDeviceId(), mime: 'image/jpeg', data}
	});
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

const send = async ({full, system = false, lists = false, favorites = false, result = null}) => {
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
	if (lists) {
		body.themes = await themesList().catch(() => []);
		body.accounts = await accountsList().catch(() => []);
		try {
			body.menu = menuList();
		} catch (e) { /* sin menú todavía */ }
	}
	if (favorites) body.favorites = await favoritesList();
	if (result) body.result = result;
	await appRequest('remote/state', {method: 'POST', quiet: true, body});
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
			default:
				error = 'unknown';
		}
	} catch (e) {
		error = 'failed';
	}
	const result = id ? {id, ok: error === null} : null;
	if (result && error) result.error = error;
	if (command.op !== 'watch' && !watched()) {
		await send({full: false, favorites: withFavorites, result});
		return;
	}
	// Un ajuste tarda un poco en guardarse: el estado, cuando ya está.
	if (command.op === 'set') await new Promise((r) => setTimeout(r, 400));
	await send({full: true, system: withSystem, lists: withLists, favorites: withFavorites, result});
};
