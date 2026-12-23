// FluxerPlayer: los temas Fluxer (formato 1.0): un tema de Moonfin con sus
// opciones de la app (menú, destacados, filas, ficha, efecto, salvapantallas…).
// Se piden a la cuenta y se guardan en el aparato.
//
// Lo que pone el tema va por encima de los ajustes del usuario sin tocarlos
// (capa de fluxerSettings.js): al quitarlo, vuelven los suyos. Lo que cambie a
// mano con el tema puesto vale hasta que entre otro.
//
// El tema dinámico es el que toque cada día (lo dice el Hub, también el del
// cumpleaños); no cambia en mitad de un vídeo.
//
// Enganches: fluxerSettings.js (la capa), state/settings.js (los cambios),
// fluxerWatcher.js (pedirlos) y Ajustes › Tema (fluxerThemes.js).

import * as settings from '../state/settings.js';
import {profileToLocal} from '../state/settingsSync.js';
import {getFromStorage, saveToStorage} from '../services/storage.js';
import {isBuiltInThemeId, registerStoreTheme} from '../theme/themeRegistry.js';
import {setThemeLayer} from './fluxerSettings.js';
import {appRequest} from './fluxerHub.js';
import {saverCategoryOf} from './fluxerSaver.js';

const FORMAT = 1;
export const DYNAMIC = '@dynamic';
const DEVICE = 'tv';

const DATA_KEY = 'fluxer_themes_data';
const CHOICE_KEY = 'fluxer_theme';
const CHANGES_KEY = 'fluxer_theme_changes';

/** Las opciones de la app que se toman de un tema (los nombres de la cuenta). */
const KNOWN = new Set([
	'navbarPosition', 'sidebarStyle', 'topNavbarStyle', 'bottomNavbarStyle', 'navbarAlwaysExpanded', 'navbarColor', 'navbarOpacity',
	'mediaBarMode', 'homeRowsStyle', 'posterSize', 'homeBackdropStyle', 'browsingBlur',
	'detailScreenStyle', 'detailsScreenBlur', 'detailsBackdropEnabled', 'detailExpandedTabs',
	'libraryStyle', 'libraryPosterSize', 'favoritesViewStyle', 'musicLibraryStyle', 'bookLibraryStyle', 'calendarStyle',
	'seasonalSurprise', 'seasonalDensity', 'seasonalFollower', 'focusColor', 'use24HourClock', 'clockBehavior'
]);

let data = null;
let choice = '';
let changes = {theme: null, values: {}};
let active = null;
let askedDay = null;
let refreshing = null;
let midnight = null;
const listeners = new Set();

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const themes = () => (data && Array.isArray(data.themes) ? data.themes.filter((t) => t && t.id && t.spec && t.spec.id) : []);
const todayId = () => (data && data.today && data.today.id) || null;

export const onThemePacksChanged = (fn) => {
	listeners.add(fn);
	return () => listeners.delete(fn);
};
const tell = () => listeners.forEach((fn) => fn());

/** Los que se pueden elegir (y el puesto, aunque ya no se pueda). */
export const selectableThemes = () => themes().filter((t) => t.selectable === true || t.id === choice);
export const themeChoice = () => choice;
export const isDynamic = () => choice === DYNAMIC;
export const activeThemePack = () => active;
export const todayThemePack = () => themes().find((t) => t.id === todayId()) || null;
export const birthday = () => (data && data.birthday) || null;

/** Los adornos del tema (FluxerDecoration.jsx), o null si no trae ninguno. */
const decorationOf = (o) => {
	const url = (key) => (typeof o[key] === 'string' && o[key].startsWith('https://') ? o[key] : null);
	const d = {
		left: url('decorationLeft'), right: url('decorationRight'), top: url('decorationTop'),
		avatar: url('decorationAvatar'), avatarFrame: url('decorationAvatarFrame'), logo: url('decorationLogo'),
		scale: o.decorationSize === 'small' ? 0.72 : o.decorationSize === 'large' ? 1.3 : 1,
		opacity: typeof o.decorationOpacity === 'number' ? Math.min(1, Math.max(0.1, o.decorationOpacity / 100)) : 1,
		home: o.decorationHome !== false
	};
	return d.left || d.right || d.top || d.avatar || d.avatarFrame || d.logo ? d : null;
};

