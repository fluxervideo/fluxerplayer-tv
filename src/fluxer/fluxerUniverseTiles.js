// FluxerPlayer: un universo tal como lo manda el Hub, y sus sagas con los títulos del servidor. Sin red.

const text = (value) => (typeof value === 'string' ? value : '');

/** Un universo del Hub, o null si no vale. */
export const parseUniverse = (raw) => (raw && raw.id ? {
	id: raw.id,
	name: text(raw.name),
	card: text(raw.card_image) || text(raw.hero_image),
	hero: text(raw.hero_image) || text(raw.card_image),
	logo: text(raw.logo_image),
	music: text(raw.music_url),
	movies: Number(raw.movies) || 0,
	series: Number(raw.series) || 0,
	titles: Array.isArray(raw.items) ? raw.items : [],
	sagas: (Array.isArray(raw.sagas) ? raw.sagas : []).filter((s) => s && s.id).map((s) => ({
		id: s.id, name: text(s.name), image: text(s.image), music: text(s.music_url), keys: Array.isArray(s.keys) ? s.keys.map(String) : []
	}))
} : null);

/** Las sagas de un universo con sus títulos (`found`: clave → título del servidor). Una sin nada no sale. */
export const universeTiles = (universe, found) => universe.sagas
	.map((saga) => ({...saga, items: saga.keys.map((key) => found[key]).filter(Boolean)}))
	.filter((saga) => saga.items.length);

export const isWatched = (item) => !!(item.UserData && item.UserData.Played);
