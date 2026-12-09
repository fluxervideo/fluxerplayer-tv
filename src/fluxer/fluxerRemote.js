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
import {fluxerWake} from '../services/remoteControl.js';
import {activeOwner, appRequest} from './fluxerHub.js';
import {isLockedSetting} from './fluxerSettings.js';
import {refreshHubHome} from './fluxerHubHome.js';

/** Lo que entiende esta versión; el Hub solo manda órdenes a quien lo ha dicho (hello). */
export const PROTOCOL = 1;

const MAX_TEXT = 500;
const HEARTBEAT = 20000;

const version = () => process.env.REACT_APP_VERSION || '0.0.0';

let watchUntil = 0;
let beat = null;
let debounce = null;
let unlisten = null;
let lastRoute = null;
let helloFor = null;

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

const currentSettings = () => {
	const all = settings.all();
	const list = [];
	Object.keys(all).forEach((key) => {
		if (secret(key) || key === 'fluxerOwner') return;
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
	if (!NAV[to]) return 'unknown';
	router.to(NAV[to]);
	return null;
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

const send = async ({full, system = false, result = null}) => {
	const deviceId = jellyfinApi.getDeviceId();
	if (!deviceId) return;
	lastRoute = route();
	const body = {
		device_id: deviceId,
		protocol: PROTOCOL,
		app_version: version(),
		platform: getPlatform(),
		ui: 'tv',
		watching: watched()
	};
	if (lastRoute) body.route = lastRoute;
	if (full) body.settings = currentSettings();
	if (system) body.system = await systemInfo();
	if (result) body.result = result;
	await appRequest('remote/state', {method: 'POST', quiet: true, body});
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
	try {
		switch (command.op) {
			case 'watch': {
				const ttl = Math.min(300, Math.max(15, Number(command.ttl) || 60));
				const was = watched();
				watchUntil = Date.now() + ttl * 1000;
				startListening();
				withSystem = !was || command.system === true;
				break;
			}
			case 'unwatch':
				stop();
				return;
			case 'set':
				error = setSetting(command.key, command.value);
				break;
			case 'nav':
				error = navigate(command.to, command.item);
				break;
			case 'action':
				error = await action(command.name);
				withSystem = command.name === 'system';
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
		await send({full: false, result});
		return;
	}
	// Un ajuste tarda un poco en guardarse: el estado, cuando ya está.
	if (command.op === 'set') await new Promise((r) => setTimeout(r, 400));
	await send({full: true, system: withSystem, result});
};
