// FluxerPlayer: qué suena al moverse por los menús. El tema manda solo el nombre
// (o su propio archivo); si esta versión no lo conoce, el normal.
const SETS = {
	normal: {name: 'step', order: [0, 1, 2, 3, 4]},
	// Cada paso, la siguiente nota del estribillo de «Jingle Bells» (do, re, mi, fa, sol).
	christmas: {name: 'bell', order: [
		2, 2, 2, 2, 2, 2, 2, 4, 0, 1, 2,
		3, 3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 2, 1, 4,
		2, 2, 2, 2, 2, 2, 2, 4, 0, 1, 2,
		3, 3, 3, 3, 3, 2, 2, 2, 4, 4, 3, 1, 0
	]},
	none: {name: '', order: []}
};

/** `chosen`: {name, file} del tema. */
export const menuSound = (chosen) => {
	const {name, file} = chosen || {};
	if (file) return {id: file, file};
	const id = Object.prototype.hasOwnProperty.call(SETS, name) ? name : 'normal';
	return {id, ...SETS[id]};
};

/** Lo que toca en el paso `step`; '' si nada. */
export const soundAt = (sound, step) => {
	if (sound.file) return sound.file;
	return sound.order.length ? sound.name + sound.order[step % sound.order.length] : '';
};
