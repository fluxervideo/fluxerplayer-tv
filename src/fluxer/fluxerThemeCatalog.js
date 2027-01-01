// FluxerPlayer: todo lo que se puede cambiar en un tema, con sus nombres y sus
// valores. Seis cosas a la vista (basics) y el resto por apartados (sections),
// como en Android (fluxer_theme_catalog.dart).

import * as settings from '../state/settings.js';
import {getAvailableThemes} from '../theme/themeRegistry.js';
import {
	getLoadingAnimationPositionOptions, getLoadingAnimationSpeedOptions, getOledModeOptions, getScreensaverSizeOptions, getSeasonalThemeOptions
} from '../pages/Settings/settingsOptions.js';
import {appRequest} from './fluxerHub.js';
import {saverCategories} from './fluxerSaver.js';
import {fs, t} from './fluxerStrings.js';
import {FONTS, baseColors} from './fluxerThemeColors.js';
import {encodeOption, encodeSaver} from './fluxerThemeOptions.js';
import {allThemes, colorThemes, isChanged, isDynamic, lockOf, lockTheme, themeLook, unlockTheme} from './fluxerThemePacks.js';

const COLORS = [
	['#FFD7263D', 'Rojo', 'Red'], ['#FFF0793A', 'Naranja', 'Orange'], ['#FFE5B33E', 'Dorado', 'Gold'], ['#FF2FB36B', 'Verde', 'Green'],
	['#FF17B8A6', 'Turquesa', 'Turquoise'], ['#FF00A4DC', 'Cian', 'Cyan'], ['#FF2F6BFF', 'Azul', 'Blue'], ['#FF7B6BFF', 'Morado', 'Purple'],
	['#FFB79CFF', 'Lila', 'Lilac'], ['#FFFF2E92', 'Rosa', 'Pink'], ['#FFFFFFFF', 'Blanco', 'White'], ['#FF8A93A6', 'Gris', 'Gray']
];
const DARK = [
	['#FF0D0D10', 'Negro', 'Black'], ['#FF15233F', 'Azul marino', 'Navy'], ['#FF2A3342', 'Pizarra', 'Slate'], ['#FF241640', 'Morado oscuro', 'Dark purple'],
	['#FF3A1220', 'Vino', 'Wine'], ['#FF12301F', 'Verde oscuro', 'Dark green'], ['#FF33231A', 'Marrón', 'Brown']
];
const BASES = [
	['#FF030617,#FFF1F0FF', 'Fluxer', 'Fluxer'], ['#FF000000,#FFFFFFFF', 'Negro', 'Black'], ['#FF101215,#FFF2F4F8', 'Grafito', 'Graphite'],
	['#FF071022,#FFEAF1FF', 'Azul noche', 'Midnight blue'], ['#FF120820,#FFF6ECFF', 'Ciruela', 'Plum'], ['#FF06140D,#FFEEFBF2', 'Bosque', 'Forest'],
	['#FF140D08,#FFFFF4E8', 'Café', 'Coffee'], ['#FFF3F4F7,#FF16181D', 'Claro', 'Light']
];
const MENU = [
	['gray', 'Gris', 'Gray', '#FF808080'], ['black', 'Negro', 'Black', '#FF000000'], ['dark_blue', 'Azul oscuro', 'Dark blue', '#FF003366'],
	['purple', 'Morado', 'Purple', '#FF6A0DAD'], ['teal', 'Turquesa', 'Teal', '#FF008080'], ['navy', 'Azul marino', 'Navy', '#FF000080'],
	['charcoal', 'Carbón', 'Charcoal', '#FF36454F'], ['brown', 'Marrón', 'Brown', '#FF8B4513'], ['dark_red', 'Rojo oscuro', 'Dark red', '#FF8B0000'],
	['dark_green', 'Verde oscuro', 'Dark green', '#FF006400'], ['slate', 'Pizarra', 'Slate', '#FF708090'], ['indigo', 'Índigo', 'Indigo', '#FF4B0082']
];

const https = (value) => typeof value === 'string' && value.startsWith('https://');
const same = (a, b) => a === b || (typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase());

// Una opción: {id, name, icon, values(), current(look)}. Un valor: {changes, label, stripe: [colores], swatch, group}.
const option = (id, name, icon, values, current, extra) => ({id, name, icon, values, current, ...extra});

const color = (id, name, read, {dark = false, both = false, hint} = {}) => option(
	id, name, 'format_color_fill',
	() => (dark ? [] : COLORS).concat(dark || both ? DARK : []).map(([hex, es, en]) => ({changes: {[id]: hex}, label: t(es, en), swatch: hex})),
	(look) => ({[id]: read(look.spec)}),
	{hint, colors: true}
);

