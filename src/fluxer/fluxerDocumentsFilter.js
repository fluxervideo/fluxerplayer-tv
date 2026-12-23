// FluxerPlayer: filtro «Con PDF» de las bibliotecas. El Hub da la lista de
// películas y series con algún documento (por id de TMDb) y aquí se buscan en
// cada servidor, para pedir la biblioteca solo con esos ids.
//
// Enganches: utils/libraryFilters.js (NO_FILTERS), el panel de «Ordenar y
// filtrar» (pages/Library/libraryModel.js) y las lecturas de la biblioteca
// (pages/Library/Library.jsx).

import {appRequest} from './fluxerHub.js';

const TTL_MS = 10 * 60 * 1000;
const PAGE = 1000;

let titles = null;
const byApi = new WeakMap();

/** «Movie.123» / «Series.456» de lo que tiene PDF. */
const keys = () => {
	if (titles && Date.now() - titles.at < TTL_MS) return titles.keys;
	const read = appRequest('documents/titles', {quiet: true}).then((data) => {
		if (!data) throw new Error('Hub sin respuesta');
		const out = new Set();
		[['movie', 'Movie'], ['series', 'Series']].forEach(([field, type]) => (data[field] || []).forEach((id) => out.add(`${type}.${id}`)));
		return out;
	});
	titles = {at: Date.now(), keys: read};
	read.catch(() => {
		if (titles && titles.keys === read) titles = null;
	});
	return read;
};

const keyOf = (it) => {
	if (!it || (it.Type !== 'Movie' && it.Type !== 'Series')) return null;
	const ids = it.ProviderIds || {};
	const k = Object.keys(ids).find((name) => name.toLowerCase() === 'tmdb');
	return k && ids[k] ? `${it.Type}.${ids[k]}` : null;
};

const read = async (api) => {
	const wanted = await keys();
	if (!wanted.size) return [];
	const found = [];
	for (let start = 0; ; start += PAGE) {
		const res = await api.getItems({
			Recursive: true, IncludeItemTypes: 'Movie,Series', CollapseBoxSetItems: false, Fields: 'ProviderIds',
			ImageTypeLimit: 0, StartIndex: start, Limit: PAGE, EnableTotalRecordCount: false
		});
		const page = (res && res.Items) || [];
		page.forEach((it) => {
			const key = keyOf(it);
			if (key && wanted.has(key)) found.push(it.Id);
		});
		if (page.length < PAGE) return found;
	}
};

/** Ids en el servidor de [api] de las películas y series con PDF. Falla si el Hub no responde. */
export const documentItemIds = (api) => {
	const held = byApi.get(api);
	if (held && Date.now() - held.at < TTL_MS) return held.ids;
	const ids = read(api);
	byApi.set(api, {at: Date.now(), ids});
	ids.catch(() => {
		if (byApi.get(api) && byApi.get(api).ids === ids) byApi.delete(api);
	});
	return ids;
};

const EMPTY = {Items: [], TotalRecordCount: 0};

/** getItems de [api] con [params], solo con lo que tiene PDF. */
export const getItemsWithDocuments = async (api, params) => {
	let ids;
	try {
		ids = await documentItemIds(api);
	} catch (e) {
		return EMPTY;
	}
	if (!ids.length) return EMPTY;
	return api.getItems({...params, Ids: ids.join(','), CollapseBoxSetItems: false});
};
