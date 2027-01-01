// FluxerPlayer: cuentas de lo que lleva visto de una saga. Sin red.

/** «movie:603», «series:1399»; '' sin número de TMDb. */
export const titleKey = (item) => {
	const ids = (item && item.ProviderIds) || {};
	const name = Object.keys(ids).find((k) => k.toLowerCase() === 'tmdb');
	return name && ids[name] ? `${item.Type === 'Series' ? 'series' : 'movie'}:${ids[name]}` : '';
};

/** De 0 a 1; 0 también si el Hub no dice qué títulos tiene. */
export const percentOf = (keys, watched) => (Array.isArray(keys) && keys.length ? keys.filter((k) => watched[String(k)]).length / keys.length : 0);
