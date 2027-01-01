// FluxerPlayer: los ajustes por capas. Se guarda solo lo que elige el usuario;
// por debajo van los valores de Moonfin, los de Fluxer y los que manda el Hub,
// y por encima lo que Fluxer o el Hub dejan fijado.

import {defaultSettings} from '../context/defaultSettings.js';
import {gamingOn} from './fluxerGamingMode.js';

const FLUXER_DEFAULTS = {
	navbarPosition: 'left',
	sidebarStyle: 'classic',
	homeRowsStyle: 'carousel',
	featuredBarStyle: 'fluxer',
	mediaBarSourceType: 'fluxerTrending',
	personalRatingStyle: 'stars',
	personalRatingIntervals: 21,
	customThemeId: 'fluxer'
};

const FLUXER_LOCKED = {
	maxBitrate: 200000000,
	maxVideoResolution: 'auto',
	preferTranscode: false,
	mergeRecentRowsByType: false,
	mediaBarMdblistEnabled: false,
	homeRowsMdblistEnabled: false,
	unifiedLibraryMode: true,
	mergeLibrariesByType: false,
	useMoonfinPlugin: true,
	alwaysAuthenticate: false,
	showSeerrButton: false,
	showFriendsButton: false,
	displayAudioRows: false,
	setupWizardSeen: true,
	updateNotificationsEnabled: true
};

/** Marca de que lo guardado ya es solo lo elegido. */
const CHOSEN = 'fluxerChosen';

let hub = {defaults: {}, locked: {}};

export const setHubLayers = (defaults, locked) => {
	hub = {defaults: defaults || {}, locked: locked || {}};
};

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Lo elegido por el usuario, de lo que había guardado (antes se guardaba todo). */
export const chosenOf = (stored) => {
	if (!stored) return {[CHOSEN]: true};
	if (stored[CHOSEN]) return stored;
	const chosen = {[CHOSEN]: true};
	Object.keys(stored).forEach((key) => {
		if (!same(stored[key], defaultSettings[key])) chosen[key] = stored[key];
	});
	return chosen;
};

// El tema Fluxer puesto (fluxerThemePacks.js): lo que pone va por encima de lo
// del usuario sin tocarlo.
let theme = {values: {}, take: null};

export const setThemeLayer = (values, take = null) => {
	theme = {values: values || {}, take};
};

/** Lo que cambia el usuario con un tema Fluxer puesto: lo de aspecto se guarda como cambio del tema. Devuelve lo que va a lo suyo. */
export const takeThemeChanges = (patch) => (theme.take ? theme.take(patch, theme.values) : patch);

// Con el modo Gaming el menú va siempre a la izquierda; lo elegido vuelve al quitarlo.
let gaming = false;

/** Lo del usuario, sin el tema. */
export const ownSettings = (chosen) => ({...defaultSettings, ...FLUXER_DEFAULTS, ...hub.defaults, ...chosenOf(chosen)});

export const effectiveSettings = (chosen) => {
	const s = {...ownSettings(chosen), ...theme.values, ...FLUXER_LOCKED, ...hub.locked};
	gaming = gamingOn(s);
	if (gaming) s.navbarPosition = 'left';
	return s;
};

export const isLockedSetting = (key) =>
	Object.prototype.hasOwnProperty.call(FLUXER_LOCKED, key) || Object.prototype.hasOwnProperty.call(hub.locked, key) ||
	(gaming && key === 'navbarPosition');
