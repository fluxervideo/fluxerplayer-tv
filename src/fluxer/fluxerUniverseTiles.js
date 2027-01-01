// FluxerPlayer: un universo tal como lo manda el Hub, y sus sagas con los títulos del servidor. Sin red.

const text = (value) => (typeof value === 'string' ? value : '');

// Cuántos días después de la original salió la copia (negativo, antes), o null.
const daysBetween = (original, copy) => {
	const [a, b] = [original, copy].map((date) => Date.parse(`${date}T00:00:00Z`));
	return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 86400000);
};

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
	description: text(raw.description),
	// Cada película, al lado de la que copia: con aspecto propio y siempre la última.
	sideBySide: raw.side_by_side === true,
	pairs: (Array.isArray(raw.pairs) ? raw.pairs : []).filter((p) => p && p.key && p.original).map((p) => ({
		key: String(p.key), original: p.original, days: daysBetween(p.original.release_date, p.release_date), year: Number(text(p.release_date).slice(0, 4)) || 0
	})),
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

/** Las parejas con las dos en el servidor. `originals`: clave de la copia → la original. */
export const universeDuels = (universe, found, originals) => universe.pairs
	.filter((p) => found[p.key] && originals[p.key])
	.map((p) => ({key: p.key, copy: found[p.key], original: originals[p.key], days: p.days, year: p.year || found[p.key].ProductionYear || 0}));

/** Las parejas por grupos: las del último año (`year`) y, detrás, las demás en su saga (`name`). */
export const duelGroups = (universe, duels) => {
	const last = Math.max(0, ...duels.map((d) => d.year));
	const isLast = (d) => last > 0 && d.year === last;
	const seen = {};
	const groups = last ? [{year: last, name: '', duels: duels.filter(isLast)}] : [];
	const take = (name, list) => {
		const own = list.filter((d) => d && !isLast(d) && !seen[d.key] && (seen[d.key] = true));
		if (own.length) groups.push({year: 0, name, duels: own});
	};
	universe.sagas.forEach((saga) => take(saga.name, saga.keys.map((key) => duels.find((d) => d.key === key))));
	return groups;
};

/** Las que no copian a ninguna. */
export const aloneItems = (universe, found) => Object.keys(found).filter((key) => !universe.pairs.some((p) => p.key === key)).map((key) => found[key]);
