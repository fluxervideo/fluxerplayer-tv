// FluxerPlayer: un universo tal como lo manda el Hub, y sus sagas con los títulos del servidor. Sin red.

const text = (value) => (typeof value === 'string' ? value : '');

/** Un universo del Hub, o null si no vale. */
export const parseUniverse = (raw) => (raw && raw.id ? {
	id: raw.id,
	name: text(raw.name),
	card: text(raw.card_image) || text(raw.hero_image),
	hero: text(raw.hero_image) || text(raw.card_image),
	logo: text(raw.logo_image),
	movies: Number(raw.movies) || 0,
	series: Number(raw.series) || 0,
	titles: Array.isArray(raw.items) ? raw.items : [],
	sagas: (Array.isArray(raw.sagas) ? raw.sagas : []).filter((s) => s && s.id).map((s) => ({
		id: s.id, name: text(s.name), image: text(s.image), total: Number(s.total) || 0, keys: Array.isArray(s.keys) ? s.keys.map(String) : []
	}))
} : null);

/**
 * Las sagas de un universo con sus títulos (`found`: clave → título del servidor). Las que aún no tienen nada van con
 * `missing`; si no hay nada en ninguna, ninguna.
 */
export const universeTiles = (universe, found) => {
	const tiles = universe.sagas
		.map((saga) => ({...saga, items: saga.keys.map((key) => found[key]).filter(Boolean), missing: !saga.keys.length}))
		.filter((saga) => saga.items.length || (saga.missing && saga.total > 0));
	return tiles.some((saga) => saga.items.length) ? tiles : [];
};

export const isWatched = (item) => !!(item.UserData && item.UserData.Played);
