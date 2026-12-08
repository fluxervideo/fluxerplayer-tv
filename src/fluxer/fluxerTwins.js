// FluxerPlayer: la copia, en un servidor acompañante, del mismo archivo que
// tiene el servidor de la cuenta. Es la que se reproduce y la que se abre.

import {api, createApiForServer, getUserId} from '../services/jellyfinApi.js';
import {executeAll, getApiForItem, serverTags} from '../services/connectionPool.js';
import {getActiveServer} from '../services/multiServerManager.js';
import {COPIES_KEY, copiesOf, withoutCopies} from '../utils/mergedCopies.js';
import {hasCompanions} from './fluxerCompanions.js';
import {hubMe} from './fluxerHub.js';
import {asVersion, keptAmong, partsOf, sameFile, titleOf, twinStream} from './fluxerSameFile.js';

const PLAY_TIMEOUT = 5000;
const PICK_TIMEOUT = 4000;
const KEEP_FOR = 30 * 60 * 1000;
const FIELDS = 'Path,MediaSources';

const cache = new Map();

const orNull = (promise, ms) =>
	Promise.race([promise.catch(() => null), new Promise((resolve) => setTimeout(() => resolve(null), ms))]);

// Las carpetas que comparten los servidores, si el Hub las dice.
const sharedFolders = async () => {
	const me = await hubMe().catch(() => null);
	const list = me?.server?.direct_paths;
	return Array.isArray(list) ? list.map((p) => p && p.prefix).filter((p) => typeof p === 'string' && p) : [];
};

const searchCompanions = (active, name, type) =>
	executeAll(async (serverApi, server) => {
		if (server.serverId === active.serverId) return [];
		const result = await serverApi.getItems({
			SearchTerm: name, IncludeItemTypes: type, Recursive: true, Limit: 30, Fields: FIELDS, EnableTotalRecordCount: false
		});
		return result?.Items || [];
	});

const movieTwin = async (raw, active, isListed) => {
	const names = [raw.Name, titleOf(raw.Path)].filter(Boolean);
	for (const name of names.filter((n, i) => names.indexOf(n) === i)) {
		const found = (await searchCompanions(active, name, 'Movie')).find((c) => sameFile(raw, c, isListed));
		if (found) return found;
	}
	return null;
};

const episodeTwin = async (raw, active, isListed) => {
	if (!raw.SeriesName) return null;
	const folders = partsOf(raw.Path);
	const series = (await searchCompanions(active, raw.SeriesName, 'Series')).find(
		(s) => typeof s.Path === 'string' && folders.includes(partsOf(s.Path).pop())
	);
	if (!series) return null;
	const result = await getApiForItem(series).getItems({
		ParentId: series.Id, IncludeItemTypes: 'Episode', Recursive: true, Fields: FIELDS, EnableTotalRecordCount: false
	});
	const tags = {};
	Object.keys(serverTags({})).forEach((key) => (tags[key] = series[key]));
	const found = (result?.Items || []).find((c) => sameFile(raw, c, isListed));
	return found ? {...found, ...tags} : null;
};

const find = async (id, server, mediaSourceId) => {
	const active = await getActiveServer();
	if (!active || (server && server._serverId && server._serverId !== active.serverId)) return null;
	if (!(await hasCompanions())) return null;
	const own = await api.getItem(id);
	if (own.Type !== 'Movie' && own.Type !== 'Episode') return null;
	const raw = asVersion(own, mediaSourceId);
	if (!raw || typeof raw.Path !== 'string') return null;
	const folders = await sharedFolders();
	const isListed = (path) => folders.some((prefix) => path.startsWith(prefix));
	if (folders.length && !isListed(raw.Path)) return null;
	const found = await (raw.Type === 'Movie' ? movieTwin : episodeTwin)(raw, active, isListed);
	if (!found) return null;
	const tags = {};
	Object.keys(serverTags({})).forEach((key) => (tags[key] = found[key]));
	const full = await getApiForItem(tags).getItem(found.Id);
	return {id: found.Id, server: tags, raw, full, position: own.UserData?.PlaybackPositionTicks || 0};
};

/**
 * La copia que se reproduce en lugar de `id`, o null. `picks` son la versión y
 * las pistas elegidas; vuelven las de la copia.
 */
export const twinToPlay = async (id, server, picks = {}) => {
	const key = `${getUserId()}|${server?._serverId || ''}|${id}|${picks.mediaSourceId || ''}`;
	let entry = cache.get(key);
	if (!entry || Date.now() - entry.at > KEEP_FOR) {
		entry = {at: Date.now(), read: find(id, server, picks.mediaSourceId)};
		cache.set(key, entry);
		entry.read.catch(() => cache.delete(key));
	}
	const twin = await orNull(entry.read, PLAY_TIMEOUT);
	if (!twin) return null;
	return {
		id: twin.id,
		server: twin.server,
		position: twin.position,
		picks: {
			audioStreamIndex: twinStream(twin.raw, twin.full, 'Audio', picks.audioStreamIndex),
			subtitleStreamIndex: twinStream(twin.raw, twin.full, 'Subtitle', picks.subtitleStreamIndex)
		}
	};
};

/** La tarjeta sin las copias que son el mismo archivo que otra de un acompañante. */
export const withoutSameFiles = async (card) => {
	const copies = copiesOf(card);
	if (copies.length < 2) return card;
	const active = await getActiveServer();
	const isCompanion = (i) => Boolean(active) && Boolean(copies[i]._serverId) && copies[i]._serverId !== active.serverId;
	const [folders, details] = await Promise.all([
		sharedFolders(),
		Promise.all(copies.map((copy) => orNull(
			Promise.resolve().then(() => copy._serverUrl
				? createApiForServer(copy._serverUrl, copy._serverAccessToken, copy._serverUserId, copy._serverType || 'jellyfin')
					.getItems({Ids: copy.Id, Fields: FIELDS, EnableTotalRecordCount: false})
				: api.getItems({Ids: copy.Id, Fields: FIELDS, EnableTotalRecordCount: false}))
				.then((result) => (result?.Items || [])[0] || null),
			PICK_TIMEOUT
		)))
	]);
	const kept = keptAmong(details, {isCompanion, isDirect: (_, path) => folders.some((prefix) => path.startsWith(prefix))});
	if (kept.length === copies.length) return card;
	const [first, ...rest] = kept.map((i) => withoutCopies(copies[i]));
	return {...first, [COPIES_KEY]: rest};
};
