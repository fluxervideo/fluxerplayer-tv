// FluxerPlayer: el asistente del principio (FluxerSetup.jsx): modo, tema,
// cumpleaños, destacados, efectos, salvapantallas, actualizaciones y avisos. Sale una vez a todos,
// también a quien ya usaba la app, y otra vez cuando sube VERSION. Cada paso se
// puede saltar y todo está después en Ajustes.
import * as settings from '../state/settings.js';
import {router} from '../app/router.js';
import {getFromStorage, saveToStorage} from '../services/storage.js';
import {getFeaturedBarStyleOptions, getSeasonalThemeOptions} from '../pages/Settings/settingsOptions.js';
import {GAMING_KEY, gamingEnabled, gamingOffered} from './fluxerGaming.js';
import {DYNAMIC, birthday, chooseThemePack, themeChoice} from './fluxerThemePacks.js';
import {heroName} from './fluxerArrange.js';
import {HERO_MODES, hubRowsActive, saveHeroMode} from './fluxerHubHome.js';
import {isKidsAccount} from './fluxerKids.js';
import {saverCategoryId, saverCategoryOptions, saverStyle} from './fluxerSaver.js';
import {canUpdateItself} from './fluxerUpdate.js';
import {fs} from './fluxerStrings.js';

const KEY = 'fluxer_setup_version';
const VERSION = 3;
// Ya había hecho uno anterior: dejarlo no le cambia nada, y así se le dice.
let returning = false;

// Lo de un ajuste: cada opción lo pone y marca la que ya está.
const settingOptions = (key, list) => list.map((o) => ({
	label: o.label, selected: settings.get(key) === o.value,
	pick: () => settings.set(key, o.value)
}));

/** Los pasos de ahora, cada uno {title, hint, options()}; una opción {label, hint, selected, pick}. */
export const setupSteps = () => {
	const steps = [{
		title: fs.setupTitle, hint: fs.setupSubtitle,
		// Lo principal, entrar ya; personalizar, para quien quiera.
		options: () => [{label: returning ? fs.setupKeepMine : fs.setupKeepDefaults, pick: () => 'stop'}, {label: fs.setupCustomize}]
	}];
	if (gamingOffered()) {
		steps.push({
			title: fs.setupMode, hint: '',
			options: () => [
				{label: fs.gamingMode, hint: fs.gamingModeHint, selected: gamingEnabled(), pick: () => settings.set(GAMING_KEY, true)},
				{label: fs.classicMode, hint: fs.classicModeHint, selected: !gamingEnabled(), pick: () => settings.set(GAMING_KEY, false)}
			]
		});
	}
	steps.push({
		title: fs.themeIntroTitle, hint: fs.setupThemeText,
		options: () => [
			{label: fs.dynamicTheme, selected: themeChoice() === DYNAMIC, pick: () => chooseThemePack(DYNAMIC)},
			{label: fs.themeAsIs, selected: themeChoice() !== DYNAMIC},
			{label: fs.themeIntroStart, pick: () => ({open: 'themes'})}
		]
	});
	if (!birthday() && !isKidsAccount()) {
		steps.push({
			title: fs.birthdayAsk, hint: fs.birthdaySetupHint,
			options: () => [{label: fs.birthdaySet, pick: () => ({open: 'fluxerAccount'})}, {label: fs.skipForLater}]
		});
	}
	steps.push(
		{
			title: fs.setupHighlights, hint: fs.setupHighlightsHint,
			// Con las filas de la cuenta, el estilo va con la fila de destacados.
			options: () => (hubRowsActive()
				? HERO_MODES.map((mode) => ({label: heroName(mode), selected: settings.get('featuredBarStyle') === mode, pick: () => saveHeroMode(mode)}))
				: settingOptions('featuredBarStyle', getFeaturedBarStyleOptions()))
		},
		{title: fs.setupEffects, hint: fs.setupEffectsHint, options: () => settingOptions('seasonalTheme', getSeasonalThemeOptions())},
		{
			title: fs.setupScreensaver, hint: fs.setupScreensaverHint,
			options: () => {
				const s = settings.all();
				const style = s.screensaverEnabled === false ? 'off' : saverStyle(s);
				const fixed = [
					{label: 'Moonfin', selected: style === 'moonfin', pick: () => settings.update({screensaverEnabled: true, fluxerSaver: 'moonfin'})},
					{label: fs.saverDigitalClock, selected: style === 'digitalClock', pick: () => settings.update({screensaverEnabled: true, fluxerSaver: 'digitalClock'})}
				];
				const videos = saverCategoryOptions().map((c) => ({
					label: c.label, hint: fs.saverVideos, selected: style === 'videos' && saverCategoryId(s) === c.value,
					pick: () => settings.update({screensaverEnabled: true, fluxerSaver: 'videos', fluxerSaverCategory: c.value, fluxerSaverVideo: ''})
				}));
				return fixed.concat(videos);
			}
		}
	);
	// Como en Android, al final: actualizaciones (solo donde la app se actualiza sola) y banners.
	if (canUpdateItself()) {
		steps.push({
			title: fs.setupUpdates, hint: fs.setupUpdatesHint,
			options: () => {
				const beta = settings.get('fluxerBetaUpdates') === true;
				return [
					{label: fs.setupStableUpdates, hint: fs.setupStableUpdatesHint, selected: !beta, pick: () => settings.set('fluxerBetaUpdates', false)},
					{label: fs.betaUpdates, hint: fs.betaUpdatesHelp, selected: beta, pick: () => settings.set('fluxerBetaUpdates', true)}
				];
			}
		});
	}
	steps.push({
		title: fs.setupBanners, hint: fs.bannersHint,
		options: () => {
			const on = settings.get('fluxerBanners') !== false;
			return [
				{label: fs.banners, selected: on, pick: () => settings.set('fluxerBanners', true)},
				{label: fs.setupBannersOff, selected: !on, pick: () => settings.set('fluxerBanners', false)}
			];
		}
	});
	return steps;
};

/** `mine`: ya lo había hecho antes. */
export const runSetup = (mine = true) => {
	returning = mine;
	router.to('/fluxer/setup');
};

/** Una vez por VERSION. Devuelve si ha salido. */
export const askSetupOnce = async () => {
	const seen = Number(await getFromStorage(KEY).catch(() => VERSION)) || 0;
	if (seen >= VERSION) return false;
	await saveToStorage(KEY, VERSION).catch(() => {});
	runSetup(seen > 0);
	return true;
};
