/**
 * FluxerPlayer: la instalación de la app en el Hub. Al abrir la app se da de
 * alta (o se pone al día) sin cuenta; el usuario no ve nada salvo el código
 * corto, pequeño, en la pantalla de entrar. Sin sesión, el Hub la maneja por
 * el canal de la instalación (fluxerDirect.js, fluxerRemote.js).
 */
// Sin dependencias pesadas: fluxerHub.js lo importa (cabeceras) y un ciclo
// rompería el arranque. Los datos del aparato los pone fluxerRemote.js.
import {getFromStorage, saveToStorage} from '../services/storage.js';
import {platformFetch} from '../services/secureFetch.js';
import {FLUXER_HUB_URL} from './fluxerConfig.js';
import {hubToken} from './fluxerStore.js';

const KEY = 'fluxerInstall';

let state = null;
let running = null;
let lastSignedIn = null;
const listeners = new Set();

const load = async () => {
	if (state) return state;
	const saved = await getFromStorage(KEY).catch(() => null);
	state = saved && typeof saved === 'object' ? {id: saved.id || null, secret: saved.secret || null, code: saved.code || null} : {id: null, secret: null, code: null};
	return state;
};

const save = async () => {
	await saveToStorage(KEY, state).catch(() => {});
	listeners.forEach((fn) => fn(state.code));
};

/** El código corto (para la pantalla de entrar) y avisos cuando cambia. */
export const installCode = () => (state ? state.code : null);
export const onInstallCode = (fn) => {
	listeners.add(fn);
	return () => listeners.delete(fn);
};

/** Las cabeceras de la instalación, para que el Hub la una a la cuenta. */
export const installHeaders = () => (state && state.id && state.secret ? {'X-Fluxer-Install': state.id, 'X-Install-Secret': state.secret} : {});

/** Con algún token del Hub guardado (al cerrar sesión se borra). */
const signedIn = async () => Boolean(await hubToken(null).catch(() => null));

/** POST JSON al Hub; lanza un error con `status` si no es 2xx. */
const post = async (path, body, headers = {}) => {
	const response = await platformFetch(`${FLUXER_HUB_URL}/api/${path}`, {
		method: 'POST',
		headers: {Accept: 'application/json', 'Content-Type': 'application/json', 'X-Fluxer-Version': process.env.REACT_APP_VERSION || '0.0.0', ...headers},
		body: JSON.stringify(body)
	}, 15000);
	let data = null;
	try {
		data = await response.json();
	} catch (e) { /* sin cuerpo */ }
	if (!response.ok) {
		const error = new Error(`HTTP ${response.status}`);
		error.status = response.status;
		throw error;
	}
	return data;
};

const report = async (fields) => {
	await load();
	const signed = await signedIn();
	try {
		const data = await post('app/install', {
			...fields,
			install_id: state.id || undefined,
			secret: state.secret || undefined,
			signed_in: signed
		});
		let changed = false;
		if (data && data.install_id && data.install_id !== state.id) { state.id = data.install_id; changed = true; }
		if (data && data.secret) { state.secret = data.secret; changed = true; }
		if (data && data.code && data.code !== state.code) { state.code = data.code; changed = true; }
		if (changed) await save();
		lastSignedIn = signed;
		return {direct: !signed && data ? data.direct : null};
	} catch (e) {
		return {direct: null}; // sin conexión: la próxima vez que se abra
	}
};

/**
 * Avisa al Hub (al abrir la app y al quedarse sin sesión) con los datos del
 * aparato [fields]. Devuelve la conexión directa si no hay sesión.
 */
export const reportInstall = (fields) => {
	if (!running) running = report(fields).finally(() => { running = null; });
	return running;
};

export const lastReportSignedIn = () => lastSignedIn;

/** POST a la instalación (`install/<path>`) con sus cabeceras; la respuesta o null. */
export const installRequest = async (path, body) => {
	await load();
	if (!state.id || !state.secret) return null;
	try {
		const data = await post(`app/install/${path}`, body, installHeaders());
		return data || {};
	} catch (e) {
		if (e && e.status === 401) {
			// El Hub ya no la conoce: la próxima vez se da de alta otra.
			state.id = null;
			state.secret = null;
			await save();
		}
		return null;
	}
};
