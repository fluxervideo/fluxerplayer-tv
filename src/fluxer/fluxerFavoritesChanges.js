// FluxerPlayer: aviso de que un favorito ha cambiado (aquí o en otra app, por
// el socket), para volver a pedir las filas de favoritos del inicio y la
// pantalla de Favoritos. userDataSync solo repinta lo que ya hay, así que un
// favorito nuevo no entraba.
//
// Enganches: userDataSync.publishAll (cualquier cambio de IsFavorite),
// pages/Home.jsx y FluxerFavorites.jsx.

const SETTLE_MS = 800;

/** Las filas de favoritos del inicio (state/homeRows.js, FAVORITES). */
export const FAVORITE_SECTIONS = {
	favoriteMovies: true,
	favoriteSeries: true,
	favoriteEpisodes: true,
	favoritePeople: true,
	favoriteArtists: true,
	favoriteMusicVideos: true,
	favoriteAlbums: true,
	favoriteSongs: true
};

const listeners = new Set();
let timer = null;
let revision = 0;

export const favoritesRevision = () => revision;

export const onFavoritesChanged = (listener) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

/** Varios cambios seguidos cuentan como uno. */
export const favoritesChanged = () => {
	clearTimeout(timer);
	timer = setTimeout(() => {
		revision++;
		listeners.forEach((listener) => {
			try {
				listener();
			} catch (e) { /* una pantalla que falla no para a las demás */ }
		});
	}, SETTLE_MS);
};
