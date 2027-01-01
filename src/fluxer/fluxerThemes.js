// FluxerPlayer: Ajustes › Tema, el único sitio donde se cambia el aspecto:
// elegir el tema, personalizarlo y ver lo que se tiene bloqueado. Al pasar por
// un tema o un valor se ve puesto; con OK se queda.

import {activeThemeId} from '../ui/theme.js';
import * as settings from '../state/settings.js';
import {getAvailableThemes, isBuiltInThemeId} from '../theme/themeRegistry.js';
import {spinnerBlock} from '../ui/components/settings/blocks.js';
import {navEntry, swatchEdge, toLightning} from '../pages/Settings/schemaEntries.js';
import {birthdayEntry} from './fluxerBirthday.js';
import {
	basics, currentName, isOptionChanged, isSeasonalOption, isValueOn, loadSavedColors, lockOption, optionById, optionLocks, optionOfKey, paletteName, sections,
	stripeOf, undoOption, unlockOption
} from './fluxerThemeCatalog.js';
import {
	DYNAMIC, allThemes, chooseThemePack, colorThemes, endTry, hasChanges, isDynamic, refreshThemePacks, resetTheme, selectableThemes, setThemeOptions,
	themeChoice, themeLocks, themeLook, todayThemePack, tryTheme, unlockTheme
} from './fluxerThemePacks.js';
import {fs} from './fluxerStrings.js';

const section = (k, text) => ({type: 'section', k: `fl-${k}`, text});
const text = (k, value) => ({type: 'text', k: `fl-${k}`, text: value});

// Verlo puesto al pararse encima, no a cada paso.
let timer = null;
const peek = (fn) => () => {
	clearTimeout(timer);
	timer = setTimeout(fn, 250);
};
const stopPeek = () => {
	clearTimeout(timer);
	endTry();
};

const nowName = () => {
	const look = themeLook();
	if (!look) return '';
	return isDynamic() ? `${fs.dynamicTheme} · ${look.theme.name}` : look.theme.name;
};

const open = (sid, view) => (page) => page.push({...view, returnFocusTo: sid});
const row = (sid, title, sub, icon, view, extra) => navEntry(sid, title, sub, icon, {press: open(sid, view), ...extra});

