// FluxerPlayer: documentos (PDF) de una película o serie. Se suben desde el
// Hub a un servidor y el Hub da la lista con enlaces firmados. Salen entre los
// extras de la ficha, un grupo por categoría, y se abren en el lector de PDF.
//
// Enganches: los extras de la ficha (pages/Details/load.js), sus grupos
// (extraCategories.js), la portada (utils/helpers.js getImageUrl), el lector
// (pages/Media/Reader.jsx, utils/books.js fetchBook, bookProgress.js) y la
// pulsación en la ficha (Details.jsx).

import {appRequest} from './fluxerHub.js';
import {DOCUMENT_PREFIX, documentCovers} from './fluxerDocumentCovers.js';

export const ID_PREFIX = DOCUMENT_PREFIX;
export const CATEGORIES = ['books', 'art', 'other'];
/** La clave del extra con su categoría. */
export const CATEGORY_KEY = 'FluxerDocumentCategory';

const CACHE_MS = 5 * 60 * 1000;
const cache = new Map();
const byId = new Map();
const seriesTmdb = new Map();

export const isDocumentId = (id) => typeof id === 'string' && id.startsWith(ID_PREFIX);
export const isDocument = (item) => !!item && isDocumentId(item.Id);
export const documentById = (id) => byId.get(Number(String(id).replace(ID_PREFIX, ''))) || null;

const expired = (d) => d.expiresAt && Date.now() > d.expiresAt - 2 * 60 * 1000;

const fromJson = (json, type, tmdbId) => {
	const id = Number(json && json.id);
	const title = String((json && json.title) || '').trim();
	if (!id || !json.url || !title) return null;
	const num = (k) => (typeof json[k] === 'number' ? json[k] : null);
	return {
		id, title, type, tmdbId,
		url: json.url,
		category: CATEGORIES.includes(json.category) ? json.category : 'other',
		season: num('season'), episode: num('episode'), spoilerUntilSeason: num('spoiler_until_season'),
		language: String(json.language || '').trim(), pages: num('pages'),
		coverUrl: json.cover_url || null,
		expiresAt: num('expires_at') ? num('expires_at') * 1000 : null
	};
};

/** Los documentos de una película (movie) o serie (series), de la caché si son de hace poco. */
export const fetchDocuments = async (type, tmdbId, {fresh = false} = {}) => {
	const key = `${type}:${tmdbId}`;
	const held = cache.get(key);
	if (!fresh && held && Date.now() - held.at < CACHE_MS && !held.docs.some(expired)) return held.docs;
	const data = await appRequest(`documents?type=${type}&tmdb_id=${encodeURIComponent(tmdbId)}`, {quiet: true});
	if (!data) return held ? held.docs : [];
	const docs = ((data && data.documents) || []).map((raw) => fromJson(raw, type, tmdbId)).filter(Boolean);
	docs.forEach((d) => {
		byId.set(d.id, d);
		if (d.coverUrl) documentCovers.set(ID_PREFIX + d.id, d.coverUrl);
	});
	cache.set(key, {at: Date.now(), docs});
	return docs;
};

/** El documento con su enlace al día, para abrirlo. */
export const freshDocument = async (id) => {
	const doc = documentById(id);
	if (!doc || !expired(doc)) return doc;
	await fetchDocuments(doc.type, doc.tmdbId, {fresh: true});
	return documentById(id);
};

const tmdbOf = (item) => {
	const ids = (item && item.ProviderIds) || {};
	const key = Object.keys(ids).find((k) => k.toLowerCase() === 'tmdb');
	return key && ids[key] ? String(ids[key]) : null;
};

const tmdbOfSeries = async (api, seriesId) => {
	if (!seriesId) return null;
	if (seriesTmdb.has(seriesId)) return seriesTmdb.get(seriesId);
	try {
		const tmdb = tmdbOf(await api.getItem(seriesId));
		if (tmdb) seriesTmdb.set(seriesId, tmdb);
		return tmdb;
	} catch (e) {
		return null;
	}
};

/** Las temporadas vistas enteras; null si no se ha podido saber. */
const watchedSeasons = async (api, seriesId) => {
	try {
		const data = await api.getSeasons(seriesId);
		return new Set(((data && data.Items) || []).filter((s) => s.UserData && s.UserData.Played && s.IndexNumber != null).map((s) => s.IndexNumber));
	} catch (e) {
		return null;
	}
};

/** Los que van en la ficha de [item]: película, todos; serie, los de toda la serie; temporada y episodio, los suyos. */
const forPage = (docs, item) => docs.filter((d) => {
	switch (item.Type) {
		case 'Movie': return d.type === 'movie';
		case 'Series': return d.type === 'series' && d.season == null && d.episode == null;
		case 'Season': return d.type === 'series' && d.episode == null && d.season != null && d.season === item.IndexNumber;
		case 'Episode': return d.type === 'series' && d.season != null && d.season === item.ParentIndexNumber && d.episode === item.IndexNumber;
		default: return false;
	}
});

const items = new Map();

/** [doc] como un extra más (el mismo objeto cada vez). */
export const toItem = (doc) => {
	const key = ID_PREFIX + doc.id;
	const known = items.get(key);
	if (known && known._doc === doc) return known;
	const lang = doc.language && doc.language !== 'es' ? ' · ' + doc.language.toUpperCase() : '';
	const it = {
		Id: key, Name: doc.title, Type: 'Book', _doc: doc, _fluxerDocument: true,
		ImageTags: doc.coverUrl ? {Primary: 'fluxer'} : {}, PrimaryImageAspectRatio: 0.7,
		Subtitle: 'PDF' + lang, [CATEGORY_KEY]: doc.category
	};
	items.set(key, it);
	return it;
};

/** Los extras en PDF de la ficha de [item], sin los que destripan una temporada sin terminar. */
export const documentExtras = async (api, item) => {
	if (!item || !['Movie', 'Series', 'Season', 'Episode'].includes(item.Type)) return [];
	try {
		const isMovie = item.Type === 'Movie';
		const seriesId = item.Type === 'Series' ? item.Id : item.SeriesId;
		const tmdb = isMovie || item.Type === 'Series' ? tmdbOf(item) || (await tmdbOfSeries(api, item.Id)) : await tmdbOfSeries(api, seriesId);
		if (!tmdb) return [];
		let docs = forPage(await fetchDocuments(isMovie ? 'movie' : 'series', tmdb), item);
		if (!isMovie && docs.some((d) => d.spoilerUntilSeason != null)) {
			const watched = await watchedSeasons(api, seriesId);
			docs = docs.filter((d) => d.spoilerUntilSeason == null || (watched && watched.has(d.spoilerUntilSeason)));
		}
		return docs.map(toItem);
	} catch (e) {
		return [];
	}
};
