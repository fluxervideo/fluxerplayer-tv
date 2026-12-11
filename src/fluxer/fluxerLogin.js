// FluxerPlayer: entrar con un código aceptado en la cuenta de Fluxer.

import * as jellyfinApi from '../services/jellyfinApi.js';
import {platformFetch} from '../services/secureFetch.js';
import {getActiveServer, removeServer, setServerWithoutUser} from '../services/multiServerManager.js';
import {runPlayerCommand} from '../services/remoteControl.js';
import {getFromStorage} from '../services/storage.js';
import {endLoginIfLast, finishSignIn, leaveSession, readUser} from '../state/auth.js';
import {detectServerType} from '../utils/connectionErrors.js';
import {removeCompanions} from './fluxerCompanions.js';
import {hubFetch, hubLogout, hubSession} from './fluxerHub.js';
import {addFluxerUser, ownerKey, removeFluxerUser, saveHubToken} from './fluxerStore.js';

// Igual que la cabecera que la app manda a Emby: el Hub recibe los mismos
// datos de aparato, ya limpiados, para que Emby vea un solo dispositivo.
const sanitize = (value) => {
	const cleaned = String(value == null ? '' : value)
		.replace(/[^\x20-\x7E]/g, ' ')
		.replace(/["\\]/g, '')
		.replace(/,/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return cleaned || 'Unknown';
};
const clamp = (value, max) => (value.length <= max ? value : value.slice(0, max));

/** Pide un código nuevo: {code, secret, approveUrl, interval (ms), expiresAt (ms)}. */
/** Los datos del aparato como los ve Emby (también para el alta de la instalación: el Hub le da entrada con ellos). */
export const deviceField = (value, max) => clamp(sanitize(value), max);

export const startLogin = async () => {
	const device = jellyfinApi.getDeviceInfo();
	const data = await hubFetch('app-login/start', {
		method: 'POST',
		body: {
			device_id: sanitize(device.deviceId),
			device_name: clamp(sanitize(device.deviceName), 80),
			client_name: clamp(sanitize(device.appName), 60),
			app_version: clamp(sanitize(device.appVersion), 30)
		}
	});
	const seconds = Number(data?.interval) || 5;
	const expires = Date.parse(data?.expires_at || '');
	return {
		code: data.code,
		secret: data.secret,
		approveUrl: data.approve_url,
		interval: Math.max(seconds, 2) * 1000,
		expiresAt: Number.isNaN(expires) ? Date.now() + 10 * 60 * 1000 : expires
	};
};

const toSession = (data) => ({
	serverUrl: String(data.server_url || '').replace(/\/+$/, ''),
	serverName: data.server_name || '',
	userId: data.user_id,
	userName: data.user_name || '',
	accessToken: data.access_token,
	hubToken: data.hub_token || null
});

/** ¿Ya lo ha aceptado el cliente? {status: 'pending'|'approved'|'expired', session}. */
export const pollLogin = async (secret) => {
	const data = await hubFetch('app-login/status', {method: 'POST', body: {secret}});
	if (data?.status === 'approved') return {status: 'approved', session: toSession(data)};
	if (data?.status === 'pending') return {status: 'pending'};
	return {status: 'expired'};
};

/** Sesión de Emby nueva desde el Hub (app ya vinculada). Null si no puede. */
export const sessionFromHub = async (owner) => {
	const data = await hubSession(owner);
	return data?.access_token ? toSession(data) : null;
};

// Lo que dice el servidor de sí mismo, o null si no contesta.
const serverInfo = async (url) => {
	try {
		const response = await platformFetch(`${url}/System/Info/Public`, {}, 10000);
		return response.ok ? await response.json() : null;
	} catch (e) {
		return null;
	}
};

/** Guarda servidor + usuario y abre la sesión. False si no contesta el servidor. */
export const completeLogin = async (session) => {
	const info = session.serverUrl ? await serverInfo(session.serverUrl) : null;
	if (!info) return false;
	const serverType = detectServerType(info.ProductName, info.Version) === 'jellyfin' ? 'jellyfin' : 'emby';
	const owner = ownerKey(session.serverUrl, session.userId);
	await addFluxerUser(owner);
	if (session.hubToken) await saveHubToken(owner, session.hubToken);
	jellyfinApi.setServer(session.serverUrl);
	jellyfinApi.setServerType(serverType);
	await finishSignIn(
		session.serverUrl,
		{User: {Id: session.userId, Name: session.userName}, AccessToken: session.accessToken},
		{serverName: session.serverName || undefined, serverType, serverVersion: info.Version}
	);
	await readUser().catch(() => {});
	return true;
};

/** Al abrir la app con la sesión caducada: una nueva desde el Hub, sin preguntar. */
export const restoreFromHub = async () => {
	const stored = (await getFromStorage('settings').catch(() => null)) || {};
	if (stored.autoLoginBehavior === 'disabled' || stored.autoLogin === false) return false;
	const active = await getActiveServer();
	if (!active) return false;
	const session = await sessionFromHub(ownerKey(active.url, active.userId));
	return session ? completeLogin(session).catch(() => false) : false;
};

/** Quita un usuario del aparato: sus acompañantes, su vínculo con el Hub y su sesión. */
export const removeUser = async (entry) => {
	const owner = ownerKey(entry.url, entry.userId);
	await removeCompanions(owner);
	await hubLogout(owner).catch(() => {});
	await removeFluxerUser(owner);
	const active = await getActiveServer();
	const wasActive = Boolean(active) && active.serverId === entry.serverId && active.userId === entry.userId;
	await removeServer(entry.serverId, entry.userId);
	await endLoginIfLast(entry).catch(() => {});
	// Nadie hereda la sesión: la siguiente se elige en «¿Quién va a ver?».
	if (wasActive) await setServerWithoutUser('');
};

/** «Cerrar sesión» del usuario abierto. */
export const signOut = async () => {
	const active = await getActiveServer();
	await runPlayerCommand('stop');
	if (active) await removeUser(active);
	leaveSession();
};
