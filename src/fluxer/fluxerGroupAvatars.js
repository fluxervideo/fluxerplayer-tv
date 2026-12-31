// FluxerPlayer: los avatares de «ver en grupo», del Hub (api/app/group-avatars).
// Se dice en qué grupo se está y qué nombres se ven, y vuelven solo los de
// quien esté en ese mismo grupo con FluxerPlayer. Al servidor no se le pide
// ninguna lista de usuarios; los demás salen con su inicial.

import {initialsColor} from '../utils/profileCarousel.js';
import {appRequest} from './fluxerHub.js';

// Quien acaba de entrar puede no haberlo dicho aún al Hub.
const RETRY_MS = [10000, 30000];

const keyOf = (name) => String(name ?? '').trim().toLowerCase();

export const createGroupAvatars = (onChange, ask = (body) => appRequest('group-avatars', {method: 'POST', body})) => {
	let group = null;
	let current = '';
	let urls = {};
	let timer = null;

	const load = async (key, body, tries) => {
		let data = null;
		try {
			data = await ask(body);
		} catch (e) { /* sin conexión: iniciales */ }
		if (key !== current) return;
		const next = {...urls};
		(Array.isArray(data?.avatars) ? data.avatars : []).forEach((a) => {
			next[keyOf(a.name)] = a.avatar_url || null;
		});
		const changed = JSON.stringify(next) !== JSON.stringify(urls);
		urls = next;
		if (tries < RETRY_MS.length && body.names.some((name) => !(keyOf(name) in urls))) {
			timer = setTimeout(() => load(key, body, tries + 1), RETRY_MS[tries]);
		}
		if (changed) onChange();
	};

	return {
		/** El grupo en el que se está y sus participantes; solo pide si han cambiado. */
		show: (groupId, participants) => {
			const names = (participants || []).filter((name) => keyOf(name)).slice(0, 30);
			const key = groupId && names.length ? `${groupId}|${names.map(keyOf).sort().join('|')}` : '';
			if (key === current) return;
			current = key;
			clearTimeout(timer);
			if (groupId !== group) urls = {};
			group = groupId;
			if (key) load(key, {group_id: groupId, names}, 0);
		},
		/** Cómo dibujar a ese participante: su imagen, o null, y el color de su inicial. */
		avatar: (name) => ({url: urls[keyOf(name)] || null, color: initialsColor(keyOf(name))}),
		stop: () => {
			current = '';
			clearTimeout(timer);
		}
	};
};
