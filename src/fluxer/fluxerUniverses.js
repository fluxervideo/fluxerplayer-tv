// FluxerPlayer: «Universos» (Star Wars, Marvel…): películas y series de una misma historia, repartidas en sagas.
// Los hace el Hub, que manda los títulos que este cliente puede abrir.

import {appRequest} from './fluxerHub.js';
import {readCopies} from './fluxerSagas.js';
import {parseUniverse, universeTiles} from './fluxerUniverseTiles.js';

/** Null si no se han podido leer. */
export const loadUniverses = async () => {
	const data = await appRequest('universes').catch(() => null);
	return data && Array.isArray(data.universes) ? data.universes.map(parseUniverse).filter(Boolean) : null;
};

/** {universe, items, tiles} con lo que lleva visto de cada título. Null si no se ha podido leer. */
export const loadUniverse = async (id) => {
	const data = await appRequest(`universes/${id}`).catch(() => null);
	const universe = parseUniverse(data && data.universe);
	if (!universe) return null;
	const copyOf = await readCopies([].concat(...universe.titles.map((t) => t.items || [])));
	const found = {};
	universe.titles.forEach((t) => {
		const item = (t.items || []).map(copyOf).find(Boolean);
		if (item) found[`${t.media_type}:${t.tmdb_id}`] = item;
	});
	return {universe, items: Object.keys(found).map((key) => found[key]), tiles: universeTiles(universe, found)};
};
