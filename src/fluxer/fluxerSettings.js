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
// del usuario sin tocarlo, y lo que cambie a mano con él puesto, encima.
let theme = {values: {}, changes: {}, onChange: null, onLeave: null};

export const setThemeLayer = (values, changes, {onChange = null, onLeave = null} = {}) => {
	theme = {values: values || {}, changes: changes || {}, onChange, onLeave};
};

/**
 * Lo que cambia el usuario con un tema Fluxer puesto. Lo que pone el tema se
 * queda como cambio del tema; elegir otro tema de los normales lo quita.
 * Devuelve lo que va a lo suyo.
 */
export const takeThemeChanges = (patch) => {
	if (!Object.keys(theme.values).length) return patch;
	if (patch.customThemeId !== undefined && patch.customThemeId !== theme.values.customThemeId) {
		const leave = theme.onLeave;
		theme = {values: {}, changes: {}, onChange: null, onLeave: null};
		if (leave) leave();
		return patch;
	}
	const own = {};
	const kept = {};
	Object.keys(patch).forEach((key) => {
		if (Object.prototype.hasOwnProperty.call(theme.values, key)) kept[key] = patch[key];
		else own[key] = patch[key];
	});
	if (Object.keys(kept).length) {
		theme.changes = {...theme.changes, ...kept};
		if (theme.onChange) theme.onChange(theme.changes);
	}
	return own;
};

// Con el modo Gaming el menú va siempre a la izquierda; lo elegido vuelve al quitarlo.
let gaming = false;

export const effectiveSettings = (chosen) => {
	const s = {
		...defaultSettings, ...FLUXER_DEFAULTS, ...hub.defaults, ...chosenOf(chosen), ...theme.values, ...theme.changes, ...FLUXER_LOCKED, ...hub.locked
	};
	gaming = gamingOn(s);
	if (gaming) s.navbarPosition = 'left';
	return s;
};

export const isLockedSetting = (key) =>
	Object.prototype.hasOwnProperty.call(FLUXER_LOCKED, key) || Object.prototype.hasOwnProperty.call(hub.locked, key) ||
	(gaming && key === 'navbarPosition');
