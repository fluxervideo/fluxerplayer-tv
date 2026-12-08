// FluxerPlayer: los ajustes que cambia el usuario se guardan en el Hub, por
// cuenta y tipo de aparato, no en el plugin del servidor.

import {appRequest} from './fluxerHub.js';
import {PROFILE, hubRowsActive} from './fluxerHubHome.js';

// Nunca van al Hub: claves de API y las filas (van con el inicio).
const NEVER = [
	'mdblistApiKey', 'tmdbApiKey', 'homeSections', 'homeRowOrder', 'homeRowTypes', 'homeRowsStyle', 'homeRowInfoOverlay',
	'modernCardsOnMyMediaRow', 'homeRowImageTypes', 'homeRowsImageType', 'homeImageTypeContinueWatching', 'seerrRows'
];
const ROW_KEYS = ['homeRows', 'homeRowTypes', 'homeRowsStyle', 'homeRowOverlay', 'modernCardsOnMyMediaRow', 'homeRowImageTypes', 'homeRowsImageType'];

const path = `player-settings?profile=${PROFILE}`;

/** Los ajustes guardados de ese usuario; null sin conexión o sin nada guardado. */
export const hubSettings = async (owner) => {
	const data = await appRequest(path, {owner});
	return data && data.settings && !Array.isArray(data.settings) ? data.settings : null;
};

/** Añade esos cambios a lo guardado (otros aparatos guardan claves que aquí no existen). */
export const saveHubSettings = async (changes, owner) => {
	const wire = {...changes};
	NEVER.forEach((key) => delete wire[key]);
	if (wire.mediaBarMode !== undefined) {
		wire.mediaBarEnabled = wire.mediaBarMode !== 'off';
		if (!wire.mediaBarEnabled) delete wire.mediaBarMode;
	}
	if (!Object.keys(wire).length) return;
	const current = await appRequest(path, {owner, rethrow: true});
	if (!current) return;
	const before = current.settings && !Array.isArray(current.settings) ? current.settings : {};
	await appRequest('player-settings', {method: 'PUT', body: {profile: PROFILE, settings: {...before, ...wire}}, owner, rethrow: true});
};

/** De lo leído del plugin solo quedan las claves; lo demás, lo del Hub. */
export const withoutHubKeys = (fromPlugin, fromHub) => {
	const out = {...fromHub};
	if (hubRowsActive()) ROW_KEYS.forEach((key) => delete out[key]);
	['tmdbApiKey', 'mdblistApiKey'].forEach((key) => {
		if (fromPlugin[key] !== undefined) out[key] = fromPlugin[key];
	});
	return out;
};
