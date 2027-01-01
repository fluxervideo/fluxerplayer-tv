// FluxerPlayer: qué salvapantallas sale: el de Moonfin, el reloj digital o un
// vídeo. Los vídeos los manda el Hub y se guardan en el aparato.

import * as settings from '../state/settings.js';
import {getFromStorage, saveToStorage} from '../services/storage.js';
import {appRequest} from './fluxerHub.js';
import {fs} from './fluxerStrings.js';

const KEY = 'fluxer_screensaver_videos';

// Mientras no se haya leído nunca el Hub.
let categories = [{
	id: '1', name: 'Hoguera',
	videos: [['Hoguera 1', '54cSgCCPblM'], ['Hoguera 2', 'bnWQTWV1qzE'], ['Hoguera 3', 'kmythL1LppA'], ['Hoguera 4', 'rwj_fFwMI9Y'], ['Hoguera navideña', '4bLZnflPC14'], ['Hoguera con gato', 'WfrB7rENiI4']]
		.map(([name, id]) => ({name, id}))
}];

const parse = (list) => list.map((category) => ({
	id: String(category.id),
	name: String(category.name || ''),
	videos: (Array.isArray(category.videos) ? category.videos : [])
		.filter((video) => video && video.youtube_id)
		.map((video) => ({name: String(video.name || ''), id: video.youtube_id}))
})).filter((category) => category.videos.length);

/** Al entrar un usuario. Sin Hub, se sigue con lo que había. */
export const loadSaverVideos = async () => {
	const saved = await getFromStorage(KEY).catch(() => null);
	if (Array.isArray(saved)) categories = parse(saved);
	const data = await appRequest('screensaver-videos').catch(() => null);
	if (!data || !Array.isArray(data.categories)) return;
	categories = parse(data.categories);
	saveToStorage(KEY, data.categories).catch(() => {});
};

const category = (s) => categories.find((c) => c.id === s.fluxerSaverCategory) || categories[0] || null;

/** El vídeo elegido, o el primero: {name, id}. */
export const saverVideo = (s = settings.all()) => {
	const c = category(s);
	return c ? c.videos.find((v) => v.id === s.fluxerSaverVideo) || c.videos[0] : null;
};

/** 'moonfin', 'digitalClock' o 'videos'. */
export const saverStyle = (s = settings.all()) => {
	if (s.fluxerSaver === 'videos') return saverVideo(s) ? 'videos' : 'moonfin';
	return s.fluxerSaver === 'digitalClock' ? 'digitalClock' : 'moonfin';
};

// ── Ajustes ────────────────────────────────────────────────────────────────

export const saverOptions = () => [
	{value: 'moonfin', label: 'Moonfin'},
	{value: 'digitalClock', label: fs.saverDigitalClock}
].concat(categories.length ? [{value: 'videos', label: fs.saverVideos}] : []);
export const saverCategoryOptions = () => categories.map((c) => ({value: c.id, label: c.name}));
export const saverVideoOptions = (ctx) => {
	const c = category(ctx.settings);
	return c ? c.videos.map((v) => ({value: v.id, label: v.name})) : [];
};
export const saverCategoryId = (s) => (category(s) || {}).id || '';
export const saverVideoId = (s) => (saverVideo(s) || {}).id || '';

/** Las categorías con sus vídeos: {id, name, videos: [{id, name}]}. */
export const saverCategories = () => categories;
export const saverCategoryIds = () => categories.map((c) => c.id);

/** La categoría del vídeo [videoId], para los temas Fluxer. */
export const saverCategoryOf = (videoId) => (categories.find((c) => c.videos.some((v) => v.id === videoId)) || {}).id || null;
