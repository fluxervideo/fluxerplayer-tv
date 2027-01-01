// FluxerPlayer: sagas de películas. El Hub dice cuáles hay y el estado de cada
// película; las que puede ver se piden a su servidor con la sesión del usuario.

import * as settings from '../state/settings.js';
import {isSameServer} from '../utils/pickedRows.js';
import {appRequest} from './fluxerHub.js';
import {hubHome} from './fluxerHubHome.js';
import {itemsInOrder, userServers} from './fluxerRows.js';
import {fs} from './fluxerStrings.js';

/** Sagas como mucho en la fila del inicio. */
export const HOME_SAGAS = 20;

const LIST_MS = 5 * 60 * 1000;
const MOVIE_MS = 2 * 60 * 1000;

let list = null;
const movies = new Map();

const allSagas = async () => {
	if (list && Date.now() - list.at < LIST_MS) return list.sagas;
	const data = await appRequest('sagas?all=1');
	if (!data || !Array.isArray(data.sagas)) return list ? list.sagas : [];
	list = {at: Date.now(), sagas: data.sagas};
	return list.sagas;
};

/** Si hay más sagas que las que caben en la fila. */
export const moreSagas = () => !!list && list.sagas.length > HOME_SAGAS;

// Lee cada copia ({server_url, item_id}) en su servidor: función que da la de una.
export const readCopies = async (copies) => {
	const servers = await userServers();
	const found = {};
	await Promise.all(servers.map(async (server) => {
		const ids = copies.filter((c) => isSameServer(server.account.url, c.server_url)).map((c) => String(c.item_id));
		if (!ids.length) return;
		const items = await itemsInOrder(server, ids.filter((id, i) => ids.indexOf(id) === i)).catch(() => []);
		items.forEach((item) => (found[`${server.account.url}|${item.Id}`] = item));
	}));
	return (copy) => {
		const server = copy && servers.find((s) => isSameServer(s.account.url, copy.server_url));
		return (server && found[`${server.account.url}|${copy.item_id}`]) || null;
	};
};

/** Las sagas como títulos: la película por la que se entra, con el nombre de la saga. */
export const sagaItems = async (limit) => {
	const all = await allSagas();
	const sagas = (limit ? all.slice(0, limit) : all).filter((saga) => saga.item);
	// Con página propia, salvo que el Hub fije para la fila un estilo de ficha.
	const page = settings.get('fluxerSagaStyle') !== 'detail' && !((hubHome() || {}).rows || []).some((row) => row.kind === 'sagas' && row.locks && row.locks.style && row.detail_style && row.detail_style !== 'sagalist');
	const copyOf = await readCopies(sagas.map((saga) => saga.item));
	return sagas.map((saga) => {
		const item = copyOf(saga.item);
		const tmdbId = saga.tmdb_id || (item && item.ProviderIds && item.ProviderIds.Tmdb);
		return item && tmdbId && {
			...item,
			Name: capital(saga.name || item.Name),
			ProductionYear: undefined,
			Subtitle: fs.sagaMoviesCount(saga.available, saga.total),
			_fluxerSaga: {id: saga.id, tmdbId: String(tmdbId), page, keys: saga.keys},
			_fluxerPoster: saga.poster_url || undefined
		};
	}).filter(Boolean);
};

/** La portada elegida en el Hub para una saga. */
export const sagaCover = async (id) => {
	const saga = (await allSagas().catch(() => [])).find((s) => String(s.id) === String(id));
	return (saga && saga.poster_url) || '';
};

/** Los nombres vienen como «trilogía de…». */
export const capital = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '');

/** Las sagas de una película tal como las da el Hub, o null si no se han podido leer. */
const hubSagas = async (tmdbId, fresh) => {
	const key = String(tmdbId);
	const had = movies.get(key);
	if (!fresh && had && Date.now() - had.at < MOVIE_MS) return had.data;
	const data = await appRequest(`sagas/movie?tmdb_id=${encodeURIComponent(key)}`);
	if (!data) return null;
	const out = {
		sagas: Array.isArray(data.sagas) ? data.sagas : data.saga ? [data.saga] : [],
		left: Number(data.requests_left_today) || 0
	};
	movies.set(key, {at: Date.now(), data: out});
	if (movies.size > 50) movies.delete(movies.keys().next().value);
	return out;
};

