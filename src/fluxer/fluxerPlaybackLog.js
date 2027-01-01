// FluxerPlayer: cómo ha ido cada reproducción, para poder ayudar a quien dice que se le corta. Se mide mientras se
// ve y va al Hub una sola vez, al terminar. Se guarda antes de mandarla: si la app se cierra, sale la próxima vez.
import {getServerUrl} from '../services/jellyfinApi.js';
import {activeOwner, appRequest} from './fluxerHub.js';
import {deviceInfo} from './fluxerEvents.js';
import {createMeter} from './fluxerPlaybackMeter.js';

const PENDING = 'fluxer_pending_playbacks';
const OPEN = 'fluxer_open_playback';
const MAX_PENDING = 30;
const TICK = 500;
const SAVE_EVERY = 120000;
const TYPES = ['Movie', 'Episode', 'Video'];

const read = (key) => {
	try {
		return JSON.parse(localStorage.getItem(key) || 'null');
	} catch (e) {
		return null;
	}
};
const write = (key, value) => {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, JSON.stringify(value));
	} catch (e) { /* sin almacenamiento */ }
};
const pending = () => {
	const list = read(PENDING);
	return Array.isArray(list) ? list : [];
};
const push = (entry) => write(PENDING, pending().concat([entry]).slice(-MAX_PENDING));

let sending = false;
const flush = async () => {
	if (sending) return;
	sending = true;
	try {
		for (let next = pending()[0]; next; next = pending()[0]) {
			const {owner, ...body} = next;
			try {
				const ok = await appRequest('playbacks', {method: 'POST', body: {...deviceInfo(), ...body, sent_at: new Date().toISOString()}, owner, rethrow: true, quiet: true});
				if (ok === null) break; // sin vincular: más tarde
			} catch (e) {
				// Rechazada por el Hub: fuera; sin conexión o 5xx: más tarde.
				if (!(e.status >= 400 && e.status < 500 && e.status !== 429)) break;
			}
			write(PENDING, pending().filter((p) => p.ref !== next.ref));
		}
	} finally {
		sending = false;
	}
};

/** Al abrir la app: lo que quedó a medias y lo que no se pudo mandar. */
export const startPlaybackLog = () => setTimeout(() => {
	const open = read(OPEN);
	if (open && open.ref) push(open);
	write(OPEN, null);
	flush();
}, 12000);

const cut = (text) => String(text || '?').slice(0, 255);
const whole = (v) => (typeof v === 'number' && v > 0 ? Math.floor(v) : undefined);

const streamOf = (info) => {
	const source = info.mediaSource || {};
	const video = (source.MediaStreams || []).find((s) => s.Type === 'Video') || {};
	const method = String(info.playMethod || '');
	return {
		play_method: method ? method.charAt(0).toLowerCase() + method.slice(1) : undefined,
		bitrate_bps: whole(source.Bitrate),
		video_codec: video.Codec ? String(video.Codec).slice(0, 40) : undefined,
		video_height: whole(video.Height),
		video_bits: whole(video.BitDepth)
	};
};

const aboutOf = (item, owner) => ({
	owner,
	ref: `${Date.now().toString(36)}-${Math.floor(Math.random() * 4294967296).toString(36)}`,
	item_id: item.Id,
	item_type: item.Type,
	// Solo si es de un servidor acompañante.
	server_url: item._serverUrl && item._serverUrl !== getServerUrl() ? item._serverUrl : undefined,
	title: cut(item.Name),
	series_name: item.Type === 'Episode' && item.SeriesName ? cut(item.SeriesName) : undefined,
	season_number: item.ParentIndexNumber >= 0 ? item.ParentIndexNumber : undefined,
	episode_number: item.IndexNumber >= 0 ? item.IndexNumber : undefined,
	started_at: new Date().toISOString(),
	app_version: process.env.REACT_APP_VERSION || undefined
});

/** `now()`: {item, info, skip, position, duration, ahead, paused, buffering, starting}. Devuelve cómo terminar. */
export const watchPlayback = (now) => {
	let item = null;
	let meter = null;
	let about = null;
	let stream = null;
	let at = Date.now();
	let saved = at;
	const entry = () => (meter && meter.worthSending() ? {...about, ...stream, ...meter.result(), ended_at: new Date().toISOString()} : null);
	const finish = () => {
		const done = entry();
		if (done) push(done);
		if (meter) write(OPEN, null);
		item = null;
		meter = null;
		if (done) flush();
	};
	const tick = () => {
		const t = Date.now();
		const step = Math.max(0, t - at);
		at = t;
		const m = now();
		if ((m.item && m.item.Id) !== (item && item.Id)) {
			finish();
			item = m.item;
			const owner = activeOwner();
			if (item && owner && TYPES.indexOf(item.Type) >= 0) {
				meter = createMeter();
				about = aboutOf(item, owner);
				stream = null;
				saved = t;
			}
		}
		if (!meter) return;
		// Viéndolo en grupo, las esperas pueden ser por los demás.
		if (m.skip) {
			meter = null;
			write(OPEN, null);
			return;
		}
		meter.tick(step, m);
		if (!stream && meter.started() && m.info) stream = streamOf(m.info);
		if (t - saved < SAVE_EVERY) return;
		saved = t;
		const open = entry();
		if (open) write(OPEN, open);
	};
	const timer = setInterval(tick, TICK);
	return () => {
		clearInterval(timer);
		finish();
	};
};