// Las que son un ajuste de la app.
const now = (look, key) => (look.options[key] !== undefined ? look.options[key] : encodeOption(key, settings.own()));
const pref = (key, name, icon, values, extra) => option(
	key, name, icon, () => values().map(([value, label]) => ({changes: {[key]: value}, label})), (look) => ({[key]: now(look, key)}), extra
);
const options = (list) => list.map((o) => [o.value, o.label]);
const yesNo = () => [[true, t('Sí', 'Yes')], [false, 'No']];
const blur = () => [['0', t('Nada', 'None')], ['5', t('Poco', 'A little')], ['10', t('Medio', 'Medium')], ['15', t('Bastante', 'Quite a lot')], ['20', t('Mucho', 'A lot')]];
const percent = (zero) => [100, 80, 60, 40, 20].map((v) => [v, `${v} %`]).concat(zero ? [[0, t('Transparente', 'Transparent')]] : []);

// Un adorno: el del tema, ninguno o el de otro tema de los que hay.
const piece = (id, name, icon, keys = [id]) => option(
	id, name, icon,
	() => {
		const own = themeLook() && themeLook().theme;
		const seen = {};
		let mine = null;
		const others = [];
		allThemes().forEach((theme) => {
			const set = {};
			keys.forEach((key) => {
				set[key] = theme.options[key] || 'none';
			});
			if (keys.every((key) => set[key] === 'none')) return;
			const value = {changes: set, label: theme === own ? t('El de este tema', "This theme's") : theme.name, mark: JSON.stringify(set)};
			if (theme === own) mine = value;
			else if (!seen[value.mark]) {
				seen[value.mark] = true;
				others.push(value);
			}
		});
		const none = {};
		keys.forEach((key) => {
			none[key] = 'none';
		});
		return (mine ? [mine] : []).concat({changes: none, label: t('Sin él', 'None')}, others.filter((v) => !mine || v.mark !== mine.mark));
	},
	(look) => {
		const out = {};
		keys.forEach((key) => {
			out[key] = look.options[key] || 'none';
		});
		return out;
	}
);

// Un nombre de la app o un archivo del Hub, que va aparte ([fileKey]).
const named = (id, fileKey, name, icon, names, current) => option(
	id, name, icon,
	() => names().map(([value, label]) => ({changes: {[id]: value}, label})).concat(allThemes().filter((theme) => https(theme.options[fileKey]))
		.map((theme) => ({changes: {[id]: theme.options[fileKey]}, label: t(`El de «${theme.name}»`, `From "${theme.name}"`)}))),
	(look) => ({[id]: current(look)})
);

// Las combinaciones guardadas en la cuenta con los temas de antes.
let saved = [];
export const loadSavedColors = async () => {
	const answer = await appRequest('player-themes', {quiet: true}).catch(() => null);
	if (!answer || !Array.isArray(answer.themes)) return saved;
	saved = answer.themes.map((s) => ({id: s.id, name: String(s.name || ''), palette: s.theme_id, focus: s.focus || null}));
	return saved;
};

export const stripeOf = (spec) => [spec.colors.background, spec.colors.surface, spec.colors.accent, spec.borders.focusBorder.color];
export const paletteName = (spec) => (spec.id === 'fluxer' ? t('Fluxer básico', 'Fluxer basic') : spec.displayName);

const palette = option(
	'palette', t('Combinación de colores', 'Color scheme'), 'palette',
	() => {
		const own = themeLook() && themeLook().theme;
		const all = getAvailableThemes();
		const mine = saved.filter((s) => all[s.palette]);
		return (own ? [{changes: {palette: own.spec.id}, label: t('La del tema', "The theme's"), stripe: stripeOf(own.spec)}] : []).concat(
			mine.map((s, i) => ({changes: {palette: s.palette, focusColor: s.focus}, label: s.name, stripe: stripeOf(all[s.palette]), group: i ? null : t('Las que guardaste', 'The ones you saved')})),
			colorThemes().map((spec, i) => ({changes: {palette: spec.id}, label: paletteName(spec), stripe: stripeOf(spec), group: i ? null : t('Todas', 'All')}))
		);
	},
	(look) => ({
		palette: look.options.palette || look.theme.spec.id,
		// Las guardadas llevan también el suyo.
		...(look.over.focusColor ? {focusColor: look.over.focusColor} : null)
	}),
	{hint: t('Solo cambia los colores. Los efectos y adornos del tema se quedan.', "Only changes the colors. The theme's effects and ornaments stay.")}
);

