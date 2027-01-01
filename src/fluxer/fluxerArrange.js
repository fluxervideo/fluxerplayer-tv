// FluxerPlayer: lo que se va cambiando en «Ordenar Inicio», con deshacer. Las ocultas siguen en la lista, en su sitio.
import {createSignal} from 'solid-js';
import {skipsCarousel} from '../utils/homeRowTypes.js';
import {getFeaturedBarStyleOptions} from '../pages/Settings/settingsOptions.js';
import {HERO_MODES, heroModeOf, hubHome, isMediaBar, moonfinRow, rowIdOf} from './fluxerHubHome.js';
import {fs} from './fluxerStrings.js';

const STYLED = ['moonfin', 'list', 'platforms', 'sagas', 'recommended'];
const WIDE = ['resume', 'nextUp'];

const unitOf = (row) => {
	const locks = row.locks || {};
	const hero = isMediaBar(row);
	const known = hero || !!rowIdOf(row);
	return {
		key: row.key, name: hero ? fs.arrangeFeatured : row.name || row.key, row, hero, known, style: row.style || {},
		lockMove: !!locks.move || !known, lockRemove: !!locks.remove,
		canStyle: !locks.style && (hero || STYLED.includes(row.kind)),
		startsWide: row.kind === 'recommended' || WIDE.includes(row.moonfin_type)
	};
};

/** El borrador con lo que manda ahora el Hub. */
export const createDraft = () => {
	const data = hubHome() || {};
	const first = {
		rows: (data.rows || []).map(unitOf).concat((data.catalog || []).map(unitOf)),
		off: (data.catalog || []).map((row) => row.key)
	};
	const [now, setNow] = createSignal(first);
	const [history, setHistory] = createSignal([]);
	let moving = null;
	const same = (a, b) => a.off.slice().sort().join() === b.off.slice().sort().join() && a.rows.length === b.rows.length &&
		a.rows.every((u, i) => u.key === b.rows[i].key && JSON.stringify(u.style) === JSON.stringify(b.rows[i].style));
	const change = (next) => {
		if (same(now(), next)) return;
		if (!moving) setHistory(history().concat([now()]));
		setNow(next);
	};
	const draft = {
		units: () => now().rows.filter((u) => u.known),
		unit: (key) => now().rows.find((u) => u.key === key),
		isHidden: (key) => now().off.includes(key),
		changed: () => !same(first, now()),
		canUndo: () => history().length > 0,
		shown: () => now().rows.filter((u) => !now().off.includes(u.key)),
		beginMove: () => (moving = moving || now()),
		endMove: (cancel) => {
			const was = moving;
			moving = null;
			if (!was) return;
			if (cancel) setNow(was);
			else if (!same(was, now())) setHistory(history().concat([was]));
		},
		/** Un puesto arriba o abajo; las fijas no se mueven. */
		move: (key, by) => {
			const rows = now().rows.slice();
			const from = rows.findIndex((u) => u.key === key);
			let to = from + by;
			while (rows[to] && rows[to].lockMove) to += by;
			if (from < 0 || rows[from].lockMove || !rows[to]) return;
			[rows[from], rows[to]] = [rows[to], rows[from]];
			change({...now(), rows});
		},
		toggle: (key) => {
			const unit = draft.unit(key);
			if (draft.isHidden(key)) change({...now(), off: now().off.filter((k) => k !== key)});
			else if (!unit.lockRemove) change({...now(), off: now().off.concat([key])});
		},
		setStyle: (key, style) => change({...now(), rows: now().rows.map((u) => (u.key === key ? {...u, style} : u))}),
		undo: () => {
			const last = history()[history().length - 1];
			if (!last) return;
			setHistory(history().slice(0, -1));
			setNow(last);
		},
		/** Las filas como las entiende la app, con lo cambiado. */
		home: () => ({...data, rows: draft.shown().map((u) => ({...u.row, style: u.style})), catalog: []})
	};
	return draft;
};

const STYLES = ['classic', 'modern', 'carousel'];
const IMAGES = () => [['', fs.arrangeAsUsual], ['poster', fs.arrangePoster], ['thumb', fs.arrangeThumb], ['banner', fs.arrangeBanner]];
export const heroName = (mode) => (mode === 'showcase' ? fs.heroShowcase : (getFeaturedBarStyleOptions().find((o) => o.value === mode) || {}).label || mode);

const put = (style, key, value) => {
	const next = {...style};
	if (value) next[key] = value;
	else delete next[key];
	return next;
};

/** Los estilos de una fila: {heading, label, selected, style}. */
export const styleChoices = (unit) => {
	if (unit.hero) return HERO_MODES.map((mode) => ({label: heroName(mode), selected: mode === heroModeOf(unit.style), style: put(unit.style, 'hero', mode)}));
	const type = STYLES.includes(unit.style.type) && !(unit.style.type === 'classic' && !unit.startsWide) ? unit.style.type : '';
	const music = skipsCarousel((moonfinRow(unit.row.moonfin_type) || {}).id);
	const types = [['', fs.arrangeAsUsual]].concat(unit.startsWide ? [['classic', fs.arrangePosters]] : [], [['modern', fs.arrangeModern]], music ? [] : [['carousel', fs.arrangeCarousel]]);
	const out = types.map(([id, label], i) => ({heading: i ? '' : fs.arrangeForm, label, selected: id === type, style: put(unit.style, 'type', id)}));
	if (music || (unit.startsWide && !type)) return out;
	return out.concat(IMAGES().map(([id, label], i) => ({heading: i ? '' : fs.arrangeImage, label, selected: id === (unit.style.imageType || ''), style: put(unit.style, 'imageType', id)})));
};

/** Lo elegido, en corto, para debajo del nombre. */
export const styleLabel = (unit) => {
	if (!unit.canStyle) return '';
	const picked = styleChoices(unit).filter((c) => c.selected).map((c) => c.label);
	return picked.filter((label) => label !== fs.arrangeAsUsual).join(' · ');
};