/** Lo que pone [theme] en esta tele, con las claves de la app. */
const valuesOf = (theme) => {
	const options = theme.options || {};
	const layout = theme.spec.layout || {};
	const wire = {};
	[layout.global, layout[DEVICE], options.global, options[DEVICE]].forEach((block) => {
		if (!block || typeof block !== 'object') return;
		Object.keys(block).forEach((key) => {
			if (KNOWN.has(key) && block[key] != null) wire[key] = block[key];
		});
	});
	const values = profileToLocal(wire);
	const id = theme.spec.id;
	values.customThemeId = id;
	if (isBuiltInThemeId(id)) values.visualTheme = id;
	const decoration = decorationOf({...(options.global || {}), ...(options[DEVICE] || {})});
	if (decoration) values.fluxerDecoration = decoration;
	const saver = (options[DEVICE] && options[DEVICE].screensaver) || (options.global && options.global.screensaver);
	if (saver === 'moonfin') values.fluxerSaver = 'moonfin';
	else if (saver === 'clock') values.fluxerSaver = 'digitalClock';
	else if (typeof saver === 'string' && saver.startsWith('video:')) {
		const video = saver.slice(6);
		const category = saverCategoryOf(video);
		if (category) Object.assign(values, {fluxerSaver: 'videos', fluxerSaverCategory: category, fluxerSaverVideo: video});
	}
	return values;
};

const apply = () => {
	const id = choice === DYNAMIC ? todayId() : choice;
	active = id ? themes().find((t) => t.id === id) || null : null;
	if (!active) {
		setThemeLayer({}, {});
	} else {
		const own = changes.theme === active.id ? changes.values || {} : {};
		setThemeLayer(valuesOf(active), own, {
			onChange: (values) => {
				changes = {theme: active && active.id, values};
				saveToStorage(CHANGES_KEY, changes).catch(() => {});
			},
			// Ha elegido otro tema de los normales: fuera el de Fluxer.
			onLeave: () => {
				choice = '';
				active = null;
				saveToStorage(CHOICE_KEY, '').catch(() => {});
				tell();
			}
		});
	}
	settings.refreshLayers();
	tell();
};

const register = () => themes().forEach((t) => {
	if (!isBuiltInThemeId(t.spec.id)) {
		try {
			registerStoreTheme(t.spec);
		} catch (e) { /* id reservado */ }
	}
});

/** Lo guardado en la tele, al arrancar. */
export const restoreThemePacks = async () => {
	const [stored, chosen, changed] = await Promise.all([DATA_KEY, CHOICE_KEY, CHANGES_KEY].map((k) => getFromStorage(k).catch(() => null)));
	data = stored && typeof stored === 'object' ? stored : null;
	choice = typeof chosen === 'string' ? chosen : '';
	changes = changed && typeof changed === 'object' ? changed : {theme: null, values: {}};
	register();
	apply();
};

/** Pone un tema ([DYNAMIC] o su id) o, con '', vuelve a lo del usuario. Elegirlo otra vez olvida lo cambiado a mano. */
export const chooseThemePack = async (id) => {
	choice = id || '';
	changes = {theme: null, values: {}};
	await Promise.all([saveToStorage(CHOICE_KEY, choice), saveToStorage(CHANGES_KEY, changes)]).catch(() => {});
	apply();
	if (id) refreshThemePacks();
};

const playing = () => typeof location !== 'undefined' && /\/player\//.test(String(location.hash || location.pathname || ''));

/** Pregunta qué temas hay y cuál toca hoy. Sin conexión se sigue con los de antes. */
export const refreshThemePacks = () => (refreshing = refreshing || (async () => {
	try {
		const day = iso(new Date());
		const theme = choice && choice !== DYNAMIC ? `&theme=${encodeURIComponent(choice)}` : '';
		const answer = await appRequest(`fluxer-themes?format=${FORMAT}&day=${day}${theme}`, {quiet: true});
		if (!answer || !Array.isArray(answer.themes)) return false;
		// No se cambia en mitad de un vídeo.
		while (active && playing()) await new Promise((resolve) => setTimeout(resolve, 30000));
		askedDay = day;
		data = answer;
		await saveToStorage(DATA_KEY, data).catch(() => {});
		register();
		// Se ha borrado: vuelve lo del usuario.
		if (choice && choice !== DYNAMIC && !themes().some((t) => t.id === choice)) {
			choice = '';
			await saveToStorage(CHOICE_KEY, '').catch(() => {});
		}
		apply();
		return true;
	} finally {
		refreshing = null;
	}
})());

/** Con el tema dinámico, al pasar la medianoche y al volver a la app pregunta otra vez. */
export const watchThemeDay = () => {
	if (midnight) return;
	const schedule = () => {
		const now = new Date();
		const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5 + Math.floor(Math.random() * 240));
		midnight = setTimeout(() => {
			check();
			schedule();
		}, next - now);
	};
	const check = () => {
		if (isDynamic() && askedDay && askedDay !== iso(new Date())) refreshThemePacks();
	};
	schedule();
	if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => !document.hidden && check());
};

/** La fecha de nacimiento (AAAA-MM-DD) o null para quitarla. */
export const saveBirthday = async (value) => {
	const ok = await appRequest('birthday', {method: 'PUT', body: {birthday: value || null}, quiet: true});
	if (!ok) return false;
	await refreshThemePacks();
	return true;
};
