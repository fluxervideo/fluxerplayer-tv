// FluxerPlayer: el inicio que manda el Hub para la tele (player-home): las
// filas con su estilo y los valores por defecto y fijados de los ajustes. Se
// guarda en el aparato. Lo que el usuario cambia de las filas vuelve al Hub.

import {getFromStorage, saveToStorage} from '../services/storage.js';
import {DEFAULT_HOME_ROWS, homeRowIdToServer} from '../utils/homeLayout.js';
import {legacyFields, readRowTypes} from '../utils/homeRowTypes.js';
import {activeOwner, appRequest} from './fluxerHub.js';
import {setHubLayers} from './fluxerSettings.js';

export const PROFILE = 'tv';
const KEY = 'fluxer_home';
const PREFIX = 'fluxer:';
const FIRST_WAIT = 5000;

let data = null;
let owner = null;
let deps = null;
let latestSave = 0;

/** state/settings.js y settingsSync.js, sin importarse en círculo. */
export const connectHubHome = (connected) => {
	deps = connected;
};

export const hubHome = () => data;
export const hubRowsActive = () => Boolean(data && Array.isArray(data.rows));

// ── Traducción de las filas ────────────────────────────────────────────────

const flat = (text) => String(text || '').replace(/[_-]/g, '').toLowerCase();
const MOONFIN_ROWS = {librarytilessmall: 'library-tiles'};

/** La fila de la app para un tipo de Moonfin del Hub, o undefined. */
export const moonfinRow = (type) => {
	const wanted = flat(type);
	return DEFAULT_HOME_ROWS.find((row) => row.id === MOONFIN_ROWS[wanted] || flat(homeRowIdToServer(row.id)) === wanted);
};

const rowIdOf = (row) => {
	if (row.kind === 'moonfin') return moonfinRow(row.moonfin_type)?.id || null;
	return ['list', 'platforms', 'sagas', 'ad'].includes(row.kind) ? PREFIX + row.key : null;
};

const isMediaBar = (row) => row.kind === 'moonfin' && flat(row.moonfin_type) === 'mediabar';

/** El inicio del Hub como lo entiende la app: {homeRows, homeRowTypes, mediaBar}. */
export const translateHome = (home) => {
	const homeRows = [];
	const rows = {};
	const add = (row, enabled) => {
		const id = rowIdOf(row);
		if (!id || homeRows.some((r) => r.id === id)) return;
		const own = id.startsWith(PREFIX);
		homeRows.push({
			id,
			name: own ? String(row.name || '') : moonfinRow(row.moonfin_type).name,
			enabled,
			order: homeRows.length,
			fluxer: {
				key: row.key, kind: row.kind, config: row.config || null, locks: row.locks || {},
				detailStyle: row.detail_style || null
			}
		});
		if (enabled && row.style) rows[id] = row.style;
	};
	(home.rows || []).forEach((row) => add(row, true));
	(home.catalog || []).forEach((row) => add(row, false));
	const all = home.all_style || {};
	const homeRowTypes = readRowTypes({all: {...all, type: all.type || 'carousel'}, rows});
	return {homeRows, homeRowTypes, mediaBar: (home.rows || []).some(isMediaBar)};
};

const styleOf = (entry) => {
	if (!entry) return null;
	const style = {};
	['type', 'details', 'imageType'].forEach((key) => {
		if (entry[key] !== undefined && entry[key] !== '') style[key] = entry[key];
	});
	return Object.keys(style).length ? style : null;
};

/** Lo que se manda al Hub con esas filas y estilos. */
export const homeToHub = (home, homeRows, homeRowTypes) => {
	const rows = homeRows.filter((r) => r.enabled && r.fluxer)
		.sort((a, b) => a.order - b.order)
		.map((r) => ({key: r.fluxer.key, style: styleOf(homeRowTypes?.rows?.[r.id])}));
	// La barra de arriba y lo que esta app no sabe pintar siguen en su sitio.
	(home.rows || []).forEach((row, at) => {
		if (!rowIdOf(row)) rows.splice(Math.min(at, rows.length), 0, {key: row.key, style: styleOf(row.style)});
	});
	return {profile: PROFILE, rows, all_style: homeRowTypes ? styleOf(homeRowTypes.all) : home.all_style || null};
};

// ── Capas de ajustes ───────────────────────────────────────────────────────