/** [cards]: las tarjetas con franja de colores de Ajustes (screens/account.js). */
export const themeScreens = (cards) => {
	const screens = {};

	screens.themes = {
		clean: true,
		title: () => fs.themeTitle,
		entries: (page) => {
			if (!page._themesAsked) {
				page._themesAsked = true;
				refreshThemePacks().catch(() => {}).then(() => page.refresh());
			}
			const ready = Boolean(themeLook());
			return [
				row('fl-theme-yours', fs.yourTheme, nowName(), 'style', {view: 'fluxerThemeList', focusSid: `fl-theme-pack-${themeChoice()}`}),
				ready && row('fl-theme-custom', fs.themeCustomize, fs.themeCustomizeHint, 'tune', {view: 'fluxerThemeCustom'}),
				ready && row('fl-theme-locks', fs.themeLocked, themeLocks().length ? fs.themeLocksHint : fs.themeNoneLocked, 'lock_outline', {view: 'fluxerThemeLocks'}),
				navEntry('fl-theme-saver', fs.screensaverWhen, fs.screensaverWhenHint, 'timer_outlined', {
					press: (pg) => pg.ctx.actions.openScreen('appearance', 'screensaver', 'fl-theme-saver')
				}),
				birthdayEntry('fl-theme-birthday'),
				row('fl-theme-store', fs.themeMoreColors, fs.themeMoreColorsHint, 'storefront_outlined', {view: 'themeStore'})
			].filter(Boolean);
		}
	};

	screens.fluxerThemeList = {
		clean: true,
		title: () => fs.yourTheme,
		entries: (page) => {
			const today = todayThemePack();
			const list = selectableThemes();
			if (!today && !list.length) return page._themesAsked && page._themesEmpty ? [text('themes-none', fs.hubUnavailable)] : waitForThemes(page);
			const card = (id, name, desc, spec) => ({
				sid: `fl-theme-pack-${id}`, name, desc, selected: id === themeChoice(), stripe: stripeOf(spec),
				onFocus: peek(() => (id === themeChoice() ? endTry() : tryTheme({choice: id}))),
				press: (pg) => {
					stopPeek();
					if (id !== themeChoice()) chooseThemePack(id);
					pg.refresh();
				}
			});
			return cards(page, (today ? [card(DYNAMIC, fs.dynamicTheme, fs.dynamicThemeHint(today.name), today.spec)] : [])
				.concat(list.map((theme) => card(theme.id, theme.name, theme.description, theme.spec))));
		},
		leave: stopPeek
	};

	const waitForThemes = (page) => {
		refreshThemePacks().catch(() => {}).then(() => {
			page._themesEmpty = true;
			page.refresh();
		});
		return [spinnerBlock('fl-themes-spin')];
	};

	const status = (o) => {
		const lock = optionLocks(o)[0];
		const name = currentName(o, themeLook());
		const note = lock ? fs.themeLockedWhere(lock.theme === '', lock.here) : isOptionChanged(o) ? fs.themeChanged : '';
		return note ? `${name} · ${note}` : name;
	};
	const optionRow = (o) => {
		const sid = `fl-to-${o.id}`;
		const now = o.colors ? o.values().find((v) => isValueOn(o, v, themeLook())) : null;
		const color = o.colors ? (now && now.swatch) || Object.values(o.current(themeLook()))[0] : null;
		return row(sid, o.name, status(o), o.icon, {view: 'fluxerThemeOption', option: o.id}, color && color[0] === '#' ? {trail: 'swatch', swatch: toLightning(color), swatchEdge: null} : null);
	};

	screens.fluxerThemeCustom = {
		clean: true,
		title: () => fs.themeCustomize,
		entries: (page) => {
			if (!page._savedColors) {
				page._savedColors = true;
				loadSavedColors().then(() => page.refresh());
			}
			if (!themeLook()) return [text('themes-none', fs.hubUnavailable)];
			return [text('custom-of', fs.themeCustomizing(nowName()))].concat(
				basics.map(optionRow),
				section('more', fs.themeMore),
				sections.map((s) => row(`fl-ts-${s.id}`, s.name, s.hint, s.icon, {view: 'fluxerThemeSection', section: s.id})),
				hasChanges() ? [navEntry('fl-theme-reset', fs.themeReset, fs.themeResetHint, 'restart_alt', {
					trail: 'none',
					press: (pg) => pg.openConfirm({title: fs.themeResetAsk, message: fs.themeResetHint, confirm: fs.themeReset, safe: true, onConfirm: () => {
						resetTheme();
						pg.refresh();
						pg.focusList('fl-to-palette');
					}})
				})] : []
			);
		}
	};

	const sectionOf = (view) => sections.find((s) => s.id === view.section);
	screens.fluxerThemeSection = {
		clean: true,
		title: (page, view) => sectionOf(view).name,
		entries: (page, view) => (themeLook() ? sectionOf(view).options.map(optionRow) : []).concat(view.section === 'loading' ? [
			navEntry('fl-ts-image', fs.loadingImage, fs.loadingImageHint, 'motion_photos_on_outlined', {press: (pg) => pg.ctx.actions.openScreen('appearance', 'loadingAnimation', 'fl-ts-image')})
		] : [])
	};

	screens.fluxerThemeOption = {
		clean: true,
		title: (page, view) => optionById(view.option).name,
		entries: (page, view) => {
			const o = optionById(view.option);
			const look = themeLook();
			if (!look) return [];
			const out = o.hint ? [text('option-hint', o.hint)] : [];
			const choose = (v) => (pg) => {
				clearTimeout(timer);
				setThemeOptions(v.changes);
				pg.pop();
			};
			let stripes = [];
			const flush = () => {
				if (stripes.length) out.push(...cards(page, stripes));
				stripes = [];
			};
			let marked = false;
			o.values().forEach((v, i) => {
				const on = !marked && isValueOn(o, v, look);
				marked = marked || on;
				const sid = `fl-tv-${o.id}-${i}`;
				const onFocus = peek(() => tryTheme({changes: v.changes}));
				if (v.group) {
					flush();
					out.push(section(`group-${o.id}-${i}`, v.group));
				}
				if (v.stripe) {
					stripes.push({sid, name: v.label, desc: '', selected: on, stripe: v.stripe, onFocus, press: choose(v)});
					return;
				}
				out.push(navEntry(sid, v.label, '', on ? 'check_circle' : o.icon, {
					onFocus, press: choose(v), ...(v.swatch ? {trail: 'swatch', swatch: toLightning(v.swatch), swatchEdge: swatchEdge(v.swatch, page.p)} : {trail: 'none'})
				}));
			});
			flush();
			const locks = optionLocks(o);
			out.push(section('option-more', fs.themeThisOption));
			if (isOptionChanged(o)) out.push(navEntry('fl-theme-undo', fs.themeAsComes, '', 'restart_alt', {
				trail: 'none', onFocus: peek(() => tryTheme({changes: undoOption(o)})), press: choose({changes: undoOption(o)})
			}));
			if (locks.length) out.push(navEntry('fl-theme-unlock', fs.themeUnlock, fs.themeLockedWhere(locks[0].theme === '', locks[0].here), 'lock_open', {
				trail: 'none', onFocus: peek(endTry),
				press: (pg) => {
					unlockOption(o);
					pg.pop();
				}
			}));
			else out.push(navEntry('fl-theme-lock', fs.themeLockTitle(o.name), fs.themeLockText(currentName(o, look)), 'lock_outline', {
				onFocus: peek(endTry), press: (pg) => {
					stopPeek();
					pg.push({view: 'fluxerThemeLock', option: o.id, all: !isSeasonalOption(o), here: false, returnFocusTo: 'fl-theme-lock'});
				}
			}));
			return out;
		},
		leave: stopPeek
	};

	screens.fluxerThemeLock = {
		clean: true,
		title: (page, view) => fs.themeLockTitle(optionById(view.option).name),
		entries: (page, view) => {
			const o = optionById(view.option);
			const look = themeLook();
			if (!look) return [];
			const name = currentName(o, look);
			const pick = (sid, label, on, change) => navEntry(sid, label, '', on ? 'check_circle' : 'radio_button_unchecked', {
				trail: 'none', press: (pg) => {
					Object.assign(view, change);
					pg.refresh();
				}
			});
			return [
				text('lock-what', fs.themeLockText(name)),
				section('lock-when', fs.themeLockWhen),
				pick('fl-lock-all', fs.themeLockAll, view.all, {all: true}),
				pick('fl-lock-one', fs.themeLockOnly(look.theme.name), !view.all, {all: false}),
				view.all && isSeasonalOption(o) && text('lock-warning', fs.themeLockWarning(name, look.theme.name)),
				section('lock-where', fs.themeLockPlace),
				pick('fl-lock-everywhere', fs.themeLockEverywhere, !view.here, {here: false}),
				pick('fl-lock-here', fs.themeLockHere, view.here, {here: true}),
				section('lock-do', ' '),
				navEntry('fl-lock-do', fs.themeLockDo, '', 'lock', {
					trail: 'none', press: (pg) => {
						lockOption(o, {allThemes: view.all, here: view.here});
						pg.pop();
					}
				})
			].filter(Boolean);
		}
	};

	screens.fluxerThemeLocks = {
		clean: true,
		title: () => fs.themeLocked,
		entries: () => {
			// Una opción puede guardar varias cosas (las tres esquinas): van juntas.
			const groups = {};
			themeLocks().forEach((lock) => {
				const o = optionOfKey(lock.key);
				const id = `${o ? o.id : lock.key}|${lock.theme}|${lock.here}`;
				(groups[id] = groups[id] || {o, lock, locks: []}).locks.push(lock);
			});
			const ids = Object.keys(groups);
			if (!ids.length) return [text('no-locks', fs.themeNoLocks)];
			return [text('locks-help', fs.themeLocksHint)].concat(ids.map((id, i) => {
				const {o, lock, locks} = groups[id];
				const value = o && o.values().find((v) => locks.every((l) => v.changes[l.key] === l.value));
				const theme = allThemes().find((t) => t.id === lock.theme);
				const where = [value && value.label, lock.theme ? fs.themeLockOnly(theme ? theme.name : lock.theme) : fs.themeLockAll, lock.here && fs.themeLockHere];
				return navEntry(`fl-locked-${i}`, o ? o.name : lock.key, where.filter(Boolean).join(' · '), 'lock_open', {
					trail: 'none', press: (pg) => {
						unlockTheme(locks);
						pg.refresh();
						pg.focusList(null);
					}
				});
			}));
		}
	};

	return screens;
};

