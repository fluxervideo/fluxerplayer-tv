// FluxerPlayer: funciones de Moonfin que no salen en FluxerPlayer. El código de
// Moonfin no se borra, solo se ocultan sus entradas, para que las
// actualizaciones no den conflictos. Al fusionar una versión nueva de Moonfin,
// revisar si trae funciones nuevas que convenga ocultar aquí.

import {isGameLibrary} from '../utils/gameLibrary.js';
import {fs} from './fluxerStrings.js';
import {isLockedSetting} from './fluxerSettings.js';
import {isKidsAccount} from './fluxerKids.js';

export const FLUXER_FEATURES = {
	/** Asistente inicial y «Run setup again». */
	setupWizard: false,
	/** Seerr (peticiones, filas, botón, búsqueda). */
	seerr: false,
	/** Bibliotecas de juegos y RomM. */
	games: false,
	/** Bibliotecas de libros y sus opciones. */
	books: false,
	/** Bibliotecas de música y sus opciones. */
	music: false,
	/** Achievement Badges (logros y amigos). */
	achievements: false,
	/** Enlaces de la comunidad de Moonfin (Discord, donar, incidencias en GitHub). */
	moonfinLinks: false
};

const off = (feature) => !FLUXER_FEATURES[feature];

/** ¿Se oculta esta biblioteca (menú y barra de navegación)? */
export const fluxerHidesLibrary = (library) => {
	const type = String(library?.CollectionType || '').toLowerCase();
	if (off('books') && type === 'books') return true;
	if (off('music') && type === 'music') return true;
	if (off('games') && isGameLibrary(library?.Id, library?.CollectionType, library?.Name)) return true;
	return false;
};

export const fluxerLibraries = (libraries) => (libraries || []).filter((library) => !fluxerHidesLibrary(library));

// Ajustes: `<categoría>.<subcategoría>` y filas (por id o key) que no salen.
const HIDDEN_SUBCATEGORIES = {
	'integrations.seerr': 'seerr',
	'integrations.achievements': 'achievements',
	'integrations.romm': 'games'
};

const HIDDEN_ROWS = {
	runSetupAgain: 'setupWizard',
	reportIssue: 'moonfinLinks',
	joinDiscord: 'moonfinLinks',
	supportMoonfin: 'moonfinLinks',
	showSeerrButton: 'seerr',
	seerrHomeRows: 'seerr',
	externalCalendars: 'seerr',
	calendarRequestButton: 'seerr',
	showFriendsButton: 'achievements',
	showBookDiscoverTab: 'books',
	bookFoldersAsSeries: 'books',
	bookLibraryStyle: 'books',
	musicLibraryStyle: 'music',
	displayAudioRows: 'music',
	playbackTimeMusic: 'music',
	musicPlaybackTimeDisplay: 'music',
	screensaverDuringAudio: 'music'
};

// Lo que no tiene sentido en FluxerPlayer: los ajustes van al Hub, las filas las
// manda el Hub y siempre se reproduce sin convertir.
const REMOVED_ROWS = new Set([
	'settingsSync', 'serverSortBy', 'privacyPolicy', 'externalSources', 'imdbLists', 'externalTmdbLists', 'seasonalRow',
	'externalCustomRows', 'stereoUpmixEnabled', 'transcodeAudioCodecs',
	// Modo niños a mano: solo lo tienen, siempre, las cuentas Fluxer Kids (fluxerKids.js).
	'kidsMode'
]);

const rowHidden = (row) => {
	if (REMOVED_ROWS.has(row.id) || REMOVED_ROWS.has(row.key)) return true;
	const feature = HIDDEN_ROWS[row.id] || HIDDEN_ROWS[row.key];
	return Boolean(feature) && off(feature);
};

// Lo fijado (por Fluxer o desde el Hub) tampoco sale; el Hub puede cambiarlo en marcha.
const withLock = (row) => (!row.key ? row : {
	...row, when: (ctx) => !isLockedSetting(row.key) && (!row.when || Boolean(row.when(ctx)))
});

// Un título de sección sin nada debajo no sale.
const withoutEmptySections = (rows, section) => rows.map((row, i) => {
	if (row.kind !== section) return row;
	const next = rows.findIndex((r, at) => at > i && r.kind === section);
	const under = rows.slice(i + 1, next < 0 ? rows.length : next);
	return {...row, when: (ctx) => (!row.when || Boolean(row.when(ctx))) && under.some((r) => !r.when || r.when(ctx))};
});

// «Mi cuenta Fluxer», la primera sección (fluxerSettingsScreens.js).
const ACCOUNT = {
	id: 'fluxerAccount',
	label: () => fs.fluxerAccount,
	description: () => fs.fluxerAccountSubtitle,
	icon: 'person',
	when: (ctx) => !ctx.settings.kidsModeEnabled,
	subcategories: [{
		id: 'fluxerAccount',
		icon: 'person',
		label: () => fs.fluxerAccount,
		description: () => fs.fluxerAccountSubtitle,
		rows: [{kind: 'custom', id: 'fluxerAccount', render: 'fluxerAccount'}]
	}]
};

// Una cuenta Fluxer Kids no sale del modo niños: en su lugar, qué cuenta es y si falta el PIN.
const KIDS = {
	id: 'fluxerKids',
	label: () => fs.kidsAccountTitle,
	description: () => fs.kidsAccountSubtitle,
	icon: 'child_care',
	when: (ctx) => isKidsAccount(ctx.settings),
	subcategories: [{
		id: 'fluxerKids',
		icon: 'child_care',
		label: () => fs.kidsAccountTitle,
		description: () => fs.kidsAccountSubtitle,
		rows: [{kind: 'custom', id: 'fluxerKids', render: 'fluxerKids'}]
	}]
};

const withoutKidsExit = (category) => (category.id !== 'kidsMode' ? category : {
	...category, when: (ctx) => (!category.when || Boolean(category.when(ctx))) && !isKidsAccount(ctx.settings)
});

/** El esquema de Ajustes de Moonfin sin lo que FluxerPlayer no tiene, y con «Mi cuenta Fluxer». */
export const fluxerSchema = (schema, section) => [ACCOUNT, KIDS].concat(schema.map(withoutKidsExit)).map((category) => ({
	...category,
	subcategories: category.subcategories
		.filter((sub) => {
			const feature = HIDDEN_SUBCATEGORIES[`${category.id}.${sub.id}`];
			return !feature || !off(feature);
		})
		.map((sub) => ({...sub, rows: withoutEmptySections((sub.rows || []).filter((row) => !rowHidden(row)).map(withLock), section)}))
})).filter((category) => category.subcategories.length > 0);
