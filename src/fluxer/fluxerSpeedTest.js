// FluxerPlayer: mide la descarga desde el servidor de Fluxer. El Hub da el
// enlace y saca el resultado.

import {appRequest} from './fluxerHub.js';

const PINGS = 6;

export const measureLatency = async (url) => {
	const out = [];
	for (let i = 0; i < PINGS; i++) {
		const start = Date.now();
		try {
			await fetch(`${url}?r=${start}-${i}`, {cache: 'no-store'});
			// La primera abre la conexión y no cuenta.
			if (i > 0) out.push(Date.now() - start);
		} catch (e) { /* esa no cuenta */ }
	}
	return out;
};

/** Baja como mucho `maxSeconds` desde el primer byte; bytes por cada ventana completa. */
export const measureDownload = ({url, totalBytes, maxSeconds, windowMs, onProgress, signal}) => new Promise((resolve) => {
	const xhr = new XMLHttpRequest();
	const start = Date.now();
	const windows = [];
	let first = null;
	let end = 0;
	let bytes = 0;
	let error = null;
	let limit = null;
	let over = false;
	const finish = () => {
		if (over) return;
		over = true;
		clearTimeout(limit);
		const full = first === null ? 0 : Math.min(400, Math.floor((end - first) / windowMs));
		const samples = [];
		for (let i = 0; i < full; i++) samples.push(windows[i] || 0);
		resolve({
			samples,
			bytes,
			seconds: first === null ? 0 : (end - first) / 1000,
			ttfb_ms: first,
			http_status: xhr.status || null,
			error: bytes > 0 ? null : error || 'No se ha podido descargar del servidor.'
		});
	};
	const stop = () => {
		finish();
		xhr.abort();
	};
	signal.stop = stop;
	xhr.open('GET', url);
	xhr.responseType = 'arraybuffer';
	xhr.onprogress = (event) => {
		if (over) return;
		if (xhr.status !== 200 && xhr.status !== 206) {
			error = `HTTP ${xhr.status}`;
			return;
		}
		const now = Date.now() - start;
		if (first === null) first = now;
		const w = Math.floor((now - first) / windowMs);
		windows[w] = (windows[w] || 0) + (event.loaded - bytes);
		bytes = event.loaded;
		end = now;
		let last = 0;
		for (let i = Math.max(0, w - 3); i <= w; i++) last += windows[i] || 0;
		const span = Math.min(4, w + 1) * windowMs;
		onProgress(
			Math.min(1, Math.max(bytes / totalBytes, (now - first) / (maxSeconds * 1000))),
			w >= 1 ? (last * 8) / (span / 1000) / 1e6 : null
		);
		if (now - first > maxSeconds * 1000) stop();
	};
	xhr.onload = finish;
	xhr.onerror = finish;
	xhr.onabort = finish;
	limit = setTimeout(stop, (maxSeconds + 20) * 1000);
	xhr.send();
});

/** Mide con el título del que se reporta un corte. Lo que contesta el Hub; lanza su error si no se puede. */
export const testForReport = async (item, signal, onProgress) => {
	const body = {event_id: null, for_report: true, item_id: item.Id};
	if (item._serverUrl) body.server_url = item._serverUrl;
	const started = await appRequest('connection-test', {method: 'POST', body, rethrow: true});
	if (!started || signal.left) return null;
	const latencies = await measureLatency(started.ping_url);
	if (signal.left) return null;
	let painted = 0;
	const measured = await measureDownload({
		url: started.video_url, totalBytes: started.bytes, maxSeconds: started.max_seconds, windowMs: started.window_ms, signal,
		onProgress: (fraction, speed) => {
			if (Date.now() - painted < 500) return;
			painted = Date.now();
			onProgress(fraction, speed);
		}
	});
	if (signal.left) return null;
	return appRequest(`connection-test/${started.test.id}/result`, {method: 'POST', body: {...measured, latencies_ms: latencies}, rethrow: true});
};