// ── El control remoto ──────────────────────────────────────────────────────

/** El tema puesto: «f:<tema Fluxer>» o «b:<combinación de colores>». */
export const remoteCurrentTheme = () => (themeLook() ? `f:${themeChoice()}` : `b:${activeThemeId(settings.all())}`);

/** Los temas Fluxer (f:), las combinaciones de colores (b:) y las guardadas en la cuenta (s:). */
export const remoteThemes = async () => {
	const saved = await loadSavedColors();
	const today = todayThemePack();
	const list = (today ? [{id: `f:${DYNAMIC}`, name: `Dinámico (${today.name})`, group: 'fluxer'}] : []).concat(
		selectableThemes().map((t) => ({id: `f:${t.id}`, name: t.name, group: 'fluxer'})),
		colorThemes().map((t) => ({id: `b:${t.id}`, name: paletteName(t), group: isBuiltInThemeId(t.id) ? 'app' : 'store'})),
		saved.map((t) => ({id: `s:${t.id}`, name: t.name, group: 'saved'}))
	);
	return {list, saved};
};

/** Pone un tema como si lo eligiera el usuario. Null si ha ido bien. */
export const remoteApplyTheme = async (id, saved) => {
	if (typeof id !== 'string') return 'invalid';
	if (id.startsWith('f:')) {
		const choice = id.slice(2);
		if (choice === DYNAMIC ? !todayThemePack() : !allThemes().some((t) => t.id === choice)) return 'unknown';
		chooseThemePack(choice);
		return null;
	}
	if (id.startsWith('s:')) {
		if (!themeLook()) return 'failed';
		const theme = (saved || []).find((t) => `s:${t.id}` === id);
		if (!theme || !getAvailableThemes()[theme.palette]) return 'unknown';
		setThemeOptions({palette: theme.palette, focusColor: theme.focus});
		return null;
	}
	const themeId = id.startsWith('b:') ? id.slice(2) : id;
	if (!getAvailableThemes()[themeId]) return 'unknown';
	if (themeLook()) setThemeOptions({palette: themeId});
	else settings.update({...(isBuiltInThemeId(themeId) ? {visualTheme: themeId} : null), customThemeId: themeId, focusBorderColor: ''});
	return null;
};
