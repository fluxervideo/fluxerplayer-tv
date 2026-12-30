// FluxerPlayer: lo de los submenús del menú del modo Gaming (navEntries.js):
// las plataformas, las sagas y los géneros, cada uno con lo que abre. Se leen
// al abrir el menú y valen 10 minutos.
import {createSignal} from 'solid-js';
import * as connectionPool from '../services/connectionPool.js';
import {routeForItem} from '../state/libraryRoutes.js';
import {hubHome} from './fluxerHubHome.js';
import {groupGenres} from './fluxerGenres.js';
import {platformItems} from './fluxerRows.js';
import {sagaItems} from './fluxerSagas.js';
import {loadUniverses} from './fluxerUniverses.js';

const FRESH_MS = 10 * 60 * 1000;
const [lists, setLists] = createSignal({platforms: [], sagas: [], universes: [], genres: []});
let readAt = 0;
let reading = null;
let owner = null;

export const menuLists = lists;

const itemEntry = (kind) => (it) => {
	const [route, data] = routeForItem(it);
	return {key: `${kind}:${it._serverId || ''}:${(it._fluxerSaga && it._fluxerSaga.id) || it.Id}`, label: it.Name || '', route, data};
};

const read = async () => {
	const who = owner;
	const [platforms, sagas, universes, genres] = await Promise.all([
		platformItems().catch(() => []),
		sagaItems().catch(() => []),
		hubHome()?.universes === true ? loadUniverses().catch(() => null) : null,
		connectionPool.getGenresFromAllServers().then(groupGenres).catch(() => [])
	]);
	if (who !== owner) return;
	setLists({
		platforms: platforms.map(itemEntry('platform')),
		sagas: sagas.filter(Boolean).map(itemEntry('saga')),
		universes: (universes || []).map((u) => ({key: `universe:${u.id}`, label: u.name, route: `/fluxer/universe/${u.id}`, data: {}})),
		genres: genres.map((g) => ({
			key: `genre:${g.Id}`, label: g.Name, route: `/genrebrowse/${g.Id}`,
			data: {genre: {id: g.Id, name: g.Name, itemCount: g.ChildCount || 0, backdropUrl: '', _unifiedGenre: true, _names: g._names}}
		}))
	});
	// Sin nada (aún sin servidores), se vuelve a probar al minuto.
	const any = platforms.length || sagas.length || genres.length;
	readAt = Date.now() - (any ? 0 : FRESH_MS - 60 * 1000);
};

/** Con el menú a la vista; no hace nada si se leyó hace poco para la misma cuenta. */
export const refreshMenuLists = (who) => {
	if (who !== owner) {
		owner = who;
		forgetMenuLists();
	}
	if (reading || Date.now() - readAt < FRESH_MS) return reading;
	reading = read().catch(() => {}).finally(() => {
		reading = null;
	});
	return reading;
};

const forgetMenuLists = () => {
	readAt = 0;
	setLists({platforms: [], sagas: [], universes: [], genres: []});
};
