// FluxerPlayer: lo que pasa en la app (actualizaciones y errores) va al Hub,
// al historial de la cuenta, para saber por qué falla algo. Se guarda antes de
// mandarlo: si la app se cierra (al actualizar, por ejemplo) se manda al volver.

import {isTizen, isWebOS} from '../platform.js';
import {appRequest} from './fluxerHub.js';

const PENDING = 'fluxer_pending_events';
const LAST_VERSION = 'fluxer_last_version';
const MAX_PENDING = 50;
const PER_SEND = 20;

const version = () => process.env.REACT_APP_VERSION || '0.0.0';
const sentErrors = new Set();
let timer = null;
let sending = false;
let started = false;

const cut = (value, max) => {
	if (value === null || value === undefined) return undefined;
	const text = String(value).trim();
	if (!text) return undefined;
	return text.length <= max ? text : text.slice(0, max);
};

const read = () => {
	try {
		const list = JSON.parse(localStorage.getItem(PENDING) || '[]');
		return Array.isArray(list) ? list : [];
	} catch (e) {
		return [];
	}
};

const write = (list) => {
	try {
		localStorage.setItem(PENDING, JSON.stringify(list.slice(-MAX_PENDING)));
	} catch (e) { /* sin almacenamiento */ }
};

const schedule = (ms) => {
	clearTimeout(timer);
	timer = setTimeout(flushEvents, ms);
};

/** Apunta un evento (los kind que acepta el Hub, AppEventController). */
export const logEvent = (kind, {version: v, message, detail} = {}) => {
	const event = {kind, at: new Date().toISOString()};
	if (v) event.version = String(v).replace(/^[vV]/, '');
	const m = cut(message, 2000);
	if (m) event.message = m;
	const d = cut(detail, 4000);
	if (d) event.detail = d;
	write([...read(), event]);
	schedule(3000);
};

/** Un error de la app; cada uno solo una vez por sesión. */
export const logError = (error) => {
	const line = cut(String((error && error.message) || error).split('\n')[0], 500);
	if (!line || sentErrors.size >= 20 || sentErrors.has(line)) return;
	sentErrors.add(line);
	logEvent('app.error', {message: line, detail: error && error.stack});
};

const deviceInfo = () => ({
	platform: isWebOS() ? 'webos' : isTizen() ? 'tizen' : 'web',
	os: cut(typeof navigator !== 'undefined' ? navigator.userAgent : '', 120)
});

/** Manda lo pendiente; lo que no se pueda, la próxima vez. */
export const flushEvents = async () => {
	if (sending) return;
	sending = true;
	try {
		let pending = read();
		while (pending.length) {
			const batch = pending.slice(0, PER_SEND);
			try {
				const ok = await appRequest('events', {method: 'POST', body: {...deviceInfo(), events: batch}, rethrow: true, quiet: true});
				if (ok === null) break; // sin vincular: más tarde
			} catch (e) {
				// Rechazados por el Hub (422…): fuera; sin conexión o 5xx: más tarde.
				if (!(e.status >= 400 && e.status < 500 && e.status !== 429)) break;
			}
			// Lo apuntado mientras se mandaba se queda.
			pending = read().slice(batch.length);
			write(pending);
		}
	} finally {
		sending = false;
	}
};

/** Al abrir: si se ha actualizado desde la última vez lo apunta, recoge los errores y manda lo pendiente. */
export const startEvents = () => {
	if (started) return;
	started = true;
	try {
		const last = localStorage.getItem(LAST_VERSION);
		if (last !== version()) {
			localStorage.setItem(LAST_VERSION, version());
			if (last) logEvent('app.update.installed', {version: version(), message: `desde la ${last}`});
		}
	} catch (e) { /* sin almacenamiento */ }
	if (typeof window !== 'undefined') {
		window.addEventListener('error', (e) => logError(e.error || e.message));
		window.addEventListener('unhandledrejection', (e) => logError(e.reason));
	}
	schedule(10000);
};
