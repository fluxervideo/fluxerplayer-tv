// FluxerPlayer: los colores de un tema Fluxer con lo que ha cambiado el
// usuario. De un color salen los que van con él (el texto encima, el borde, el
// brillo…), para que cambiando solo el principal todo se siga leyendo. Como en
// Android (fluxer_theme_colors.dart).

import {parseThemeSpec, relativeLuminance} from '../theme/themeSpec.js';

/** El id del tema ya mezclado: uno solo, que se sustituye en cada cambio. */
export const MIXED = 'fluxer_personalizado';

/** Las opciones que cambian el dibujo del tema; las demás son ajustes. */
const KEYS = [
	'palette', 'base', 'accent', 'selection', 'accent2', 'button', 'card', 'progress', 'input', 'badge', 'badgeNew', 'badgeSeen',
	'badgeMovie', 'badgeShow', 'statusOk', 'statusWait', 'statusError', 'radius', 'borders', 'glow', 'font'
];

export const FONTS = ['Roboto', 'Montserrat', 'Urbanist', 'ArchivoNarrow', 'Literata', 'NeonPulseBody', 'Jersey10'];

const RADIUS = {none: [0, 0], small: [4, 4], medium: [10, 10], large: [20, 999]};
const BORDERS = {none: [0, 2], thin: [1, 2], thick: [2, 4]};

