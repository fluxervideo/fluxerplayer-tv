// FluxerPlayer: lo que la vista de Favoritos de Fluxer pide y cómo lo agrupa,
// sin nada de pantalla para poder probarlo con node.
//
// Pestañas Todo / Películas / Series y filtro Todos / Pendientes / Vistas.
// «Todo» va en filas por tipo; Películas y Series, en cuadrícula.

export const TABS = ['all', 'movies', 'series'];
export const STATUSES = ['all', 'pending', 'watched'];

// Los grupos de «Todo», en este orden. Lista para ver no: va por Seerr, que en
// Fluxer está apagado.
export const GROUPS = [
	{key: 'series', types: 'Series', cardType: 'poster'},
	{key: 'movie', types: 'Movie', cardType: 'poster'},
	{key: 'episode', types: 'Episode', cardType: 'landscape'},
	{key: 'collection', types: 'BoxSet', cardType: 'poster'},
	{key: 'person', types: 'Person', cardType: 'circle'},
	{key: 'musicVideo', types: 'MusicVideo', cardType: 'landscape'},
	{key: 'artist', types: 'MusicArtist', cardType: 'circle'},
	{key: 'album', types: 'MusicAlbum', cardType: 'square'},
	{key: 'song', types: 'Audio', cardType: 'square'}
];

// Lo único que se puede tener visto o pendiente.
export const WATCHABLE = ['series', 'movie', 'episode'];

export const ALL_TYPES = GROUPS.map((g) => g.types).join(',');

export const groupOf = (key) => GROUPS.find((g) => g.key === key) || null;

const TYPE_TO_GROUP = GROUPS.reduce((map, g) => {
	map[g.types] = g.key;
	return map;
}, {});

/** Los grupos que salen en «Todo» con este filtro. */
export const groupsFor = (status) => (status === 'all' ? GROUPS : GROUPS.filter((g) => WATCHABLE.includes(g.key)));

/** El grupo de la cuadrícula: la pestaña, o el grupo abierto con «Ver todo». */
export const gridGroup = (tab, open) => (tab === 'movies' ? 'movie' : tab === 'series' ? 'series' : open || null);

/** Los tipos que cuentan para Pendientes y Vistas en la pestaña. */
export const scopeTypes = (tab) => (tab === 'movies' ? 'Movie' : tab === 'series' ? 'Series' : 'Series,Movie,Episode');

/** El parámetro Filters del servidor. */
export const filtersFor = (status, groupKey) => {
	if (!WATCHABLE.includes(groupKey) || status === 'all') return 'IsFavorite';
	return status === 'pending' ? 'IsFavorite,IsUnplayed' : 'IsFavorite,IsPlayed';
};

const played = (it) => !!(it && it.UserData && it.UserData.Played);

/** ¿Pasa el filtro? Para el modo de varios servidores, que filtra aquí. */
export const matchesStatus = (it, status) =>
	status === 'all' || !WATCHABLE.includes(TYPE_TO_GROUP[it.Type]) || (status === 'pending' ? !played(it) : played(it));

/** Todos los favoritos de varios servidores repartidos por grupo. */
export const bucket = (items) => {
	const out = {};
	GROUPS.forEach((g) => {
		out[g.key] = [];
	});
	(items || []).forEach((it) => {
		const key = TYPE_TO_GROUP[it && it.Type];
		if (key) out[key].push(it);
	});
	return out;
};

/** Pendientes y vistas de lo que abarca la pestaña, para el modo de varios servidores. */
export const statusCounts = (byGroup, tab) => {
	const types = scopeTypes(tab).split(',');
	const items = GROUPS.filter((g) => types.includes(g.types)).flatMap((g) => byGroup[g.key] || []);
	return {pending: items.filter((it) => !played(it)).length, watched: items.filter(played).length};
};

/** «T1 E17» de un episodio, o ''. */
export const episodeCode = (ep) =>
	ep && ep.ParentIndexNumber != null && ep.IndexNumber != null ? `T${ep.ParentIndexNumber} E${ep.IndexNumber}` : '';

/** El nombre de la tarjeta: un episodio lleva su serie y número. */
export const cardName = (it) => {
	if (!it) return '';
	if (it.Type === 'Episode') return [it.SeriesName, episodeCode(it) || it.Name].filter(Boolean).join(' · ');
	return it.Name || '';
};

// Lo que se puede ordenar, con el mismo almacenamiento que la vista de Moonfin.
export const SORTS = [
	{key: 'SortName', field: 'SortName', order: 'Ascending'},
	{key: 'DateCreated', field: 'DateCreated', order: 'Descending'},
	{key: 'PremiereDate', field: 'PremiereDate', order: 'Descending'},
	{key: 'CommunityRating', field: 'CommunityRating', order: 'Descending'},
	{key: 'CriticRating', field: 'CriticRating', order: 'Descending'},
	{key: 'DatePlayed', field: 'DatePlayed', order: 'Descending'},
	{key: 'Runtime', field: 'Runtime', order: 'Ascending'}
];

export const sortOf = (key) => SORTS.find((s) => s.key === key) || SORTS[0];

/** El orden hecho aquí, para el modo de varios servidores. */
export const sortLocally = (items, key) => {
	const s = sortOf(key);
	const asc = s.order === 'Ascending';
	const value = (it) => {
		switch (s.key) {
			case 'SortName': return (it.SortName || it.Name || '').toLowerCase();
			case 'DateCreated': return it.DateCreated || '';
			case 'PremiereDate': return it.PremiereDate || '';
			case 'CommunityRating': return it.CommunityRating || 0;
			case 'CriticRating': return it.CriticRating || 0;
			case 'DatePlayed': return (it.UserData && it.UserData.LastPlayedDate) || '';
			case 'Runtime': return it.RunTimeTicks || 0;
			default: return '';
		}
	};
	return items.slice().sort((a, b) => {
		const x = value(a);
		const y = value(b);
		const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y));
		return asc ? c : -c;
	});
};
