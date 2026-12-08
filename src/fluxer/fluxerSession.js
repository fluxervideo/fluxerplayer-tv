// FluxerPlayer: lo que se hace con el Hub al entrar un usuario.

import {hasCompanions, syncCompanions} from './fluxerCompanions.js';

const FIRST_WAIT = 8000;

/**
 * Los servidores acompañantes del usuario. La primera vez se esperan, para que
 * el inicio salga ya con todo; después se ponen al día por detrás y, si
 * cambian, se vuelven a leer las bibliotecas.
 */
export const prepareCompanions = async (reload) => {
	const known = await hasCompanions().catch(() => false);
	const sync = syncCompanions().catch((e) => {
		console.warn('[fluxer] servidores', e);
		return false;
	});
	let late = known;
	if (!known) {
		await Promise.race([sync, new Promise((resolve) => setTimeout(resolve, FIRST_WAIT))]);
		late = !(await hasCompanions().catch(() => false));
	}
	if (late) sync.then((changed) => changed && reload());
};
