// FluxerPlayer: «Universos» (Star Wars, Marvel…): películas y series de una misma historia, repartidas en sagas.
// Los hace el Hub, que manda los títulos que este cliente puede abrir.

import {appRequest} from './fluxerHub.js';
import {readCopies} from './fluxerSagas.js';
import {duelGroups, parseUniverse, universeDuels, universeTiles} from './fluxerUniverseTiles.js';

/** Null si no se han podido leer. Los que enseñan parejas, al final. */
export const loadUniverses = async () => {
	const data = await appRequest('universes?side_by_side=1').catch(() => null);
	if (!data || !Array.isArray(data.universes)) return null;
	const all = data.universes.map(parseUniverse).filter(Boolean);
	return all.filter((u) => !u.sideBySide).concat(all.filter((u) => u.sideBySide));
};

// Sus títulos en el servidor, por su clave, y las parejas que se pueden abrir.
const readTitles = async (universe) => {
	const itemsOf = (t) => t.items || [];
	const copyOf = await readCopies([].concat(...universe.titles.map(itemsOf), ...universe.pairs.map((p) => itemsOf(p.original))));
	const first = (t) => itemsOf(t).map(copyOf).find(Boolean);
	const found = {};
	const originals = {};
	universe.titles.forEach((t) => {
		const item = first(t);
		if (item) found[`${t.media_type}:${t.tmdb_id}`] = item;
	});
	universe.pairs.forEach((p) => {
		const item = first(p.original);
		if (item) originals[p.key] = item;
	});
	return {found, duels: universeDuels(universe, found, originals)};
};

/** {universe, found, duels, items, tiles} con lo que lleva visto de cada título. Null si no se ha podido leer. */
export const loadUniverse = async (id) => {
	const data = await appRequest(`universes/${id}`).catch(() => null);
	const universe = parseUniverse(data && data.universe);
	if (!universe) return null;
	const {found, duels} = await readTitles(universe);
	return {universe, found, duels, items: Object.keys(found).map((key) => found[key]), tiles: universeTiles(universe, found)};
};

/** Las copias que asoman en el cartel de un universo de parejas. */
export const duelCovers = async (universe) => {
	const {duels} = await readTitles(universe);
	return [].concat(...duelGroups(universe, duels).map((g) => g.duels.map((d) => d.copy))).slice(0, 6);
};
