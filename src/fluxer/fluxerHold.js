// FluxerPlayer: mantener OK en lo que no es un título del servidor. Como menuHold.js, con el menú que diga `menu(elemento, held)`.
// `at()`: lo elegido (null deja pasar el OK a la página) y `press()`: lo que hace un OK corto.
import {onCleanup} from 'solid-js';
import {LONG_PRESS_MS} from '../utils/longPress.js';

export const sagaHold = ({at, press, menu}) => {
	let timer = null;
	let down = false;
	let opened = false;
	const end = () => {
		clearTimeout(timer);
		timer = null;
		down = false;
	};
	onCleanup(end);
	return {
		menu: () => !!at() && menu(at(), false),
		down: () => {
			if (down) return true;
			const it = at();
			if (!it) return false;
			down = true;
			opened = false;
			timer = setTimeout(() => {
				opened = !!menu(it, true);
				if (opened) end();
			}, LONG_PRESS_MS);
			return true;
		},
		up: () => {
			if (!down) return false;
			const acted = opened;
			end();
			if (!acted) press();
			return true;
		}
	};
};
