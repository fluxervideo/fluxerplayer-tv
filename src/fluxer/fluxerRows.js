// FluxerPlayer: contenido de las filas del Hub (listas, plataformas, sagas) y
// lectura de una fila en todos los servidores del usuario.

import {HOME_ROW_ITEM_FIELDS, api, createApiForServer, getServerUrl} from '../services/jellyfinApi.js';
import * as multiServerManager from '../services/multiServerManager.js';
import {getApiForItem, serverTags} from '../services/connectionPool.js';
import {titleMatchKeys} from '../utils/mergedCopies.js';
import {isSameServer} from '../utils/pickedRows.js';
import {accountsInUse} from './fluxerCompanions.js';
import {HEALTH_TIMEOUT_MS, markDown} from './fluxerServerHealth.js';
import {appRequest} from './fluxerHub.js';
import {hubHome} from './fluxerHubHome.js';
import {HOME_SAGAS, sagaItems} from './fluxerSagas.js';
import {groupGenres} from './fluxerGenres.js';
import {loadTopics} from './fluxerTopics.js';
import {getGenresFromAllServers} from '../services/connectionPool.js';

const CHUNK = 100;
const COMPANION_TIMEOUT = HEALTH_TIMEOUT_MS;

const itemsOf = (res) => (Array.isArray(res) ? res : (res && res.Items) || []);
const norm = (text) => String(text || '').trim().toLowerCase();
const within = (promise, ms) => Promise.race([
	promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
]);

/** Los servidores del usuario, el suyo primero: [{api, account, tags, own}]. */
export const userServers = async () => {
	const [all, active] = await Promise.all([multiServerManager.getAllServersArray(), multiServerManager.getActiveServer()]);
	const accounts = await accountsInUse(all, active);
	return accounts
		.map((account) => ({
			account,
			own: isSameServer(account.url, getServerUrl()),
			tags: serverTags(account),
			api: createApiForServer(account.url, account.accessToken, account.userId, account.serverType)
		}))
		.sort((a, b) => Number(b.own) - Number(a.own));
};

const tag = (items, server) => (server.own ? items : items.map((item) => ({...item, ...server.tags})));

/** Lee en los acompañantes; uno que falla o tarda no cuenta. Listas por servidor. */
export const readCompanions = async (read) => {
	const servers = (await userServers().catch(() => [])).filter((s) => !s.own);
	const lists = await Promise.all(servers.map((s) =>
		within(Promise.resolve(read(s.api, s)), COMPANION_TIMEOUT).then((res) => tag(itemsOf(res), s)).catch((e) => {
			// Tarda o no responde (un 502/503/504 del proxy también): se aparta un rato.
			if (e && (e.message === 'timeout' || [502, 503, 504].includes(e.status))) markDown(s.account.url);
			return [];
		})));
	return lists.filter((list) => list.length);
};

/** Sin repetir un título que está en varios servidores: se queda el primero. */
export const withoutRepeats = (items) => {
	const seen = new Set();
	return items.filter((item) => {
		const keys = titleMatchKeys(item);
		if (keys.some((key) => seen.has(key))) return false;
		keys.forEach((key) => seen.add(key));
		return true;
	});
};

/** Lo del servidor del usuario más lo de los acompañantes, por fecha (la más nueva antes). */
export const joinByDate = (own, lists, dateOf) => {
	if (!lists.length) return own;
	const all = withoutRepeats([].concat(own, ...lists));
	return all
		.map((item, i) => ({item, i, d: dateOf(item) || ''}))
		.sort((a, b) => (a.d === b.d ? a.i - b.i : a.d < b.d ? 1 : -1))
		.map((x) => x.item);
};

/** Los títulos de esos ids en un servidor, en ese orden. */
export const itemsInOrder = async (server, ids) => {
	const found = {};
	for (let at = 0; at < ids.length; at += CHUNK) {
		const res = await server.api.getItems({
			Ids: ids.slice(at, at + CHUNK).join(','), Fields: `${HOME_ROW_ITEM_FIELDS},ProviderIds`, EnableTotalRecordCount: false
		});
		tag(itemsOf(res), server).forEach((item) => (found[item.Id] = item));
	}
	return ids.map((id) => found[id]).filter(Boolean);
};

/** Títulos del Hub ([{items: [{server_url, item_id}]}]) como elementos, en el orden del Hub. */
export const hubTitles = async (titles) => {
	const servers = await userServers();
	const wanted = (titles || []).map((title) => {
		const copies = Array.isArray(title.items) ? title.items : [];
		for (const copy of copies) {
			const server = servers.findIndex((s) => isSameServer(s.account.url, copy.server_url));
			if (server >= 0) return {server, id: String(copy.item_id)};
		}
		return null;
	}).filter(Boolean);
	const found = await Promise.all(servers.map((server, i) =>
		itemsInOrder(server, wanted.filter((w) => w.server === i).map((w) => w.id)).catch(() => [])));
	return wanted.map((w) => found[w.server].find((item) => item.Id === w.id)).filter(Boolean);
};

