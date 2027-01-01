// FluxerPlayer: lo que lleva visto de cada saga, su menú (manteniendo OK) y «Marcar como vistas».
import {createSignal} from 'solid-js';
import {api} from '../services/jellyfinApi.js';
import {getApiForItem} from '../services/connectionPool.js';
import {current, router} from '../app/router.js';
import {routeForItem} from '../state/libraryRoutes.js';
import {fluxerShow} from './fluxerCards.js';
import {openArrange, openGear} from './fluxerHome.js';
import {newHomeOn} from './fluxerHubHome.js';
import {userServers} from './fluxerRows.js';
import {loadSagaById} from './fluxerSagas.js';
import {percentOf, titleKey} from './fluxerSagaProgress.js';
import {fs} from './fluxerStrings.js';

const FRESH_MS = 2 * 60 * 1000;
const TIMEOUT_MS = 6000;
let seen = null;

/** Cambia al marcar una saga: las pantallas que enseñan lo visto se vuelven a leer. */
const [marks, setMarks] = createSignal(0);
export const sagaMarks = marks;

// Una pregunta por servidor, y no por saga. Null si alguno no responde: mejor sin barra que con una que mienta.
const readWatched = async () => {
	if (seen && Date.now() - seen.at < FRESH_MS) return seen.keys;
	try {
		const servers = await userServers();
		const late = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS));
		const lists = await Promise.race([late, Promise.all(servers.map((s) => s.api.getItems({
			IncludeItemTypes: 'Movie,Series', Recursive: true, Filters: 'IsPlayed', Fields: 'ProviderIds', EnableTotalRecordCount: false
		})))]);
		const keys = {};
		lists.forEach((res) => ((res && res.Items) || []).forEach((item) => {
			const key = titleKey(item);
			if (key) keys[key] = true;
		}));
		seen = {at: Date.now(), keys};
		return keys;
	} catch (e) {
		return null;
	}
};

/** Las sagas con `_fluxerSeen` (0 a 1), lo que lleva visto de lo que puede abrir. */
export const withProgress = async (sagas) => {
	const keys = await readWatched();
	return keys ? sagas.map((it) => ({...it, _fluxerSeen: percentOf(it._fluxerSaga && it._fluxerSaga.keys, keys)})) : sagas;
};

const MARKS_AT_ONCE = 4;

/** Las marca vistas, de cuatro en cuatro. Devuelve las que no se han podido. */
export const markWatched = async (items, onStep) => {
	const queue = items.slice();
	const failed = [];
	let done = 0;
	const worker = async () => {
		while (queue.length) {
			const item = queue.shift();
			try {
				await (getApiForItem(item) || api).setWatched(item.Id, true);
			} catch (e) {
				failed.push(item);
			}
			onStep(++done);
		}
	};
	const workers = [];
	for (let i = 0; i < MARKS_AT_ONCE; i++) workers.push(worker());
	await Promise.all(workers);
	seen = null;
	if (failed.length < items.length) setMarks(marks() + 1);
	return failed;
};

/** El menú de una saga: `open` y `load` (lo que puede abrir de ella; null si no se ha podido leer). */
export const showSagaMenu = ({name, open, load, held = true}) => {
	const onHome = newHomeOn() && (current() || {}).path === '/home';
	fluxerShow({
		kind: 'menu', held,
		menu: {title: name, actions: [
			{id: 'open', icon: 'menu_info', label: fs.sagaOpen},
			{id: 'watched', icon: 'menu_visibility', label: fs.sagaMarkWatched}
		].concat(onHome ? [
			{id: 'arrange', icon: '../settings/swap_vert', label: fs.arrangeHome, apart: true},
			{id: 'size', icon: '../settings/photo_size_select_large', label: fs.cardSize}
		] : [])},
		onAnswer: (id) => {
			if (id === 'open') open();
			else if (id === 'arrange') openArrange();
			else if (id === 'size') openGear(false, true);
			else if (id === 'watched') fluxerShow({kind: 'sagaWatched', title: name, load});
		}
	});
	return true;
};

/** El de una saga de la lista o de la fila del inicio (las de sagaItems). */
export const openSagaItemMenu = (item, {held} = {}) => showSagaMenu({
	name: item.Name || '', held: held !== false,
	open: () => {
		const [path, data] = routeForItem(item);
		router.to(path, data);
	},
	load: async () => {
		const data = await loadSagaById(item._fluxerSaga.id);
		return data && [].concat(...data.sagas.map((s) => s.parts.map((p) => p.item).filter(Boolean)));
	}
});