const screensaver = option(
	'screensaver', t('Salvapantallas', 'Screensaver'), 'wallpaper',
	() => {
		const list = [
			{changes: {screensaver: 'off'}, label: t('Apagado', 'Off')}, {changes: {screensaver: 'clock'}, label: fs.saverDigitalClock}, {changes: {screensaver: 'moonfin'}, label: 'Moonfin'}
		];
		if (saverCategories().length) list.push({changes: {screensaver: 'videos'}, label: t('Vídeos variados', 'Assorted videos')});
		saverCategories().forEach((c) => c.videos.forEach((v, i) => list.push({changes: {screensaver: `video:${v.id}`}, label: v.name, group: i ? null : c.name})));
		return list;
	},
	(look) => ({screensaver: look.options.screensaver || encodeSaver(settings.own())})
);

export const basics = [
	palette,
	color('accent', t('Color principal', 'Main color'), (s) => s.colors.accent, {hint: t('Lo demás se ajusta solo para que todo combine.', 'Everything else adjusts to match.')}),
	pref('seasonalSurprise', t('Efecto en pantalla', 'Screen effect'), 'auto_awesome', () => options(getSeasonalThemeOptions())),
	screensaver,
	pref('decoration', t('Adornos', 'Ornaments'), 'celebration_outlined', () => [[true, t('Sí', 'Yes')], [false, t('No, ninguno', 'No, none')]]),
	named('menuSound', 'menuSoundFile', t('Sonido de los menús', 'Menu sounds'), 'music_note',
		() => [['normal', 'Normal'], ['christmas', t('Campanitas de Navidad', 'Christmas bells')], ['none', t('Sin sonido', 'No sound')]],
		(look) => look.menuSoundFile || look.options.menuSound || 'normal')
];

const radiusOf = (spec) => {
	const r = spec.borders.cardRadius.topLeft;
	return r < 2 ? 'none' : r < 7 ? 'small' : r < 15 ? 'medium' : 'large';
};
const bordersOf = (spec) => {
	const side = spec.borders.cardBorder;
	return side.width < 0.1 || parseInt(side.color.slice(1, 3), 16) < 5 ? 'none' : side.width < 1.6 ? 'thin' : 'thick';
};
const pairs = (id, list) => () => list.map(([value, es, en]) => ({changes: {[id]: value}, label: t(es, en)}));

