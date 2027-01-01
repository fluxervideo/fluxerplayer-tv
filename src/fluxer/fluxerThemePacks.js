// FluxerPlayer: los temas Fluxer (2.0): un tema completo (colores, bordes y
// letra) con sus opciones de aspecto (efecto, adornos, sonidos, salvapantallas,
// carga…). Nada de distribución: ni menú, ni filas, ni ficha.
//
// Encima del tema va lo que el usuario ha cambiado en él y lo que tiene
// bloqueado (fluxerThemeMine.js), que está en su cuenta. Todo junto va por
// encima de los ajustes de la tele, sin tocarlos (capa de fluxerSettings.js).
//
// El tema dinámico es el que toque cada día (lo dice el Hub, también el del
// cumpleaños); no cambia en mitad de un vídeo.

import * as settings from '../state/settings.js';
import {profileToLocal} from '../state/settingsSync.js';
import {getFromStorage, saveToStorage} from '../services/storage.js';
import {parseThemeSpec} from '../theme/themeSpec.js';
import {getAvailableThemes, isBuiltInThemeId, registerStoreTheme} from '../theme/themeRegistry.js';
import {noteThemesChanged} from '../ui/theme.js';
import {setThemeLayer} from './fluxerSettings.js';
import {activeOwner, appRequest} from './fluxerHub.js';
import {isKidsAccount} from './fluxerKids.js';
import {MIXED, buildTheme} from './fluxerThemeColors.js';
import {lockIn, overTheme, readMine} from './fluxerThemeMine.js';
import {OPTION_KEYS, encodeOption, encodeSaver, isLookKey, isSaverKey, optionOf, optionSettings} from './fluxerThemeOptions.js';

const FORMAT = 2;
export const DYNAMIC = '@dynamic';
const DEVICE = 'tv';
/** El de todo el año, para quien venía de no tener ninguno. */
const BASE = 'tema-fluxer';

const DATA_KEY = 'fluxer_themes_data';
// {cuenta: {saved, pending, moved}}: lo último del Hub, lo que falta por mandarle y si ya se pasó de los 1.0.
const MINE_KEY = 'fluxer_theme_mine';
// Los temas 1.0: lo elegido y lo cambiado a mano, y si su distribución ya es un ajuste de la tele.
const OLD_CHOICE = 'fluxer_theme';
const OLD_CHANGES = 'fluxer_theme_changes';
const PINNED = 'fluxer_theme_v2_layout';

// Lo que traían los 1.0 de distribución: se queda como ajuste, para que al actualizar no cambie nada de sitio.
const LAYOUT = [
	'sidebarStyle', 'topNavbarStyle', 'navbarAlwaysExpanded', 'posterSize', 'detailScreenStyle', 'detailExpandedTabs', 'libraryStyle',
	'libraryPosterSize', 'favoritesViewStyle', 'musicLibraryStyle', 'bookLibraryStyle', 'calendarStyle'
];

let data = null;
let themes = [];
let accounts = {};
let before = {choice: '', changes: {}, owner: ''};
let mine = readMine(null, []);
let look = null;
let trying = null;
let askedDay = null;
let refreshing = null;
let sending = null;
let midnight = null;
let drawn = '';
const listeners = new Set();

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const has = (o, key) => Boolean(o) && Object.prototype.hasOwnProperty.call(o, key);
const blockOf = (o, name) => (o && o[name] && typeof o[name] === 'object' && !Array.isArray(o[name]) ? o[name] : {});
const url = (value) => (typeof value === 'string' && value.startsWith('https://') ? value : null);
const today = () => (data && data.today) || null;

export const onThemePacksChanged = (fn) => {
	listeners.add(fn);
	return () => listeners.delete(fn);
};

// ── La cuenta ──────────────────────────────────────────────────────────────

const ownerNow = () => activeOwner() || settings.get('fluxerOwner') || '';
const account = () => {
	const owner = ownerNow();
	return (accounts[owner] = accounts[owner] || {saved: null, pending: [], moved: false});
};
const saveAccounts = () => saveToStorage(MINE_KEY, accounts).catch(() => {});

// ── Leer los temas ─────────────────────────────────────────────────────────

