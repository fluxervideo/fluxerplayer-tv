// FluxerPlayer: qué ajuste de la app es cada opción de un tema Fluxer y cómo se
// escribe. Las opciones viajan a la cuenta con los nombres y valores del Hub.

import {localToProfile, profileToLocal} from '../state/settingsSync.js';
import {saverCategoryIds, saverCategoryOf} from './fluxerSaver.js';

// Las de aspecto: con un tema puesto, cambiarlas es siempre cambiar el tema.
// Las de ALSO, solo si el tema las trae.
const LOOK = {
	navbarColor: 'navbarColor', navbarOpacity: 'navbarOpacity', browsingBlur: 'backdropBlurHome', detailsScreenBlur: 'backdropBlurDetail',
	oledMode: 'oledMode', cardFocusExpansion: 'cardFocusZoom', seasonalSurprise: 'seasonalTheme', seasonalDensity: 'seasonalDensity',
	seasonalFollower: 'seasonalFollower', focusColor: 'focusBorderColor', loadingAnimationSize: 'loadingAnimationSize',
	loadingAnimationPosition: 'loadingAnimationPosition', loadingAnimationSpeed: 'loadingAnimationSpeed',
	// Solo de aquí, sin nombre en la cuenta de Moonfin.
	sakuraSize: 'fluxerSakuraSize', decoration: 'fluxerDecorations'
};
const ALSO = {homeBackdropStyle: 'homeBackdropStyle', detailsBackdropEnabled: 'detailsBackdropEnabled', use24HourClock: 'clockDisplay', clockBehavior: 'showClock'};
const OURS = ['sakuraSize', 'decoration'];
const SAVER = ['screensaverEnabled', 'fluxerSaver', 'fluxerSaverCategory', 'fluxerSaverVideo'];

/** Opción → ajuste de esta app. */
export const OPTION_KEYS = {...LOOK, ...ALSO};
const BY_LOCAL = {};
Object.keys(OPTION_KEYS).forEach((option) => {
	BY_LOCAL[OPTION_KEYS[option]] = option;
});

export const isSaverKey = (key) => SAVER.includes(key);
export const optionOf = (key) => (isSaverKey(key) ? 'screensaver' : BY_LOCAL[key] || null);
export const isLookKey = (key) => isSaverKey(key) || (Boolean(BY_LOCAL[key]) && !ALSO[BY_LOCAL[key]]);

/** El valor de un ajuste de [s], como viaja. */
export const encodeOption = (option, s) => {
	const key = OPTION_KEYS[option];
	if (OURS.includes(option)) return s[key];
	if (option === 'focusColor') return s[key] || 'themeDefault';
	const wire = localToProfile(s, [key])[option];
	return wire === undefined ? null : wire;
};

/** Los cuatro ajustes del salvapantallas van en una sola opción. */
export const encodeSaver = (s) => {
	if (s.screensaverEnabled === false) return 'off';
	if (s.fluxerSaver === 'digitalClock') return 'clock';
	if (s.fluxerSaver !== 'videos') return 'moonfin';
	if (s.fluxerSaverVideo && saverCategoryOf(s.fluxerSaverVideo)) return `video:${s.fluxerSaverVideo}`;
	return saverCategoryIds().includes(s.fluxerSaverCategory) ? `videos:${s.fluxerSaverCategory}` : 'videos';
};

const decodeSaver = (wire) => {
	if (typeof wire !== 'string') return null;
	if (wire === 'off') return {screensaverEnabled: false};
	if (wire === 'moonfin') return {screensaverEnabled: true, fluxerSaver: 'moonfin'};
	if (wire === 'clock') return {screensaverEnabled: true, fluxerSaver: 'digitalClock'};
	const videos = (category, video) => ({screensaverEnabled: true, fluxerSaver: 'videos', fluxerSaverCategory: category, fluxerSaverVideo: video});
	if (wire === 'videos') return videos('', '');
	if (wire.startsWith('videos:')) return videos(wire.slice(7), '');
	if (wire.startsWith('video:')) {
		const id = wire.slice(6);
		const category = saverCategoryOf(id);
		// Aún sin los vídeos, o ya quitado: se queda el del usuario.
		if (category) return videos(category, id);
	}
	return null;
};

/** Los ajustes que ponen [options]. Lo que esta versión no conozca se ignora. */
export const optionSettings = (options) => {
	const wire = {};
	const out = {};
	Object.keys(OPTION_KEYS).forEach((option) => {
		const value = options[option];
		if (value === undefined || value === null) return;
		if (option === 'focusColor') {
			if (value !== 'themeDefault') wire.focusColor = value;
		} else if (OURS.includes(option)) out[OPTION_KEYS[option]] = value;
		else wire[option] = value;
	});
	return {...out, ...profileToLocal(wire), ...decodeSaver(options.screensaver)};
};

/** El ajuste que representa una opción en la vista previa de Ajustes. */
export const settingOfOption = (id) => OPTION_KEYS[id] || {screensaver: 'screensaverEnabled', loadingLogo: 'loadingAnimationImage'}[id] || 'focusBorderColor';