/** «#AARRGGBB» en mayúsculas, o null. */
export const color = (value) => (typeof value === 'string' && /^#[0-9a-f]{8}$/i.test(value) ? value.toUpperCase() : null);

/** «#fondo,#letras». */
export const baseColors = (value) => {
	const parts = typeof value === 'string' ? value.split(',').map(color) : [];
	return parts.length === 2 && parts[0] && parts[1] ? parts : null;
};

const channels = (hex) => [1, 3, 5, 7].map((i) => parseInt(hex.slice(i, i + 2), 16));
const encode = (list) => '#' + list.map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('').toUpperCase();
const lerp = (a, b, k) => {
	const to = channels(b);
	return encode(channels(a).map((n, i) => n + (to[i] - n) * k));
};
const alpha = (hex, a) => encode([a * 255].concat(channels(hex).slice(1)));
const same = (a, b) => Boolean(a && b) && a.slice(3) === b.slice(3);

/** Lo que se lee encima de [hex]. */
export const inkFor = (hex) => (relativeLuminance(hex) > 0.36 ? '#FF0B0B0F' : '#FFFFFFFF');

// [value] con el color [from] cambiado por [to], sin tocar la transparencia.
const swap = (value, from, to) => {
	if (Array.isArray(value)) return value.map((v) => swap(v, from, to));
	if (value && typeof value === 'object') {
		const out = {};
		Object.keys(value).forEach((key) => {
			out[key] = swap(value[key], from, to);
		});
		return out;
	}
	const now = color(value);
	return now && same(now, from) ? now.slice(0, 3) + to.slice(3) : value;
};

/** El tema [spec] con las opciones de [options] que son de dibujo. Sin ninguna, el mismo. [palette]: id → tema. */
export const buildTheme = (spec, options, palette) => {
	if (!KEYS.some((key) => options[key] !== undefined)) return spec;
	const from = (typeof options.palette === 'string' && palette(options.palette)) || spec;
	const json = JSON.parse(JSON.stringify(from));
	json.layout = null;
	json.screens = null;
	json.id = MIXED;
	json.displayName = spec.displayName;
	const get = (key) => color(json.colors[key]);
	const put = (key, value) => {
		json.colors[key] = value;
	};
	const pick = (key) => color(options[key]);

	const base = baseColors(options.base);
	if (base) {
		const mix = (k) => lerp(base[0], base[1], k);
		put('background', base[0]);
		['onBackground', 'onSurface', 'onButtonNormal'].forEach((key) => put(key, base[1]));
		put('surface', mix(0.06));
		put('surfaceVariant', mix(0.12));
		put('card', mix(0.08));
		put('inputBackground', mix(0.08));
		put('inputFocused', mix(0.14));
		put('inputBorder', mix(0.25));
		put('buttonNormal', mix(0.16));
		put('buttonDisabled', mix(0.08));
		put('onButtonDisabled', mix(0.45));
		put('rangeTrack', mix(0.25));
		put('seekbarBuffered', mix(0.4));
		json.borders.chipBackground = mix(0.12);
	}
	const accent = pick('accent');
	if (accent) {
		const old = get('accent');
		['colors', 'borders', 'book', 'textGlow', 'navColorCycle'].forEach((part) => {
			if (json[part]) json[part] = swap(json[part], old, accent);
		});
		put('onAccent', inkFor(accent));
		if (same(get('buttonFocused'), accent)) put('onButtonFocused', inkFor(accent));
	}
	if (pick('accent2')) put('accentSecondary', pick('accent2'));
	const button = pick('button');
	if (button) {
		put('buttonNormal', button);
		put('buttonActive', button);
		put('onButtonNormal', inkFor(button));
	}
	const card = pick('card');
	if (card) {
		const text = inkFor(card);
		put('card', card);
		put('surface', card);
		put('surfaceVariant', lerp(card, text, 0.08));
		put('onSurface', text);
		json.borders.chipBackground = lerp(card, text, 0.1);
	}
	const progress = pick('progress');
	if (progress) {
		put('rangeProgress', progress);
		put('rangeThumb', progress);
	}
	const input = pick('input');
	if (input) {
		put('inputBackground', input);
		put('inputFocused', lerp(input, inkFor(input), 0.08));
	}
	const badge = pick('badge');
	if (badge) {
		put('badgeBackground', badge);
		put('onBadge', inkFor(badge));
	}
	if (pick('badgeNew')) put('badgeUnplayed', pick('badgeNew'));
	if (pick('badgeSeen')) put('badgeWatched', pick('badgeSeen'));
	[
		['badgeMovie', ['mediaTypeBadgeMovie']], ['badgeShow', ['mediaTypeBadgeShow']], ['statusOk', ['statusAvailable']],
		['statusWait', ['statusRequested', 'statusPending']], ['statusError', ['statusError']]
	].forEach(([option, targets]) => {
		const value = pick(option);
		if (!value) return;
		targets.forEach((target) => {
			json.semantic[target] = value;
		});
		if (option === 'statusError') put('error', value);
	});

	const borders = json.borders;
	if (RADIUS[options.radius]) [borders.cardRadius, borders.chipRadius] = RADIUS[options.radius];
	if (BORDERS[options.borders]) {
		const [width, focus] = BORDERS[options.borders];
		const line = {color: alpha(get('onBackground'), width ? 0.22 : 0), width};
		borders.cardBorder = line;
		borders.chipBorder = {...line};
		borders.focusBorder = {...borders.focusBorder, width: focus};
	}
	const selection = pick('selection');
	if (selection) {
		borders.focusBorder = {...borders.focusBorder, color: selection};
		borders.focusGlow = (borders.focusGlow || []).map((glow) => ({...glow, color: glow.color.slice(0, 3) + selection.slice(3)}));
		put('inputBorderFocused', selection);
	}
	if (options.glow === false) {
		borders.focusGlow = [];
		json.edgeGlow = false;
		json.textGlow = [];
	} else if (options.glow === true && !(borders.focusGlow || []).length) {
		borders.focusGlow = [{color: alpha(borders.focusBorder.color, 0.55), blurRadius: 16, spreadRadius: 1, offsetX: 0, offsetY: 0}];
	}
	if (FONTS.includes(options.font)) {
		json.fontFamily = options.font;
		json.bodyFontFamily = options.font;
	}
	try {
		return parseThemeSpec(json);
	} catch (e) {
		return spec;
	}
};