const readThemes = () => {
	themes = [];
	(data && Array.isArray(data.themes) ? data.themes : []).forEach((t) => {
		if (!t || !t.id || !t.spec) return;
		try {
			const spec = parseThemeSpec(t.spec);
			if (!isBuiltInThemeId(spec.id)) registerStoreTheme(spec);
			themes.push({
				id: t.id, name: String(t.name || t.id), description: String(t.description || ''), selectable: t.selectable === true, spec,
				options: {...blockOf(t.options, 'global'), ...blockOf(t.options, DEVICE)}
			});
		} catch (e) { /* esta versión no lo entiende */ }
	});
	(data && Array.isArray(data.palettes) ? data.palettes : []).forEach((raw) => {
		try {
			const spec = parseThemeSpec(raw);
			if (!isBuiltInThemeId(spec.id)) registerStoreTheme(spec);
		} catch (e) { /* lo mismo */ }
	});
};

export const allThemes = () => themes;
const themeById = (id) => themes.find((t) => t.id === id) || null;

/** El que toca hoy en el tema dinámico. */
export const todayThemePack = () => (today() && themeById(today().id)) || null;
/** Lo elegido: [DYNAMIC], el id de un tema o '' (ninguno: solo en Kids). Quien no ha elegido lleva el dinámico. */
export const themeChoice = () => mine.choice || (isKidsAccount() ? '' : DYNAMIC);
export const isDynamic = () => themeChoice() === DYNAMIC;
/** Los que se pueden elegir (y el puesto, aunque ya no se pueda). */
export const selectableThemes = () => themes.filter((t) => t.selectable || t.id === themeChoice());
export const birthday = () => (data && data.owner === ownerNow() && data.birthday) || null;
/** El puesto ahora mismo, con lo del usuario, o null. */
export const themeLook = () => look;
export const activeThemePack = () => (look ? look.theme : null);
/** Las combinaciones de colores: las de la app y las de la tienda, sin los temas Fluxer. */
export const colorThemes = () => Object.values(getAvailableThemes()).filter((t) => t.id !== MIXED && !themes.some((theme) => theme.spec.id === t.id));

// ── Cómo queda un tema ─────────────────────────────────────────────────────

/** Los adornos (FluxerDecoration.jsx), o null si no trae ninguno. */
const decorationOf = (o) => {
	const d = {
		left: url(o.decorationLeft), right: url(o.decorationRight), top: url(o.decorationTop),
		avatar: url(o.decorationAvatar), avatarFrame: url(o.decorationAvatarFrame), logo: url(o.decorationLogo),
		cards: url(o.decorationCards), focus: url(o.decorationFocus), menuIcons: url(o.decorationMenuIcons),
		background: url(o.decorationBackground)
	};
	if (!Object.keys(d).some((key) => d[key])) return null;
	return {
		...d,
		scale: o.decorationSize === 'small' ? 0.72 : o.decorationSize === 'large' ? 1.3 : 1,
		opacity: typeof o.decorationOpacity === 'number' ? Math.min(1, Math.max(0.1, o.decorationOpacity / 100)) : 1,
		home: o.decorationHome !== false,
		settings: o.decorationSettings !== false
	};
};

// Un nombre de la app o un archivo del Hub. El nombre elegido por el usuario quita el archivo del tema.
const fileOr = (over, options, key, fileKey) => url(over[key]) || (has(over, key) ? null : url(options[fileKey]));

const makeLook = (theme, scope, over) => {
	const options = {...theme.options, ...over};
	return {
		theme, scope, over, options,
		spec: buildTheme(theme.spec, options, (id) => getAvailableThemes()[id] || null),
		menuSoundFile: fileOr(over, options, 'menuSound', 'menuSoundFile'),
		loadingLogoImage: fileOr(over, options, 'loadingLogo', 'loadingLogoImage')
	};
};

/** Cómo queda con [choice]. Si ese tema ya no está, el de hoy. */
export const lookOf = (choice) => {
	if (!choice) return null;
	const chosen = choice === DYNAMIC ? null : themeById(choice);
	const theme = chosen || todayThemePack();
	if (!theme) return null;
	const season = today() && today().season;
	const scope = !chosen && season ? `${theme.id}@${season}` : theme.id;
	return makeLook(theme, scope, overTheme(mine, scope, theme.id));
};

/** [from] con [changes] encima (null quita la opción). */
const withChanges = (from, changes) => {
	const over = {...from.over, ...changes};
	Object.keys(over).forEach((key) => {
		if (over[key] === null || over[key] === undefined) delete over[key];
	});
	return makeLook(from.theme, from.scope, over);
};

