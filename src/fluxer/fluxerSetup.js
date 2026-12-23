// FluxerPlayer: el asistente del principio, en ventanas una detrás de otra:
// modo (Gaming o clásico), tema y cumpleaños. Sale una vez a todos, también a
// quien ya usaba la app, y otra vez cuando sube VERSION. Cada paso se puede
// saltar y todo está después en Ajustes.
import * as settings from '../state/settings.js';
import {router} from '../app/router.js';
import {getFromStorage, saveToStorage} from '../services/storage.js';
import {fluxerShow} from './fluxerCards.js';
import {GAMING_KEY, gamingOffered} from './fluxerGaming.js';
import {DYNAMIC, birthday, chooseThemePack} from './fluxerThemePacks.js';
import {isKidsAccount} from './fluxerKids.js';
import {fs} from './fluxerStrings.js';

const KEY = 'fluxer_setup_version';
const VERSION = 1;

const ask = (title, text, buttons) => new Promise((resolve) => {
	fluxerShow({kind: 'card', title, text, buttons, onAnswer: resolve});
});

/** Lo que haya elegido abrir sale al final (Ajustes, en la página que toque). */
export const runSetup = async () => {
	const start = await ask(fs.setupTitle, fs.setupSubtitle, [
		{id: 'cancel', label: fs.setupSkipAll},
		{id: 'start', label: fs.setupStart, primary: true}
	]);
	if (start !== 'start') return;
	if (gamingOffered()) {
		const mode = await ask(fs.setupMode, `${fs.gamingMode}: ${fs.gamingModeHint}\n\n${fs.classicMode}: ${fs.classicModeHint}`, [
			{id: 'classic', label: fs.classicMode},
			{id: 'gaming', label: fs.gamingMode, primary: true}
		]);
		if (mode === 'classic' || mode === 'gaming') settings.set(GAMING_KEY, mode === 'gaming');
	}
	let then = null;
	const theme = await ask(fs.themeIntroTitle, fs.setupThemeText, [
		{id: 'cancel', label: fs.themeAsIs},
		{id: 'pick', label: fs.themeIntroStart},
		{id: 'dynamic', label: fs.dynamicTheme, primary: true}
	]);
	if (theme === 'dynamic') await chooseThemePack(DYNAMIC);
	else if (theme === 'pick') then = 'themes';
	if (!birthday() && !isKidsAccount()) {
		const born = await ask(fs.birthdayAsk, fs.birthdaySetupHint, [
			{id: 'cancel', label: fs.skipForLater},
			{id: 'set', label: fs.birthdaySet, primary: true}
		]);
		if (born === 'set' && !then) then = 'fluxerAccount';
	}
	if (then) setTimeout(() => router.to('/settings', {initial: then}), 50);
};

/** Una vez por VERSION. Devuelve si ha salido. */
export const askSetupOnce = async () => {
	const seen = Number(await getFromStorage(KEY).catch(() => VERSION)) || 0;
	if (seen >= VERSION) return false;
	await saveToStorage(KEY, VERSION).catch(() => {});
	runSetup();
	return true;
};
