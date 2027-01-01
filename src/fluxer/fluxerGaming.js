// FluxerPlayer: el modo Gaming. Con él se ven los logros y los avatares, y el
// menú va siempre a la izquierda (fluxerSettings.js). Sin él, la app de siempre;
// lo que se gana se sigue contando. Las cuentas Fluxer Kids no lo tienen.
import {createEffect, createRoot, on} from 'solid-js';
import * as settings from '../state/settings.js';
import {getFromStorage, saveToStorage} from '../services/storage.js';
import {current} from '../app/router.js';
import {activeOwner, appRequest} from './fluxerHub.js';
import {shellApp} from '../state/shell/shellState.js';
import {fs} from './fluxerStrings.js';
import {playSound} from './fluxerSounds.js';
import {GAMING_KEY, gamingOn} from './fluxerGamingMode.js';

export {GAMING_KEY, gamingOn};
export const QUIET_KEY = 'fluxerRewardsQuietInVideo';
const TOLD_KEY = 'fluxer_rewards_told';

export const gamingEnabled = () => gamingOn(settings.all());

/** Las cuentas Kids no lo ven en Ajustes. */
export const gamingOffered = () => {
	const s = settings.all();
	return !(s.kidsModeEnabled === true && s.fluxerKidsOwner);
};

const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/** Lo que da GET rewards, ordenado para pintarlo. Null sin conexión o sin vincular. */
export const loadRewards = async () => {
	const json = await appRequest('rewards');
	if (!json || typeof json !== 'object') return null;
	const frames = {};
	list(json.rarities).forEach((r) => {
		frames[r.key] = r.frame_url || '';
	});
	return {
		syncing: json.syncing === true,
		equipped: json.equipped || {},
		frames,
		groups: list(json.groups),
		achievements: list(json.achievements),
		packs: list(json.packs).map((p) => ({...p, avatars: list(p.avatars), more: p.more === true})),
		collection: list(json.collection).map((g) => ({...g, items: list(g.items)}))
	};
};

export const packCount = (pack) => {
	const owned = pack.avatars.filter((a) => a.owned).length;
	return `${owned}/${pack.more ? '??' : pack.avatars.length}`;
};

/** Solo lo que venga (avatar_id, achievement_id, badges); null lo quita. */
export const equipReward = async (body) => {
	const json = await appRequest('rewards/equipped', {method: 'PUT', body});
	if (!json) return false;
	// El Hub cambia la foto del usuario en el servidor: se vuelve a leer.
	if ('avatar_id' in body) import('../state/auth.js').then((m) => m.readUser()).catch(() => {});
	return true;
};

export const rewardsSeen = async () => {
	const owner = activeOwner();
	if (!(await appRequest('rewards/seen', {method: 'POST', body: {}}))) return;
	const told = (await getFromStorage(TOLD_KEY)) || {};
	told[owner] = 0;
	await saveToStorage(TOLD_KEY, told);
};

let lastSearch = '';
let checkMe = null;

/** Lo que acaba de buscar puede dar algo (el Hub solo se queda con los textos de sus condiciones). */
export const rewardsSearch = async (q) => {
	const text = String(q || '').trim();
	if (!text || text.length > 200 || text === lastSearch || !gamingEnabled() || !activeOwner()) return;
	lastSearch = text;
	const json = await appRequest('rewards/search', {method: 'POST', body: {q: text}, quiet: true});
	if (!(json && Number(json.won) > 0) || !checkMe) return;
	// El aviso sale como los demás, al preguntar por «me».
	setTimeout(checkMe, 3000);
};

const playerOn = () => {
	const top = current();
	return Boolean(top && top.route && /^\/player\//.test(top.route.path));
};

let waiting = 0;
const tell = (count) => {
	if (waiting > 0) {
		waiting += count;
		return;
	}
	if (settings.get(QUIET_KEY) === true && playerOn()) {
		waiting = count;
		return;
	}
	// Pequeño y arriba a la derecha, como en Android: no quita el mando y se va solo.
	const app = shellApp();
	if (!app) return;
	app.showRemoteMessage(fs.rewardsNewText(count), fs.rewardsNewTitle);
	playSound('achievement');
};

/** Con cada «me» del Hub: una vez por cada tanda de recompensas nuevas. */
export const tellRewards = async (me) => {
	const owner = activeOwner();
	if (!me || !owner || !gamingEnabled()) return;
	const unseen = Number(me.rewards && me.rewards.unseen) || 0;
	const told = (await getFromStorage(TOLD_KEY)) || {};
	const before = Number(told[owner]) || 0;
	if (unseen !== before) {
		told[owner] = unseen;
		await saveToStorage(TOLD_KEY, told);
	}
	if (unseen > before) tell(unseen - before);
};

let watchedTimer = null;
const askAgain = [];

/** Al cerrar un vídeo puede haber visto algo entero: el Hub lo mira y luego se pregunta. */
const watchedChanged = (check) => {
	if (!gamingEnabled() || !activeOwner()) return;
	clearTimeout(watchedTimer);
	watchedTimer = setTimeout(async () => {
		if (!(await appRequest('rewards/refresh', {method: 'POST', body: {}, quiet: true}))) return;
		askAgain.splice(0).forEach(clearTimeout);
		[6, 20].forEach((s) => askAgain.push(setTimeout(check, s * 1000)));
	}, 2000);
};

let installed = false;
/** `check` vuelve a pedir «me» y avisa. */
export const installRewards = (check) => {
	checkMe = check;
	if (installed) return;
	installed = true;
	createRoot(() => createEffect(on(playerOn, (now, before) => {
		if (now || !before) return;
		if (waiting > 0) {
			const n = waiting;
			waiting = 0;
			tell(n);
		}
		watchedChanged(check);
	}, {defer: true})));
};