/** Los ajustes que pone, con las claves de la app. */
const valuesOf = (l) => {
	const values = {focusBorderColor: '', ...optionSettings(l.options)};
	// Con su color de selección, o el de otra combinación, el del tema no pinta nada.
	if ((has(l.over, 'selection') || has(l.over, 'palette')) && !has(l.over, 'focusColor')) values.focusBorderColor = '';
	values.customThemeId = l.spec.id;
	if (isBuiltInThemeId(l.spec.id)) values.visualTheme = l.spec.id;
	values.fluxerDecoration = decorationOf(l.options);
	values.fluxerMenuSound = {name: l.options.menuSound || 'normal', file: l.menuSoundFile};
	values.fluxerLoadingLogo = {name: url(l.options.loadingLogo) ? '' : l.options.loadingLogo || '', image: l.loadingLogoImage};
	return values;
};

const show = () => {
	const l = trying || look;
	if (!l) setThemeLayer({}, null);
	else {
		if (l.spec.id === MIXED) registerStoreTheme(l.spec);
		setThemeLayer(valuesOf(l), take);
	}
	settings.refreshLayers();
	// El mezclado lleva siempre el mismo id: hay que avisar de que ha cambiado.
	const now = l ? JSON.stringify(l.spec) : '';
	if (now !== drawn) noteThemesChanged();
	drawn = now;
	listeners.forEach((fn) => fn());
};

const sync = () => {
	const a = account();
	mine = readMine(a.saved, (a.moved ? [] : fromBefore()).concat(a.pending));
	look = lookOf(themeChoice());
	show();
};

// ── Probar sin guardar ─────────────────────────────────────────────────────

/** El color de enfoque suelto taparía el nuevo. */
const withFocus = (changes) => (has(changes, 'selection') || has(changes, 'palette') ? {focusColor: null, ...changes} : changes);

/** Enseña en toda la app el tema [choice] (null: el puesto) con [changes] encima, hasta [endTry]. */
export const tryTheme = ({choice = null, changes = {}} = {}) => {
	const from = choice === null ? look : lookOf(choice);
	if (!from) return;
	trying = withChanges(from, withFocus(changes));
	show();
};
export const endTry = () => {
	if (!trying) return;
	trying = null;
	show();
};

// ── Elegir, cambiar y bloquear ─────────────────────────────────────────────

/** ¿Lo ha cambiado el usuario en este tema? */
export const isChanged = (key) => Boolean(look) && has(mine.changes[look.scope], key);
export const hasChanges = () => Boolean(look && mine.changes[look.scope] && Object.keys(mine.changes[look.scope]).length);
export const lockOf = (key) => (look ? lockIn(mine, key, look.theme.id) : null);
export const themeLocks = () => mine.locks.slice();

// Se ve al momento y sale hacia el Hub; sin conexión, cuando vuelva.
const run = (ops) => {
	if (!ops.length) return;
	trying = null;
	account().pending.push(...ops);
	saveAccounts();
	sync();
	send();
};

const sendAll = async () => {
	const owner = ownerNow();
	while (owner === ownerNow()) {
		const a = account();
		// Antes de traer los 2.0 aún no se sabe qué tiene la cuenta.
		if (!a.moved || !a.pending.length) return;
		const ops = a.pending.slice(0, 300);
		let answer = null;
		try {
			answer = await appRequest('fluxer-themes/mine', {owner, method: 'POST', body: {ops}, quiet: true, rethrow: true});
		} catch (e) {
			// Algo que el Hub no admite no puede atascar lo demás.
			if (e.status !== 422) return;
			answer = {mine: null, skip: true};
		}
		if (!answer || (!answer.skip && !answer.mine)) return;
		if (answer.mine) a.saved = answer.mine;
		a.pending = a.pending.slice(ops.length);
		await saveAccounts();
		if (owner === ownerNow()) sync();
	}
};
const send = () => (sending = sending || sendAll().catch(() => {}).then(() => {
	sending = null;
}));

/** Pone un tema ([DYNAMIC] o su id). */
export const chooseThemePack = (id) => {
	run([{op: 'choice', value: id || null}]);
	refreshThemePacks().catch(() => {});
};

const asTheme = (key, value) => value === look.theme.options[key] || (key === 'palette' && value === look.theme.spec.id);

