// FluxerPlayer: Ajustes › Tema: volver a «Mi tema» y los temas guardados en la
// cuenta (hasta 5), con su color de enfoque y su disposición.

import {getFromStorage, saveToStorage} from '../services/storage.js';
import * as settings from '../state/settings.js';
import {localToProfile, profileToLocal} from '../state/settingsSync.js';
import {LAYOUT_KEYS} from '../state/themeLayout.js';
import {builtInFocusColor, getAvailableThemes, isBuiltInThemeId} from '../theme/themeRegistry.js';
import {homeBackdropSettings} from '../utils/homeBackdropStyle.js';
import {spinnerBlock} from '../ui/components/settings/blocks.js';
import {navEntry, toggleEntry} from '../pages/Settings/schemaEntries.js';
import {fluxerShow} from './fluxerCards.js';
import {appRequest} from './fluxerHub.js';
import {fs} from './fluxerStrings.js';
import {DYNAMIC, chooseThemePack, selectableThemes, themeChoice, todayThemePack} from './fluxerThemePacks.js';

const DEVICE = 'tv';
const MAX = 5;
const MINE_KEY = 'fluxerMyTheme';
const INTRO_KEY = 'fluxerThemeIntro';

let mine = null;
let mineLoaded = false;

const loadMine = async () => {
	if (!mineLoaded) mine = (await getFromStorage(MINE_KEY).catch(() => null)) || null;
	mineLoaded = true;
	return mine;
};

const currentTheme = () => settings.get('customThemeId') || settings.get('visualTheme') || 'moonfin';

// La disposición con los nombres que se guardan en la cuenta.
const currentLayout = () => {
	const wire = localToProfile(settings.all());
	const layout = {};
	LAYOUT_KEYS.forEach((key) => {
		if (wire[key] !== undefined && wire[key] !== null) layout[key] = wire[key];
	});
	return layout;
};
const currentFocus = () => localToProfile(settings.all()).focusColor || 'themeDefault';

const put = ({themeId, focus, layout}) => {
	const only = {};
	LAYOUT_KEYS.forEach((key) => {
		if (layout && layout[key] !== undefined) only[key] = layout[key];
	});
	const patch = profileToLocal({...only, ...(focus ? {focusColor: focus === 'themeDefault' ? '' : focus} : null)});
	if (patch.homeBackdropStyle !== undefined) Object.assign(patch, homeBackdropSettings(patch.homeBackdropStyle));
	if (patch.focusBorderColor === undefined) patch.focusBorderColor = isBuiltInThemeId(themeId) ? builtInFocusColor(themeId) : '';
	settings.update({...(isBuiltInThemeId(themeId) ? {visualTheme: themeId} : null), customThemeId: themeId, ...patch});
};

/**
 * Antes de cambiar a otro tema. Se guarda si el usuario está en el suyo (o aún
 * no hay nada guardado); si está probando otro, lo guardado no se toca.
 */
export const rememberMyTheme = async (newId) => {
	const themeId = currentTheme();
	if (themeId === newId) return;
	const now = {themeId, focus: currentFocus(), layout: currentLayout()};
	const saved = await loadMine();
	if (saved && saved.themeId !== themeId) return;
	mine = now;
	await saveToStorage(MINE_KEY, now).catch(() => {});
};

const nameOf = (id) => getAvailableThemes()[id]?.displayName || id;

const request = async (page, path, options) => {
	const st = page._fluxerThemes;
	if (st.busy) return false;
	st.busy = true;
	let ok = false;
	try {
		const data = await appRequest(path, {...options, rethrow: true});
		if (Array.isArray(data?.themes)) {
			st.list = data.themes;
			ok = true;
		} else page.showToast(fs.hubUnavailable);
	} catch (e) {
		page.showToast(e.status && e.data?.message ? e.data.message : fs.hubUnavailable);
	}
	st.busy = false;
	page.refresh();
	return ok;
};

const apply = async (page, theme) => {
	if (!getAvailableThemes()[theme.theme_id]) return page.showToast(fs.themeMissing);
	await rememberMyTheme(theme.theme_id);
	put({themeId: theme.theme_id, focus: theme.focus, layout: theme.device_profile === DEVICE ? theme.layout : null});
	return page.pop();
};

const save = (page) => page.openKeyboard({
	value: '',
	purpose: 'text',
	maxLength: 40,
	done: (text) => {
		const name = String(text || '').trim();
		if (!name) return;
		request(page, 'player-themes', {
			method: 'POST',
			body: {name, theme_id: currentTheme(), focus: currentFocus(), device_profile: DEVICE, layout: currentLayout()}
		});
	}
});

const row = (sid, title, sub, icon, press) => navEntry(`fl-${sid}`, title, sub, icon, {press});

/** El tema puesto, como lo cuenta el control remoto: «b:<id>». */
export const remoteCurrentTheme = () => `b:${currentTheme()}`;

/** Los temas de la app (b:) y los guardados en la cuenta (s:), para el control remoto. */
export const remoteThemes = async () => {
	const out = Object.keys(getAvailableThemes()).map((id) => ({id: `b:${id}`, name: nameOf(id), group: isBuiltInThemeId(id) ? 'app' : 'store'}));
	const data = await appRequest('player-themes', {quiet: true}).catch(() => null);
	(Array.isArray(data?.themes) ? data.themes : []).forEach((t) => out.push({id: `s:${t.id}`, name: String(t.name || ''), group: 'saved'}));
	return {list: out, saved: Array.isArray(data?.themes) ? data.themes : []};
};

