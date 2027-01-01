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
// La versión del inicio que se pide: con sus filas propias (recomendado, botones, géneros…).
const HOME = 2;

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

/** El inicio nuevo: con las filas del Hub. */
export const newHomeOn = hubRowsActive;

/** Las formas de los destacados; la primera, la normal. */
export const HERO_MODES = ['showcase', 'kayrousel', 'fluxer', 'moonfin', 'makd', 'bookshelf', 'gallery', 'banner', 'aya'];
export const heroModeOf = (style) => (style && HERO_MODES.includes(style.hero) ? style.hero : 'showcase');

/** Las filas que no llevan títulos. */
export const PANEL_KINDS = ['profile', 'play', 'shortcuts', 'genres', 'topics'];

// ── Traducción de las filas ────────────────────────────────────────────────

const flat = (text) => String(text || '').replace(/[_-]/g, '').toLowerCase();
const MOONFIN_ROWS = {librarytilessmall: 'library-tiles'};

/** La fila de la app para un tipo de Moonfin del Hub, o undefined. */
export const moonfinRow = (type) => {
	const wanted = flat(type);
	return DEFAULT_HOME_ROWS.find((row) => row.id === MOONFIN_ROWS[wanted] || flat(homeRowIdToServer(row.id)) === wanted);
};

export const rowIdOf = (row) => {
	if (row.kind === 'moonfin') return moonfinRow(row.moonfin_type)?.id || null;
	return ['list', 'platforms', 'sagas', 'ad', 'recommended', ...PANEL_KINDS].includes(row.kind) ? PREFIX + row.key : null;
};

export const isMediaBar = (row) => row.kind === 'moonfin' && flat(row.moonfin_type) === 'mediabar';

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
	const bar = (home.rows || []).findIndex(isMediaBar);
	return {
		homeRows, homeRowTypes, mediaBar: bar >= 0, heroMode: bar < 0 ? 'off' : heroModeOf(home.rows[bar].style),
		// Cuántas filas van antes de los destacados.
		heroAt: bar < 0 ? 0 : home.rows.slice(0, bar).filter(rowIdOf).length
	};
};

const styleOf = (entry) => {
	if (!entry) return null;
	const style = {};
	['type', 'details', 'imageType', 'hero'].forEach((key) => {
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
			const {homeRows, homeRowTypes, heroMode} = translateHome(data);
			locked.homeRows = homeRows;
			if (homeRowTypes) Object.assign(locked, {homeRowTypes}, legacyFields(homeRowTypes));
			locked.featuredBarStyle = heroMode;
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
	const next = await appRequest(`player-home?profile=${PROFILE}&home=${HOME}`, {owner: who});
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
	const next = await appRequest(`player-home?home=${HOME}`, {method: 'PUT', body, owner: who}).catch(() => null);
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
	locked.featuredBarStyle = before.heroMode;
	setHubLayers(hubSettingsToLocal(data.settings), locked);
	clearTimeout(saveTimer);
	saveTimer = setTimeout(save, 1200);
	return rest;
};

/** Guarda el orden de «Ordenar Inicio»: las filas que se ven, [{key, style}]. */
export const saveHubOrder = async (rows, style) => {
	clearTimeout(saveTimer);
	saveTimer = null;
	pending = null;
	const mine = ++latestSave;
	const who = owner;
	const body = {profile: PROFILE, rows: rows.map((row) => ({key: row.key, style: styleOf(row.style)})), all_style: style || (data && data.all_style) || null};
	const next = await appRequest(`player-home?home=${HOME}`, {method: 'PUT', body, owner: who}).catch(() => null);
	if (!next || who !== owner || mine !== latestSave) return false;
	await store(next);
	return true;
};

/** Cambia la forma de los destacados (el asistente y el control remoto). */
export const saveHeroMode = (mode) => {
	if (!hubRowsActive() || !HERO_MODES.includes(mode)) return Promise.resolve(false);
	const rows = (data.rows || []).map((row) => (isMediaBar(row) ? {...row, style: {...(row.style || {}), hero: mode}} : row));
	if (!rows.some(isMediaBar)) {
		const bar = (data.catalog || []).find(isMediaBar);
		if (!bar) return Promise.resolve(false);
		rows.unshift({...bar, style: {...(bar.style || {}), hero: mode}});
	}
	return saveHubOrder(rows);
};

/** Cuántas filas van antes de los destacados, y cuáles. */
export const rowsBeforeHero = () => {
	const rows = (data && data.rows) || [];
	const bar = rows.findIndex(isMediaBar);
	return bar < 0 ? [] : rows.slice(0, bar).map(rowIdOf).filter(Boolean);
};

/** Vuelve una fila, o el inicio entero, a lo de por defecto. */
export const restoreHubHome = async (row) => {
	const body = {profile: PROFILE};
	if (row) body.row = row;
	const next = await appRequest(`player-home/restore?home=${HOME}`, {method: 'POST', body});
	if (next) await store(next);
	return Boolean(next);
};

export const isHubRow = (row) => Boolean(row && row.fluxer);
/** Candados del Hub en una fila: 'remove', 'move' o 'style'. */
export const rowLocked = (row, what) => Boolean(hubRowsActive() && row && row.fluxer && row.fluxer.locks && row.fluxer.locks[what]);
