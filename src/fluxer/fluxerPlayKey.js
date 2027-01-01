// FluxerPlayer: el botón de reproducir del mando sobre un título lo empieza. Con música sonando, sigue siendo el suyo.
import {router} from '../app/router.js';
import {playRoute} from '../state/libraryRoutes.js';
import {audio} from '../state/audioPlayer.js';

const PLAYABLE = ['Movie', 'Series', 'Season', 'Episode', 'Video', 'MusicVideo'];

/** False deja pasar la tecla. */
export const playKey = (item) => {
	if (!item || audio.active || PLAYABLE.indexOf(item.Type) < 0 || (item._fluxerSaga && item._fluxerSaga.page)) return false;
	const [path, data] = playRoute(item);
	router.to(path, data);
	return true;
};