/** Pone un tema como si lo eligiera el usuario. Null si ha ido bien. */
export const remoteApplyTheme = async (id, saved) => {
	if (typeof id !== 'string') return 'invalid';
	if (id.startsWith('s:')) {
		const theme = (saved || []).find((t) => `s:${t.id}` === id);
		if (!theme || !getAvailableThemes()[theme.theme_id]) return 'unknown';
		await rememberMyTheme(theme.theme_id);
		put({themeId: theme.theme_id, focus: theme.focus, layout: theme.device_profile === DEVICE ? theme.layout : null});
		return null;
	}
	const themeId = id.startsWith('b:') ? id.slice(2) : id;
	if (!getAvailableThemes()[themeId]) return 'unknown';
	await rememberMyTheme(themeId);
	put({themeId});
	return null;
};

/** Lo que va encima de las tarjetas de temas. */
export const themeEntries = (page) => {
	if (!page._fluxerThemes) {
		page._fluxerThemes = {loading: true, list: null};
		Promise.all([appRequest('player-themes').catch(() => null), loadMine()]).then(([data]) => {
			page._fluxerThemes.list = Array.isArray(data?.themes) ? data.themes : null;
			page._fluxerThemes.loading = false;
			page.refresh();
		});
	}
	const {loading, list} = page._fluxerThemes;
	const out = [];
	// Los temas Fluxer, arriba.
	const packs = selectableThemes();
	if (packs.length || todayThemePack()) {
		const on = themeChoice();
		const pick = (id) => async (pg) => {
			await chooseThemePack(id);
			pg.refresh();
		};
		const sub = (id, text) => (on === id ? (text ? `${fs.fluxerThemeOn} · ${text}` : fs.fluxerThemeOn) : text);
		out.push({type: 'section', k: 'fl-packs', text: fs.fluxerThemes}, {type: 'text', k: 'fl-packs-help', text: fs.fluxerThemesHelp});
		out.push(row('pack-none', fs.fluxerThemeNone, sub('', fs.fluxerThemeNoneSub), 'tune', pick('')));
		out.push(row('pack-dynamic', fs.fluxerThemeDynamic, sub(DYNAMIC, fs.fluxerThemeDynamicSub(todayThemePack() && todayThemePack().name)), 'auto_awesome', pick(DYNAMIC)));
		packs.forEach((t) => out.push(row(`pack-${t.id}`, String(t.name || t.id), sub(t.id, String(t.description || '')), 'palette', pick(t.id))));
		// Los adornos de los temas se pueden apagar en esta tele.
		const decorations = settings.get('fluxerDecorations') !== false;
		out.push(toggleEntry('fl-pack-decorations', fs.decorations, fs.decorationsHelp, 'auto_awesome_outlined', decorations, (pg) => {
			settings.set('fluxerDecorations', !decorations);
			pg.refresh();
		}));
	}
	if (mine && mine.themeId !== currentTheme() && getAvailableThemes()[mine.themeId]) {
		out.push(row('mytheme', fs.myTheme, fs.myThemeSubtitle(nameOf(mine.themeId)), 'restore', (pg) => {
			put(mine);
			pg.refresh();
		}));
	}
	out.push({type: 'section', k: 'fl-saved', text: fs.savedThemes}, {type: 'text', k: 'fl-savedsub', text: list || loading ? fs.savedThemesSubtitle : fs.hubUnavailable});
	if (loading) out.push(spinnerBlock('fl-themes-spin'));
	(list || []).forEach((theme) => {
		const sub = theme.device_profile === DEVICE ? nameOf(theme.theme_id) : `${nameOf(theme.theme_id)} · ${fs.savedOtherDevice}`;
		out.push(row(`theme-${theme.id}`, theme.name, sub, 'palette', (pg) => pg.push({view: 'fluxerSavedTheme', theme, returnFocusTo: `fl-theme-${theme.id}`})));
	});
	if (list && list.length < MAX) out.push(row('themesave', fs.saveCurrentTheme, '', 'add_circle_outline', save));
	out.push({type: 'section', k: 'fl-themes', text: fs.themes});
	return out;
};

export const savedThemeScreen = {
	title: (page, view) => view?.theme?.name || fs.savedThemes,
	entries: (page, view) => [
		row('themeuse', fs.useThisTheme, '', 'palette', (pg) => apply(pg, view.theme)),
		row('themedelete', fs.deleteTheme, '', 'delete', (pg) => pg.openConfirm({
			title: fs.deleteThemeQuestion(view.theme.name),
			message: '',
			confirm: fs.deleteTheme,
			onConfirm: async () => {
				if (await request(pg, `player-themes/${view.theme.id}`, {method: 'DELETE'})) pg.pop();
			}
		}))
	]
};

/** Una vez: elegir tema o dejarlo como está. Devuelve si lo ha preguntado. */
export const askThemeOnce = async (open) => {
	if (await getFromStorage(INTRO_KEY).catch(() => 1)) return false;
	await saveToStorage(INTRO_KEY, 1).catch(() => {});
	fluxerShow({
		kind: 'card',
		title: fs.themeIntroTitle,
		text: fs.themeIntroSubtitle,
		buttons: [{id: 'cancel', label: fs.skip}, {id: 'themes', label: fs.themeIntroStart, primary: true}],
		onAnswer: (id) => id === 'themes' && setTimeout(open, 50)
	});
	return true;
};
