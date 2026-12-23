// FluxerPlayer: servidores acompañantes. Parte del contenido está en otros
// servidores: el Hub da una sesión en cada uno y la app junta las bibliotecas.
// No salen como usuarios.

import * as multiServerManager from '../services/multiServerManager.js';
import {hubCompanionSessions, hubMe, activeOwner} from './fluxerHub.js';
import {allCompanions, companionsOf, fluxerUsers, ownerKey, saveCompanions} from './fluxerStore.js';
import {isDown} from './fluxerServerHealth.js';

const REFRESH_EVERY = 12 * 60 * 60 * 1000;

const keyOf = (entry) => ownerKey(entry.url, entry.userId);

/** De las cuentas guardadas, las que son usuarios: sin los acompañantes. */
export const withoutCompanions = async (entries) => {
	const [companions, users] = await Promise.all([allCompanions(), fluxerUsers()]);
	return entries.filter((e) => !companions.includes(keyOf(e)) || users.includes(keyOf(e)));
};

/** Las cuentas con las que lee la app: la abierta y sus acompañantes (sin los que no contestan). */
export const accountsInUse = async (entries, active) => {
	if (!active) return [];
	const own = keyOf(active);
	const companions = (await companionsOf(own))?.accounts || [];
	return entries.filter((e) => keyOf(e) === own || (companions.includes(keyOf(e)) && !isDown(e.url)));
};

export const hasCompanions = async () => {
	const active = await multiServerManager.getActiveServer();
	return Boolean(active) && ((await companionsOf(keyOf(active)))?.accounts || []).length > 0;
};

const forget = async (keys, exceptOwner) => {
	if (!keys.length) return;
	const users = await fluxerUsers();
	const all = await multiServerManager.getAllServersArray();
	for (const entry of all) {
		const key = keyOf(entry);
		if (keys.includes(key) && !users.includes(key) && key !== exceptOwner) {
			await multiServerManager.removeServer(entry.serverId, entry.userId);
		}
	}
};

/** Al quitar un usuario: fuera sus acompañantes. */
export const removeCompanions = async (owner) => {
	const entry = await companionsOf(owner);
	if (!entry) return;
	await saveCompanions(owner, null);
	await forget(entry.accounts || []);
};

/** Pone al día los del usuario abierto. Devuelve si han cambiado. */
export const syncCompanions = async () => {
	const owner = activeOwner();
	const me = await hubMe();
	if (!owner || !me?.server || owner !== activeOwner()) return false;
	const wanted = me.server.companions || [];
	const entry = await companionsOf(owner);
	const stored = entry?.accounts || [];
	if (!wanted.length) {
		if (entry) await removeCompanions(owner);
		return stored.length > 0;
	}
	if (stored.length >= wanted.length && Date.now() - (entry.at || 0) < REFRESH_EVERY) return false;
	const sessions = await hubCompanionSessions(owner);
	if (!sessions || owner !== activeOwner()) return false;
	const accounts = [];
	for (const s of sessions) {
		const url = String(s.server_url || '').replace(/\/+$/, '');
		const key = ownerKey(url, s.user_id);
		if (key && s.access_token) {
			await multiServerManager.addServer(url, s.server_name || '', s.user_id, s.user_name || '', s.access_token, null, s.server_type || 'jellyfin');
			accounts.push(key);
		} else {
			// Un fallo de ese servidor no tira la sesión que ya había en él.
			stored.filter((k) => k.startsWith(`${url}|`)).forEach((k) => accounts.push(k));
		}
	}
	await saveCompanions(owner, {at: Date.now(), accounts});
	await forget(stored.filter((k) => !accounts.includes(k)), owner);
	return accounts.slice().sort().join() !== stored.slice().sort().join();
};
