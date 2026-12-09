// FluxerPlayer: los ajustes por capas. Se guarda solo lo que elige el usuario;
// por debajo van los valores de Moonfin, los de Fluxer y los que manda el Hub,
// y por encima lo que Fluxer o el Hub dejan fijado.

import {defaultSettings} from '../context/defaultSettings.js';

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

export const effectiveSettings = (chosen) => ({
	...defaultSettings, ...FLUXER_DEFAULTS, ...hub.defaults, ...chosenOf(chosen), ...FLUXER_LOCKED, ...hub.locked
});

export const isLockedSetting = (key) =>
	Object.prototype.hasOwnProperty.call(FLUXER_LOCKED, key) || Object.prototype.hasOwnProperty.call(hub.locked, key);