/** {id, tmdbId} de la saga más pequeña de una película, o null. */
export const sagaOfItem = async (item) => {
	const tmdbId = item && item.Type === 'Movie' && item.ProviderIds && item.ProviderIds.Tmdb;
	if (!tmdbId) return null;
	const data = await hubSagas(tmdbId, false).catch(() => null);
	return data && data.sagas.length ? {id: data.sagas[0].id, tmdbId: String(tmdbId)} : null;
};

/** {sagas: [{id, name, parts}], left} de una película, cada parte con su título en el servidor. */
export const loadSagas = async (tmdbId, fresh) => {
	const data = await hubSagas(tmdbId, fresh);
	return data && withItems(data);
};

/** Lo mismo, de una sola saga por su id (las de un universo, que pueden llevar series). */
export const loadSagaById = async (id) => {
	const data = await appRequest(`sagas/${id}`);
	return data && data.saga ? withItems({sagas: [data.saga], left: Number(data.requests_left_today) || 0}) : null;
};

const withItems = async (data) => {
	const copies = [];
	data.sagas.forEach((saga) => (saga.parts || []).forEach((part) => copies.push(...(part.items || []))));
	const copyOf = await readCopies(copies);
	return {
		left: data.left,
		sagas: data.sagas.map((saga) => ({
			id: saga.id,
			name: capital(saga.name),
			music: saga.music_url || '',
			parts: (saga.parts || []).map((part) => {
				const item = part.status === 'available' ? (part.items || []).map(copyOf).find(Boolean) || null : null;
				// Dada por buena pero su servidor no la devuelve: no se puede abrir.
				return {...part, item, status: part.status === 'available' && !item ? 'unavailable' : part.status};
			})
		}))
	};
};

/** Pide una película o serie que falta. Devuelve las peticiones que quedan hoy, o null. */
export const requestPart = async (tmdbId, series) => {
	const data = await appRequest('sagas/request', {method: 'POST', body: series ? {tmdb_id: tmdbId, media_type: 'series'} : {tmdb_id: tmdbId}, rethrow: true});
	if (!data) throw new Error('no session');
	movies.clear();
	return data.requests_left_today === undefined ? null : Number(data.requests_left_today);
};

export const isSeries = (part) => !!part && part.media_type === 'series';

export const partWatched = (part) => !!(part.item && part.item.UserData && part.item.UserData.Played);

/** Cuánto lleva vista (0 a 1). */
export const partProgress = (part) => {
	if (!part.item || partWatched(part)) return 0;
	const ud = part.item.UserData || {};
	if (ud.PlayedPercentage > 0) return Math.min(1, ud.PlayedPercentage / 100);
	return part.item.RunTimeTicks > 0 ? Math.min(1, (ud.PlaybackPositionTicks || 0) / part.item.RunTimeTicks) : 0;
};

/** Por cuál seguir: la empezada, o la primera sin ver detrás de la última vista. */
export const nextPart = (parts) => {
	const started = parts.findIndex((p) => partProgress(p) > 0);
	if (started >= 0) return started;
	let last = -1;
	parts.forEach((p, i) => {
		if (partWatched(p)) last = i;
	});
	const pending = (p) => p.item && !partWatched(p);
	const after = parts.findIndex((p, i) => i > last && pending(p));
	if (after >= 0) return after;
	const any = parts.findIndex(pending);
	return any >= 0 ? any : Math.max(0, parts.findIndex((p) => p.item));
};

/** Lo que le pasa a una película que no puede ver, o '' si puede. */
export const partNote = (part) => {
	if (part.item) return '';
	if (part.status === 'package') return fs.sagaInPackage(part.package || '');
	if (part.status === 'upcoming') return fs.sagaComingSoon(part.year);
	if (part.status === 'requested') return fs.sagaRequested;
	return fs.sagaNotAvailable;
};

export const partMessage = (part, left) => {
	if (part.status === 'missing') return left > 0 ? fs.sagaNotYet : fs.sagaNoRequestsLeft;
	if (part.status === 'requested') return fs.sagaAlreadyRequested;
	if (part.status === 'upcoming') return fs.sagaComingSoon(part.year);
	if (part.status === 'package') return fs.sagaInPackageLong(part.package || '');
	return fs.sagaHidden;
};
