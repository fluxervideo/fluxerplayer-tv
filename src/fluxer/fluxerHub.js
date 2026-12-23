// FluxerPlayer: API de la app en FluxerHub (token propio, solo /api/app/*).

import {applyKids} from './fluxerKids.js';
import {rememberQuiz} from './fluxerQuizOffer.js';
import * as jellyfinApi from '../services/jellyfinApi.js';
import {platformFetch} from '../services/secureFetch.js';
import {FLUXER_HUB_URL} from './fluxerConfig.js';
import {installHeaders} from './fluxerInstall.js';
import {clearHubToken, hubToken, ownerKey} from './fluxerStore.js';

const TIMEOUT = 15000;

const rejectedListeners = new Set();

/** Avisa con el usuario cuando el Hub rechaza su token: hay que volver a entrar. */
export const onHubRejected = (fn) => {
	rejectedListeners.add(fn);
	return () => rejectedListeners.delete(fn);
};

/** El usuario abierto ahora, como lo apunta fluxerStore. */
export const activeOwner = () => ownerKey(jellyfinApi.getServerUrl(), jellyfinApi.getUserId());

/** POST/GET a FluxerHub con JSON. Lanza un error con `status` si no es 2xx. */
export const hubFetch = async (path, {method = 'GET', body, token, headers: extra} = {}) => {
	const headers = {Accept: 'application/json', ...(extra || {})};
	if (body !== undefined) headers['Content-Type'] = 'application/json';
	if (token) headers['X-App-Token'] = token;
	headers['X-Fluxer-Version'] = process.env.REACT_APP_VERSION || '0.0.0';
	const response = await platformFetch(`${FLUXER_HUB_URL}/api/${path}`, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body)
	}, TIMEOUT);
	let data = null;
	try {
		data = await response.json();
	} catch (e) { /* sin cuerpo */ }
	if (!response.ok) {
		const error = new Error(data?.message || `HTTP ${response.status}`);
		error.status = response.status;
		error.data = data;
		throw error;
	}
	return data;
};

/** Una imagen del directo (JPEG en el cuerpo): con la cuenta o, sin ella, por la instalación. */
export const hubPostJpeg = async (path, bytes, {install = false, query = ''} = {}) => {
	const headers = {Accept: 'application/json', 'Content-Type': 'image/jpeg', 'X-Fluxer-Version': process.env.REACT_APP_VERSION || '0.0.0', ...installHeaders()};
	if (!install) {
		const token = await hubToken(activeOwner()).catch(() => null);
		if (!token) return false;
		headers['X-App-Token'] = token;
	}
	try {
		const response = await platformFetch(`${FLUXER_HUB_URL}/api/${path}${query}`, {method: 'POST', headers, body: bytes}, 10000);
		return Boolean(response && response.ok);
	} catch (e) {
		return false;
	}
};

// Con el token del usuario. Si el Hub lo rechaza (401), se borra: la app ya no
// está vinculada para ese usuario. Null si no hay token o se ha rechazado.
export const appRequest = async (path, {owner = activeOwner(), rethrow = false, quiet = false, ...options} = {}) => {
	const token = await hubToken(owner);
	if (!token) return null;
	try {
		// Con las cabeceras de la instalación, el Hub la une a esta cuenta.
		return await hubFetch(`app/${path}`, {...options, token, headers: {...installHeaders(), ...(options.headers || {})}});
	} catch (error) {
		if (error.status === 401) {
			await clearHubToken(owner);
			if (!quiet) rejectedListeners.forEach((fn) => fn(owner));
			return null;
		}
		if (rethrow) throw error;
		return null;
	}
};

/**
 * Sesión de Emby nueva, sin contraseña, para la cuenta vinculada. Null si la
 * app no está vinculada o el Hub no puede dársela (cuenta inactiva…).
 */
export const hubSession = async (owner) => {
	try {
		return await appRequest('session', {method: 'POST', body: {}, owner, rethrow: true, quiet: true});
	} catch (e) {
		return null;
	}
};

/** Desvincula ese usuario en el Hub y borra su token. */
export const hubLogout = async (owner = activeOwner()) => {
	await appRequest('logout', {method: 'POST', body: {}, owner, quiet: true});
	await clearHubToken(owner);
};

// «me» lo piden varias pantallas a la vez (avisos, Mi cuenta): 1 minuto de caché.
let meCache = null;

/**
 * Estado del plan, servidor, avisos y URLs del portal del usuario abierto.
 * Null si la app no está vinculada o no hay conexión.
 */
export const hubMe = async ({fresh = false} = {}) => {
	const owner = activeOwner();
	const token = await hubToken(owner);
	if (!token) return null;
	if (!fresh && meCache && meCache.token === token && Date.now() - meCache.at < 60 * 1000) return meCache.data;
	const data = await appRequest('me', {owner});
	meCache = data ? {token, at: Date.now(), data} : null;
	// Cuenta Fluxer Kids: modo niños y PIN de adulto, al día.
	if (data) applyKids(data, owner);
	if (data) rememberQuiz(owner, data);
	return data;
};

/** Marca como leído un aviso global de ventana. */
export const hubAcknowledgeNotice = (id) => appRequest(`notices/${id}/acknowledge`, {method: 'POST', body: {}});

/**
 * Enlace al portal con la sesión ya iniciada (un solo uso, 10 min).
 * `to`: plans, account o support. Null si no está vinculada o sin conexión.
 */
export const hubPortalLink = async (to) => {
	const data = await appRequest('portal-link', {method: 'POST', body: {to}});
	return data?.url || null;
};

/**
 * «Reportar un problema». Devuelve su número en FluxerHub; null si la app ya
 * no está vinculada. Lanza un error si no se ha podido enviar.
 */
export const hubReport = async (report) => {
	const body = {};
	Object.keys(report).forEach((key) => {
		if (report[key] !== undefined && report[key] !== null && report[key] !== '') body[key] = report[key];
	});
	const data = await appRequest('reports', {method: 'POST', body, rethrow: true});
	if (data === null) return null;
	return Number(data?.id) || 0;
};

/** «Tendencias de hoy» del servidor de la app: ids de Emby en orden. */
export const hubTrendingIds = async () => {
	const data = await appRequest('trending');
	return Array.isArray(data?.ids) ? data.ids.filter((id) => typeof id === 'string') : [];
};

/** Sesiones en los servidores acompañantes. Null si no se han podido pedir. */
export const hubCompanionSessions = async (owner) => {
	const data = await appRequest('companion-sessions', {method: 'POST', body: {}, owner});
	return Array.isArray(data?.sessions) ? data.sessions : null;
};