// «mediaBarEnabled» apagado es aquí el estilo «off».
export const hubSettingsToLocal = (wire) => {
	if (!wire || typeof wire !== 'object') return {};
	const local = deps.profileToLocal(wire);
	if (wire.mediaBarEnabled === false) local.featuredBarStyle = 'off';
	delete local.homeRows;
	delete local.tmdbApiKey;
	delete local.mdblistApiKey;
	return local;
};

const apply = () => {
	if (!data) {
		setHubLayers({}, {});
	} else {
		const defaults = hubSettingsToLocal(data.settings);
		const locked = hubSettingsToLocal(data.locked);
		if (hubRowsActive()) {
			const {homeRows, homeRowTypes, mediaBar} = translateHome(data);
			locked.homeRows = homeRows;
			if (homeRowTypes) Object.assign(locked, {homeRowTypes}, legacyFields(homeRowTypes));
			if (!mediaBar) locked.featuredBarStyle = 'off';
		}
		setHubLayers(defaults, locked);
	}
	deps.refresh();
};

const store = async (next) => {
	if (JSON.stringify(next) === JSON.stringify(data)) return;
	data = next;
	apply();
	await saveToStorage(KEY, {owner, data}).catch(() => {});
};

export const refreshHubHome = async () => {
	const who = activeOwner();
	const started = latestSave;
	const next = await appRequest(`player-home?profile=${PROFILE}`, {owner: who});
	if (next && who === activeOwner() && who === owner && started === latestSave) await store(next);
};

/** Al entrar un usuario: lo guardado al momento y lo nuevo por detrás. */
export const prepareHubHome = async () => {
	const who = activeOwner();
	if (who !== owner) {
		owner = who;
		const saved = await getFromStorage(KEY).catch(() => null);
		data = saved && saved.owner === who ? saved.data : null;
		apply();
	}
	const refresh = refreshHubHome().catch((e) => console.warn('[fluxer] inicio', e));
	if (!data) await Promise.race([refresh, new Promise((resolve) => setTimeout(resolve, FIRST_WAIT))]);
};

// ── Guardar ────────────────────────────────────────────────────────────────

let saveTimer = null;
let pending = null;

const save = async () => {
	saveTimer = null;
	const body = pending;
	const mine = ++latestSave;
	const who = owner;
	const next = await appRequest('player-home', {method: 'PUT', body, owner: who}).catch(() => null);
	if (who !== owner || mine !== latestSave || saveTimer) return;
	pending = null;
	// Si no se ha podido guardar, se vuelve a lo que hay en el Hub.
	if (next) await store(next);
	else apply();
};

/**
 * Los cambios de filas van al Hub, no al aparato. Devuelve el resto del cambio.
 */
export const takeHomeChanges = (current, patch) => {
	if (!hubRowsActive() || !('homeRows' in patch || 'homeRowTypes' in patch)) return patch;
	const {homeRows = current.homeRows, homeRowTypes = current.homeRowTypes, ...rest} = patch;
	Object.keys(legacyFields(current.homeRowTypes)).concat('homeRowOverlay').forEach((key) => delete rest[key]);
	const before = translateHome(data);
	// Los candados del Hub: ni quitar ni mover lo que no se puede.
	const kept = homeRows.filter((r) => r.fluxer).map((r) => {
		const was = before.homeRows.find((b) => b.id === r.id);
		return was?.enabled && r.fluxer.locks.remove ? {...r, enabled: true} : r;
	});
	const body = homeToHub(data, kept, homeRowTypes);
	if (JSON.stringify(body) === JSON.stringify(homeToHub(data, before.homeRows, before.homeRowTypes)) && !pending) return rest;
	pending = body;
	const locked = hubSettingsToLocal(data.locked);
	Object.assign(locked, {homeRows: kept, homeRowTypes}, legacyFields(homeRowTypes));
	if (!before.mediaBar) locked.featuredBarStyle = 'off';
	setHubLayers(hubSettingsToLocal(data.settings), locked);
	clearTimeout(saveTimer);
	saveTimer = setTimeout(save, 1200);
	return rest;
};

/** Vuelve una fila, o el inicio entero, a lo de por defecto. */
export const restoreHubHome = async (row) => {
	const body = {profile: PROFILE};
	if (row) body.row = row;
	const next = await appRequest('player-home/restore', {method: 'POST', body});
	if (next) await store(next);
	return Boolean(next);
};

export const isHubRow = (row) => Boolean(row && row.fluxer);
/** Candados del Hub en una fila: 'remove', 'move' o 'style'. */
export const rowLocked = (row, what) => Boolean(hubRowsActive() && row && row.fluxer && row.fluxer.locks && row.fluxer.locks[what]);