/** Cambia opciones del tema puesto. Null: como viene. Si una está bloqueada, sigue bloqueada con lo nuevo. */
export const setThemeOptions = (changes) => {
	if (!look) return;
	const all = withFocus(changes);
	const ops = [];
	Object.keys(all).forEach((key) => {
		const value = all[key] === undefined ? null : all[key];
		const lock = lockOf(key);
		if (lock && value !== null) ops.push({op: 'lock', key, theme: lock.theme, here: lock.here, value});
		else if (value !== null || isChanged(key)) ops.push({op: 'set', scope: look.scope, key, value: asTheme(key, value) ? null : value});
	});
	if (ops.length) run(ops);
	else endTry();
};

/** Bloquea [values]: aunque cambie el tema, se quedan. */
export const lockTheme = (values, {allThemes: everywhere, here}) => run(Object.keys(values).map((key) => (
	{op: 'lock', key, theme: everywhere ? '' : look.theme.id, here, value: values[key]}
)));
export const unlockTheme = (locks) => run(locks.map(({key, theme, here}) => ({op: 'unlock', key, theme, here})));
/** El tema, como viene. Lo bloqueado se queda. */
export const resetTheme = () => look && run([{op: 'reset', scope: look.scope}]);

// Con un tema puesto, el usuario cambia ajustes por otro sitio (el control remoto, el asistente, la tienda…).
const take = (patch, values) => {
	const own = {};
	const changes = {};
	const now = settings.all();
	Object.keys(patch).forEach((key) => {
		const value = patch[key];
		if (key === 'customThemeId') {
			if (value !== MIXED) changes.palette = value && value !== look.theme.spec.id ? value : null;
			return;
		}
		if (key === 'visualTheme') return;
		const option = optionOf(key);
		if (!option || !(has(values, key) || isLookKey(key))) {
			own[key] = value;
			return;
		}
		if (value === now[key] || isSaverKey(key)) return;
		const wire = encodeOption(option, {...now, [key]: value});
		if (wire !== null && wire !== undefined) changes[option] = wire;
	});
	if (Object.keys(patch).some((key) => isSaverKey(key) && patch[key] !== now[key])) changes.screensaver = encodeSaver({...now, ...patch});
	// El enfoque que acompaña a una combinación de colores es el suyo.
	if (has(changes, 'palette')) delete changes.focusColor;
	if (Object.keys(changes).length) setThemeOptions(changes);
	return own;
};

// ── De los temas 1.0 a estos ───────────────────────────────────────────────

/** Los pasos que dejan la cuenta como estaba con los temas 1.0. */
function fromBefore() {
	if (!before.owner || before.owner !== ownerNow()) return [];
	const changed = before.changes || {};
	const own = settings.own();
	if (before.choice) {
		const theme = before.choice === DYNAMIC ? todayThemePack() : themeById(before.choice);
		const ops = [{op: 'choice', value: before.choice}];
		if (!theme || changed.theme !== theme.id) return ops;
		const season = before.choice === DYNAMIC && today() && today().season;
		const scope = season ? `${theme.id}@${season}` : theme.id;
		const values = changed.values || {};
		const then = {...own, ...optionSettings(theme.options), ...values};
		Object.keys(values).forEach((key) => {
			const option = optionOf(key);
			if (!option || option === 'screensaver') return;
			const value = encodeOption(option, then);
			if (value !== null && value !== undefined) ops.push({op: 'set', scope, key: option, value});
		});
		if (Object.keys(values).some(isSaverKey)) ops.push({op: 'set', scope, key: 'screensaver', value: encodeSaver(then)});
		return ops;
	}
	// Sin tema Fluxer: el de todo el año, con sus colores y sus ajustes.
	if (isKidsAccount()) return [];
	const theme = themeById(BASE) || themes.find((t) => t.selectable);
	if (!theme) return [];
	const ops = [
		{op: 'choice', value: theme.id},
		{op: 'set', scope: theme.id, key: 'palette', value: own.customThemeId || own.visualTheme || 'fluxer'}
	];
	Object.keys(OPTION_KEYS).forEach((option) => {
		if (option !== 'focusColor' && theme.options[option] === undefined) return;
		const value = encodeOption(option, own);
		if (value !== null && value !== undefined && value !== theme.options[option]) ops.push({op: 'set', scope: theme.id, key: option, value});
	});
	if (theme.options.screensaver !== undefined) ops.push({op: 'set', scope: theme.id, key: 'screensaver', value: encodeSaver(own)});
	return ops;
}

