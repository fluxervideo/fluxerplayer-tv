// FluxerPlayer: lo que sale encima de la app (avisos, QR del portal, reportar).
// Uno detrás de otro; los pinta FluxerCards.jsx.

import {createSignal} from 'solid-js';
import {playSound} from './fluxerSounds.js';

const [queue, setQueue] = createSignal([]);

export const currentCard = () => queue()[0] || null;
export const fluxerShow = (card) => {
	// Sin botones propios es que algo ha fallado.
	const sound = card.sound || (card.kind === 'card' && !card.buttons ? 'error' : '');
	if (sound) playSound(sound);
	setQueue(queue().concat([card]));
};
export const closeCard = () => setQueue(queue().slice(1));
// Quita una sin contestarla (la que ya no hace falta).
export const removeCard = (card) => setQueue(queue().filter((c) => c !== card));