const listItems = async (key) => {
	const list = await appRequest(`player-home/lists/${encodeURIComponent(key)}`);
	return list ? hubTitles(list.items) : [];
};

/** Las colecciones de los servidores que son plataformas según el Hub. */
export const platformItems = async () => {
	const names = ((hubHome() || {}).platforms || []).map(norm);
	if (!names.length) return [];
	const servers = await userServers();
	const lists = await Promise.all(servers.map((server) => within(server.api.getItems({
		IncludeItemTypes: 'BoxSet', Recursive: true, SortBy: 'SortName', SortOrder: 'Ascending',
		Fields: 'PrimaryImageAspectRatio,ChildCount,RecursiveItemCount', Limit: 300
	}), COMPANION_TIMEOUT).then((res) => tag(itemsOf(res), server)).catch(() => [])));
	const seen = new Set();
	return [].concat(...lists).filter((item) => {
		const name = norm(item.Name);
		return names.includes(name) && !seen.has(name) && seen.add(name);
	});
};

/** El nombre de la fila «Plataformas» del inicio. */
export const platformsTitle = () => ((hubHome() || {}).rows || []).find((row) => row.kind === 'platforms')?.name || '';

// De cuántos de los últimos vistos se parte, cuántos parecidos se piden de cada uno y cuántos salen.
const SEEDS = 5;
const SIMILAR = 12;
const RECOMMENDED = 20;

/** «Recomendado para ti»: lo parecido a lo último que ha visto, mezclado y sin lo ya visto. */
export const recommendedItems = async () => {
	const seen = itemsOf(await api.getItems({
		IncludeItemTypes: 'Movie,Episode', Filters: 'IsPlayed', SortBy: 'DatePlayed', SortOrder: 'Descending', Recursive: true, Limit: 40, EnableTotalRecordCount: false
	}));
	const seeds = [...new Set(seen.map((item) => (item.Type === 'Episode' ? item.SeriesId : item.Id)).filter(Boolean))].slice(0, SEEDS);
	const lists = await Promise.all(seeds.map((id) => api.getSimilar(id, SIMILAR).then(itemsOf).catch(() => [])));
	const out = [];
	const used = new Set(seeds);
	for (let at = 0; at < SIMILAR && out.length < RECOMMENDED; at++) {
		lists.forEach((list) => {
			const item = list[at];
			if (!item || out.length >= RECOMMENDED || used.has(item.Id) || (item.UserData && item.UserData.Played)) return;
			used.add(item.Id);
			out.push(item);
		});
	}
	// Lo parecido llega sin los datos de la tarjeta.
	return out.length ? itemsInOrder({api, own: true}, out.map((item) => item.Id)) : [];
};

/** Lo que va en una fila del Hub. */
export const hubRowItems = async (section) => {
	const {kind, config} = section.fluxer;
	if (kind === 'list') return config && config.list ? listItems(config.list) : [];
	if (kind === 'platforms') return platformItems();
	if (kind === 'sagas') return sagaItems(HOME_SAGAS);
	if (kind === 'recommended') return recommendedItems();
	if (kind === 'genres') return groupGenres(await getGenresFromAllServers());
	if (kind === 'topics') return (await loadTopics() || []).map((topic) => ({Id: `topic-${topic.id}`, Name: topic.name, topic}));
	// Los botones no llevan nada dentro: los pone la fila (fluxerHomeTiles.js).
	return [{Id: section.id, Type: 'FluxerPanel'}];
};

/**
 * Lo de una biblioteca, leída en cada servidor que la tiene y por fecha. Un
 * servidor que falla no quita la fila, salvo que fallen todos.
 */
export const readLibrary = async (lib, read, dateOf) => {
	const members = lib._members || [lib];
	let failed = null;
	const lists = await Promise.all(members.map((member) => {
		const own = !member._serverUrl || isSameServer(member._serverUrl, getServerUrl());
		const from = own ? api : getApiForItem(member) || api;
		const wait = Promise.resolve().then(() => read(from, member.Id));
		return (own ? wait : within(wait, COMPANION_TIMEOUT))
			.then((res) => tag(itemsOf(res), {own, tags: own ? null : {
				_serverId: member._serverId, _serverName: member._serverName, _serverUrl: member._serverUrl,
				_serverUserId: member._serverUserId, _serverAccessToken: member._serverAccessToken, _serverType: member._serverType
			}}))
			.catch((e) => {
				failed = e;
				return null;
			});
	}));
	const answers = lists.filter(Boolean);
	if (!answers.length) throw failed;
	const filled = answers.filter((list) => list.length);
	return filled.length > 1 ? joinByDate(filled[0], filled.slice(1), dateOf) : filled[0] || [];
};