/** La distribución que ponía el tema 1.0 puesto pasa a ser la de la tele. */
const pinLayout = async () => {
	if (await getFromStorage(PINNED).catch(() => true)) return;
	const raw = (data && Array.isArray(data.themes) ? data.themes : []).find((t) => t && t.id === (before.choice === DYNAMIC ? today() && today().id : before.choice));
	if (raw) {
		const wire = {};
		const layout = raw.spec && raw.spec.layout;
		[blockOf(layout, 'global'), blockOf(layout, DEVICE), blockOf(raw.options, 'global'), blockOf(raw.options, DEVICE)].forEach((block) => {
			LAYOUT.forEach((key) => {
				if (block[key] !== undefined && block[key] !== null) wire[key] = block[key];
			});
		});
		const pins = profileToLocal(wire);
		const changed = before.changes && before.changes.theme === raw.id ? before.changes.values || {} : {};
		Object.keys(pins).forEach((key) => {
			if (has(changed, key)) pins[key] = changed[key];
		});
		settings.update(pins, {silent: true});
	}
	await saveToStorage(PINNED, true).catch(() => {});
};

// ── Cargar ─────────────────────────────────────────────────────────────────

/** Lo guardado en la tele, al arrancar. */
export const restoreThemePacks = async () => {
	const [stored, own, choice, changes] = await Promise.all([DATA_KEY, MINE_KEY, OLD_CHOICE, OLD_CHANGES].map((k) => getFromStorage(k).catch(() => null)));
	data = stored && typeof stored === 'object' ? stored : null;
	accounts = own && typeof own === 'object' ? own : {};
	before = {
		choice: typeof choice === 'string' ? choice : '', changes: changes && typeof changes === 'object' ? changes : {},
		// Quién usaba la app antes de estos temas.
		owner: accounts.before || (data && data.format !== FORMAT && settings.get('fluxerOwner')) || ''
	};
	if (before.owner) accounts.before = before.owner;
	if (data && data.format !== FORMAT) await pinLayout();
	readThemes();
	settings.onOwner(() => {
		sync();
		refreshThemePacks().catch(() => {});
	});
	sync();
};

const playing = () => typeof location !== 'undefined' && /\/player\//.test(String(location.hash || location.pathname || ''));

const receive = async (answer, owner) => {
	const a = account();
	data = {...answer, owner};
	delete data.mine;
	readThemes();
	if (!a.moved) {
		// La cuenta aún no tiene nada: se sube lo de esta tele.
		if (!answer.mine) a.pending = fromBefore().concat(a.pending);
		a.moved = true;
	}
	a.saved = answer.mine || null;
	await Promise.all([saveToStorage(DATA_KEY, data), saveAccounts()]).catch(() => {});
	sync();
};

/** Pregunta qué temas hay, cuál toca hoy y qué tiene la cuenta, y manda lo pendiente. Sin conexión se sigue con lo de antes. */
export const refreshThemePacks = () => (refreshing = refreshing || (async () => {
	try {
		const owner = ownerNow();
		await send();
		const day = iso(new Date());
		const choice = themeChoice();
		const theme = choice && choice !== DYNAMIC ? `&theme=${encodeURIComponent(choice)}` : '';
		const beta = /-/.test(process.env.REACT_APP_VERSION || '') ? '&beta=1' : '';
		const answer = await appRequest(`fluxer-themes?format=${FORMAT}&day=${day}${theme}${beta}`, {owner, quiet: true});
		if (!answer || !Array.isArray(answer.themes)) return false;
		// No se cambia en mitad de un vídeo.
		while (look && playing()) await new Promise((resolve) => setTimeout(resolve, 30000));
		if (owner !== ownerNow()) return false;
		askedDay = day;
		await receive(answer, owner);
		await send();
		return true;
	} finally {
		refreshing = null;
	}
})());

/** Con el tema dinámico, al pasar la medianoche y al volver a la app pregunta otra vez. */
export const watchThemeDay = () => {
	if (midnight) return;
	const check = () => {
		if (isDynamic() && askedDay && askedDay !== iso(new Date())) refreshThemePacks().catch(() => {});
	};
	const schedule = () => {
		const now = new Date();
		const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5 + Math.floor(Math.random() * 240));
		midnight = setTimeout(() => {
			check();
			schedule();
		}, next - now);
	};
	schedule();
	if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => !document.hidden && check());
};

/** La fecha de nacimiento (AAAA-MM-DD) o null para quitarla. */
export const saveBirthday = async (value) => {
	const ok = await appRequest('birthday', {method: 'PUT', body: {birthday: value || null}, quiet: true});
	if (!ok) return false;
	await (refreshing || Promise.resolve());
	await refreshThemePacks();
	return true;
};
