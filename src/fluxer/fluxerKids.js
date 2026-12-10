// FluxerPlayer: cuentas Fluxer Kids. El Hub dice si la cuenta es Kids, con su
// PIN de adulto: la app entra en modo niños sin forma de salir, y el PIN se
// pide para abrir el menú de cuentas (cerrar sesión o cambiar de cuenta).
// Los ajustes de la tele son del aparato, así que se guarda de qué cuenta es.
import * as settings from '../state/settings.js';

const UNLOCK_MS = 60 * 1000;
let unlockedUntil = 0;

/** Si la cuenta abierta es de Fluxer Kids, según lo último que dijo el Hub. */
export const isKidsAccount = (s = settings.all()) => s.kidsModeEnabled === true && Boolean(s.fluxerKidsOwner);

/** Con la respuesta de /app/me de `owner`: modo niños y PIN si es Kids; si ya no lo es, vuelta a la app normal. */
export const applyKids = (me, owner) => {
	if (!me || !owner) return;
	const s = settings.all();
	const kids = me.kids;
	if (kids) {
		const hash = typeof kids.pin_hash === 'string' ? kids.pin_hash : '';
		if (s.kidsModeEnabled !== true || s.kidsPinHash !== hash || s.fluxerKidsOwner !== owner) {
			settings.update({kidsModeEnabled: true, kidsPinHash: hash, fluxerKidsOwner: owner}, {silent: true});
		}
	} else if (s.fluxerKidsOwner) {
		settings.update({kidsModeEnabled: false, kidsPinHash: '', fluxerKidsOwner: ''}, {silent: true});
	}
};

/** Tras el PIN bueno, un minuto para abrir el menú de cuentas. */
export const unlockAdult = () => {
	unlockedUntil = Date.now() + UNLOCK_MS;
};

/** Si el menú de cuentas se puede abrir sin pedir nada: cuenta normal, o recién desbloqueado (y lo gasta). */
export const takeAdultUnlock = () => {
	if (!isKidsAccount()) return true;
	if (Date.now() < unlockedUntil) {
		unlockedUntil = 0;
		return true;
	}
	return false;
};
