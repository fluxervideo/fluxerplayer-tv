// FluxerPlayer: cuando algo del Hub no se ha podido cargar, por qué: no hay internet, o Fluxer se está
// actualizando. Mientras dure se vuelve a mirar solo, y en cuanto se arregla se vuelve a pedir.
import {createEffect, createSignal, on, onCleanup} from 'solid-js';
import {platformFetch} from '../services/secureFetch.js';
import {getServerUrl} from '../services/jellyfinApi.js';
import {FLUXER_HUB_URL} from './fluxerConfig.js';
import {fs} from './fluxerStrings.js';

const EVERY = 5000;
const TIMEOUT = 5000;

// El estado con el que responde; null si no responde nadie.
const status = (url) => platformFetch(url, {headers: {Accept: 'application/json'}}, TIMEOUT).then((r) => r.status, () => null);

/** 'offline', 'updating' o '' (el Hub responde: el fallo ha sido otro, o ya ha pasado). */
export const findTrouble = async () => {
	// Sin token contesta 401: basta para saber que está en marcha.
	const hub = await status(`${FLUXER_HUB_URL}/api/app/me`);
	if (hub !== null) return hub >= 500 ? 'updating' : '';
	const server = getServerUrl();
	return server && await status(`${server}/System/Info/Public`) !== null ? 'updating' : 'offline';
};

const textOf = (trouble, other) => (trouble === 'offline' ? fs.troubleOffline : trouble === 'updating' ? fs.troubleUpdating : other);

/** Para un fallo suelto: lo que pasa o, si no es de conexión, `other`. */
export const troubleText = async (other) => textOf(await findTrouble().catch(() => ''), other);

/** `failed()`: no se ha podido cargar. Devuelve lo que se dice (`other()` si no es de conexión) y llama a `retry` al arreglarse. */
export const useTrouble = (failed, retry, other) => {
	const [trouble, setTrouble] = createSignal('');
	let timer = null;
	let turn = 0;
	const stop = () => {
		turn++;
		clearTimeout(timer);
	};
	const check = async (mine, was) => {
		const found = await findTrouble().catch(() => '');
		if (mine !== turn) return;
		if (found) {
			setTrouble(found);
			timer = setTimeout(() => check(mine, true), EVERY);
		} else if (was) retry();
	};
	createEffect(on(() => !!failed(), (now) => {
		stop();
		setTrouble('');
		if (now) check(turn, false);
	}));
	onCleanup(stop);
	return () => textOf(trouble(), other());
};