export const sections = [
	{
		id: 'colors', icon: 'palette', name: t('Colores', 'Colors'), hint: t('Fondo, botones, menú y tarjetas', 'Background, buttons, menu and cards'),
		options: [
			option('base', t('Fondo y letras', 'Background and text'), 'format_color_text',
				() => BASES.map(([value, es, en]) => ({changes: {base: value}, label: t(es, en), stripe: [baseColors(value)[0], baseColors(value)[0], baseColors(value)[1], baseColors(value)[1]]})),
				(look) => ({base: `${look.spec.colors.background},${look.spec.colors.onBackground}`})),
			color('selection', t('Color de selección', 'Selection color'), (s) => s.borders.focusBorder.color),
			color('accent2', t('Segundo color', 'Second color'), (s) => s.colors.accentSecondary),
			color('button', t('Botones', 'Buttons'), (s) => s.colors.buttonNormal, {both: true}),
			option('navbarColor', t('Color del menú', 'Menu color'), 'view_sidebar',
				() => MENU.map(([value, es, en, hex]) => ({changes: {navbarColor: value}, label: t(es, en), swatch: hex})), (look) => ({navbarColor: now(look, 'navbarColor')}), {colors: true}),
			pref('navbarOpacity', t('Opacidad del menú', 'Menu opacity'), 'opacity', () => percent(true)),
			color('card', t('Tarjetas y ventanas', 'Cards and windows'), (s) => s.colors.card || s.colors.surface, {dark: true})
		]
	},
	{
		id: 'moreColors', icon: 'format_color_fill', name: t('Más colores', 'More colors'), hint: t('Barra de reproducción, etiquetas y avisos', 'Playback bar, badges and notices'),
		options: [
			color('progress', t('Barra de reproducción', 'Playback bar'), (s) => s.colors.rangeProgress),
			color('input', t('Casillas de escribir', 'Text boxes'), (s) => s.colors.inputBackground, {dark: true}),
			color('badgeSeen', t('Etiqueta de vistos', 'Watched badge'), (s) => s.colors.badgeWatched),
			color('badgeNew', t('Etiqueta de sin ver', 'Unwatched badge'), (s) => s.colors.badgeUnplayed),
			color('badgeMovie', t('Etiqueta de película', 'Movie badge'), (s) => s.semantic.mediaTypeBadgeMovie),
			color('badgeShow', t('Etiqueta de serie', 'Show badge'), (s) => s.semantic.mediaTypeBadgeShow),
			color('statusOk', t('Aviso de disponible', 'Available notice'), (s) => s.semantic.statusAvailable),
			color('statusWait', t('Aviso de pendiente', 'Pending notice'), (s) => s.semantic.statusPending),
			color('statusError', t('Aviso de error', 'Error notice'), (s) => s.semantic.statusError)
		]
	},
	{
		id: 'shape', icon: 'style', name: t('Forma y letra', 'Shape and font'), hint: t('Esquinas, bordes, brillo y letra', 'Corners, borders, glow and font'),
		options: [
			option('radius', t('Esquinas', 'Corners'), 'tab',
				pairs('radius', [['none', 'Rectas', 'Square'], ['small', 'Poco redondas', 'Slightly rounded'], ['medium', 'Redondas', 'Rounded'], ['large', 'Muy redondas', 'Very rounded']]),
				(look) => ({radius: radiusOf(look.spec)})),
			option('borders', t('Bordes', 'Borders'), 'line_weight',
				pairs('borders', [['none', 'Sin bordes', 'No borders'], ['thin', 'Finos', 'Thin'], ['thick', 'Gruesos', 'Thick']]), (look) => ({borders: bordersOf(look.spec)})),
			option('glow', t('Brillo al seleccionar', 'Glow on selection'), 'blur_on', pairs('glow', [[true, 'Sí', 'Yes'], [false, 'No', 'No']]),
				(look) => ({glow: look.spec.borders.focusGlow.length > 0})),
			option('font', t('Tipo de letra', 'Font'), 'text_fields',
				() => FONTS.map((font) => ({changes: {font}, label: {ArchivoNarrow: 'Archivo Narrow', NeonPulseBody: 'Neon Pulse', Jersey10: 'Jersey 10'}[font] || font})),
				(look) => ({font: look.options.font || look.spec.bodyFontFamily || look.spec.fontFamily || 'Roboto'}))
		]
	},
	{
		id: 'motion', icon: 'blur_circular', name: t('Movimiento y fondo', 'Motion and background'), hint: t('Carátula seleccionada, desenfoque y negro puro', 'Selected cover, blur and pure black'),
		options: [
			pref('cardFocusExpansion', t('La carátula seleccionada crece', 'The selected cover grows'), 'zoom_in', yesNo),
			pref('browsingBlur', t('Desenfoque del fondo', 'Background blur'), 'blur_circular', blur),
			pref('detailsScreenBlur', t('Desenfoque en la ficha', 'Blur on the title page'), 'blur_on', blur),
			pref('oledMode', t('Negro puro (pantallas OLED)', 'Pure black (OLED screens)'), 'contrast', () => options(getOledModeOptions()))
		]
	},
	{
		id: 'effects', icon: 'auto_awesome', name: t('Efectos', 'Effects'), hint: t('Cantidad y tamaño', 'Amount and size'),
		options: [
			pref('seasonalDensity', t('Cantidad de efecto', 'Effect amount'), 'grain', () => [['light', t('Poca', 'Low')], ['normal', 'Normal'], ['heavy', t('Mucha', 'High')]]),
			pref('sakuraSize', t('Tamaño de los pétalos (Sakura)', 'Petal size (Sakura)'), 'photo_size_select_large', () => Object.keys(fs.sakuraSizes).map((key) => [key, fs.sakuraSizes[key]])),
			pref('seasonalFollower', t('Una pieza sigue lo que eliges', 'One piece follows your selection'), 'ads_click', yesNo)
		]
	},
	{
		id: 'ornaments', icon: 'celebration_outlined', name: t('Cada adorno', 'Each ornament'), hint: t('Esquinas, carátulas, avatar, iconos y logo', 'Corners, covers, avatar, icons and logo'),
		options: [
			option('decorationSize', t('Tamaño de los adornos', 'Ornament size'), 'photo_size_select_large_outlined',
				pairs('decorationSize', [['small', 'Pequeños', 'Small'], ['medium', 'Medianos', 'Medium'], ['large', 'Grandes', 'Large']]),
				(look) => ({decorationSize: look.options.decorationSize || 'medium'})),
			option('decorationOpacity', t('Intensidad de los adornos', 'Ornament intensity'), 'opacity',
				() => percent(false).map(([value, label]) => ({changes: {decorationOpacity: value}, label})),
				(look) => ({decorationOpacity: look.options.decorationOpacity === undefined ? 100 : look.options.decorationOpacity})),
			piece('corners', t('Esquinas y tira de arriba', 'Corners and top strip'), 'branding_watermark_outlined', ['decorationLeft', 'decorationRight', 'decorationTop']),
			piece('decorationCards', t('Carátulas', 'Covers'), 'collections_outlined'),
			piece('decorationAvatar', t('Adorno del avatar', 'Avatar ornament'), 'face_5'),
			piece('decorationAvatarFrame', t('Aro del avatar', 'Avatar ring'), 'person'),
			piece('decorationFocus', t('Pegatina de la carátula seleccionada', 'Sticker on the selected cover'), 'star_outline'),
			piece('decorationMenuIcons', t('Iconos del menú', 'Menu icons'), 'view_sidebar'),
			piece('decorationLogo', t('Logo de FluxerPlayer', 'FluxerPlayer logo'), 'image_outlined')
		]
	},
	{
		id: 'loading', icon: 'motion_photos_on', name: t('Pantalla de carga', 'Loading screen'), hint: t('Logo, tamaño, sitio y velocidad', 'Logo, size, place and speed'),
		options: [
			named('loadingLogo', 'loadingLogoImage', t('Logo de carga', 'Loading logo'), 'movie_filter_outlined', () => [
				['normal', 'Normal'], ['christmas', t('Navidad', 'Christmas')], ['kings', t('Reyes', 'Epiphany')], ['valentine', t('San Valentín', "Valentine's Day")],
				['carnival', t('Carnaval', 'Carnival')], ['easter', t('Pascua', 'Easter')], ['spring', t('Primavera', 'Spring')], ['santJoan', 'Sant Joan'],
				['summer', t('Verano', 'Summer')], ['halloween', 'Halloween'], ['autumn', t('Otoño', 'Autumn')]
			], (look) => look.loadingLogoImage || look.options.loadingLogo || 'normal'),
			pref('loadingAnimationSize', t('Tamaño', 'Size'), 'photo_size_select_actual_outlined', () => options(getScreensaverSizeOptions())),
			pref('loadingAnimationPosition', t('Sitio', 'Place'), 'grid_view_rounded', () => options(getLoadingAnimationPositionOptions())),
			pref('loadingAnimationSpeed', t('Velocidad', 'Speed'), 'speed_rounded', () => options(getLoadingAnimationSpeedOptions()))
		]
	}
];

