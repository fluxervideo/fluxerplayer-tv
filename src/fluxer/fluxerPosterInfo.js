// FluxerPlayer: el tipo y la calidad de un título, para la banda al pie de los
// carteles. La ruta y el tamaño se leen de los servidores en lotes y se
// recuerdan mientras la app está abierta.

import {api} from '../services/jellyfinApi.js';
import {getApiForItem} from '../services/connectionPool.js';
import {posterInfo} from './fluxerPosterKind.js';

const WAIT = 60;
const CHUNK = 100;
const done = new Map();
const waiting = new Map();
let timer = null;

const keyOf = (item) => `${item._serverUrl || ''}|${item.Id}`;

const flush = async () => {
	timer = null;
	const groups = new Map();
	waiting.forEach((entry, key) => {
		if (entry.sent) return;
		entry.sent = true;
		const server = entry.item._serverUrl || '';
		if (!groups.has(server)) groups.set(server, []);
		groups.get(server).push({key, item: entry.item});
	});
	groups.forEach(async (list, server) => {
		for (let at = 0; at < list.length; at += CHUNK) {
			const part = list.slice(at, at + CHUNK);
			const found = {};
			try {
				const from = server ? getApiForItem(part[0].item) || api : api;
				const res = await from.getItems({Ids: part.map((p) => p.item.Id).join(','), Fields: 'Path,Width,Height', EnableTotalRecordCount: false});
				((res && res.Items) || []).forEach((it) => (found[it.Id] = posterInfo(it)));
			} catch (e) { /* se volverá a pedir la próxima vez */ }
			part.forEach(({key, item}) => {
				const entry = waiting.get(key);
				waiting.delete(key);
				if (item.Id in found) done.set(key, found[item.Id]);
				if (entry) entry.tell.forEach((fn) => fn(found[item.Id] || null));
			});
		}
	});
};

/** Da a `tell` lo del título, ya si se sabe. Devuelve cómo dejar de esperar. */
export const readPosterInfo = (item, tell) => {
	const key = keyOf(item);
	if (done.has(key)) {
		tell(done.get(key));
		return () => {};
	}
	let entry = waiting.get(key);
	if (!entry) {
		entry = {item, tell: new Set(), sent: false};
		waiting.set(key, entry);
		timer = timer || setTimeout(flush, WAIT);
	}
	entry.tell.add(tell);
	return () => entry.tell.delete(tell);
};