const all = () => basics.concat(...sections.map((s) => s.options));
export const optionById = (id) => all().find((o) => o.id === id) || null;

/** La de una clave suelta, para la lista de lo bloqueado. */
export const optionOfKey = (key) => optionById({decorationLeft: 'corners', decorationRight: 'corners', decorationTop: 'corners', focusColor: 'palette'}[key] || key);

const keysOf = (o) => [o.id].concat(Object.keys(o.current(themeLook()))).filter((key, i, list) => list.indexOf(key) === i);

/** ¿Es [value] lo que hay puesto en [look]? */
export const isValueOn = (o, value, look) => {
	const current = o.current(look);
	return Object.keys(value.changes).every((key) => (value.changes[key] === null ? !current[key] : same(value.changes[key], current[key])));
};
export const currentValue = (o, look) => o.values().find((v) => isValueOn(o, v, look)) || null;
export const currentName = (o, look) => (currentValue(o, look) || {label: t('El del tema', "The theme's")}).label;

export const isOptionChanged = (o) => keysOf(o).some(isChanged);
/** Lo que hay que cambiar para dejarla como viene en el tema. */
export const undoOption = (o) => {
	const out = {};
	keysOf(o).filter(isChanged).forEach((key) => {
		out[key] = null;
	});
	return out;
};
export const optionLocks = (o) => keysOf(o).map(lockOf).filter(Boolean);
export const lockOption = (o, where) => lockTheme(o.current(themeLook()), where);
export const unlockOption = (o) => unlockTheme(optionLocks(o));
/** Bloquearlo para siempre dejaría lo de una fiesta todo el año. */
export const isSeasonalOption = (o) => isDynamic() && !isOptionChanged(o) &&
	['seasonalSurprise', 'menuSound', 'screensaver', 'loadingLogo', 'corners', 'decorationCards', 'decorationAvatar', 'base'].includes(o.id);
