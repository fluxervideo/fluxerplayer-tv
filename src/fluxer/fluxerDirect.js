/**
 * FluxerPlayer: conexión directa con el Hub. La app abre un WebSocket con el
 * Hub y se suscribe a su canal; el Hub le manda por ahí las órdenes con el
 * mismo formato que usa el servidor en su socket, así que se atienden igual,
 * lea la app de un servidor o de otro. Si no hay conexión, el Hub usa el
 * servidor.
 */
import {FLUXER_HUB_URL} from './fluxerConfig.js';
import {appRequest} from './fluxerHub.js';
import {installRequest} from './fluxerInstall.js';
import {handleMessage} from '../services/remoteControl.js';

// Lo que el Hub puede mandar por aquí; nada más.
const ALLOWED = ['Play', 'Playstate', 'GeneralCommand'];
const PING = 25000;

let key = null;
let path = '/app/';
let deviceId = null;
let owner = null;
let socket = null;
let pingTimer = null;
let retryTimer = null;
let attempt = 0;
let subscribed = null;
let visibilityBound = false;

const sendFrame = (event, data) => {
	try {
		if (socket && socket.readyState === 1) socket.send(JSON.stringify({event, data}));
	} catch (e) { /* cerrado */ }
};

const close = () => {
	clearInterval(pingTimer);
	pingTimer = null;
	clearTimeout(retryTimer);
	retryTimer = null;
	subscribed = null;
	if (socket) {
		const s = socket;
		socket = null;
		s.onopen = s.onmessage = s.onclose = s.onerror = null;
		try {
			s.close();
		} catch (e) { /* ya cerrado */ }
	}
};

const retry = () => {
	close();
	if (!key) return;
	const seconds = Math.min(60, 2 << Math.min(attempt, 5));
	attempt++;
	retryTimer = setTimeout(connect, seconds * 1000);
};

const subscribe = async (socketId) => {
	// Sin sesión, el canal de la instalación; con ella, el de la cuenta y el aparato.
	const res = owner ? await appRequest('remote/channel', {
		method: 'POST',
		quiet: true,
		owner,
		body: {device_id: deviceId, socket_id: socketId}
	}) : await installRequest('channel', {socket_id: socketId});
	if (!res || !res.channel || !res.auth) {
		retry();
		return;
	}
	subscribed = res.channel;
	sendFrame('pusher:subscribe', {channel: res.channel, auth: res.auth});
};

const command = (message) => {
	if (!message || ALLOWED.indexOf(message.MessageType) < 0) return;
	if (!owner) {
		// Sin sesión: solo las órdenes de Fluxer.
		const data = message.Data || {};
		const raw = data.Arguments ? data.Arguments.FluxerRemote : null;
		if (message.MessageType === 'GeneralCommand' && data.Name === 'SendString' && typeof raw === 'string') {
			import('./fluxerRemote.js').then(({handleFluxerRemote}) => handleFluxerRemote(raw)).catch(() => {});
		}
		return;
	}
	try {
		const result = handleMessage(message);
		if (result && result.catch) result.catch(() => {});
	} catch (e) { /* una orden que falla no tira la conexión */ }
};

const onFrame = (raw) => {
	let frame;
	try {
		frame = JSON.parse(raw);
	} catch (e) {
		return;
	}
	const data = typeof frame.data === 'string' ? (() => {
		try {
			return JSON.parse(frame.data);
		} catch (e) {
			return null;
		}
	})() : frame.data;
	switch (frame.event) {
		case 'pusher:connection_established':
			if (data && data.socket_id) subscribe(String(data.socket_id));
			break;
		case 'pusher:ping':
			sendFrame('pusher:pong', {});
			break;
		case 'pusher_internal:subscription_succeeded':
			attempt = 0;
			clearInterval(pingTimer);
			pingTimer = setInterval(() => sendFrame('pusher:ping', {}), PING);
			break;
		case 'pusher:error':
			retry();
			break;
		case 'command':
			if (frame.channel === subscribed) command(data);
			break;
		default:
			break;
	}
};

function connect () {
	close();
	if (!key) return;
	const base = FLUXER_HUB_URL.replace(/^http/, 'ws');
	try {
		socket = new WebSocket(`${base}${path}${key}?protocol=7&client=fluxerplayer&version=1.0`);
	} catch (e) {
		retry();
		return;
	}
	socket.onmessage = (e) => onFrame(e.data);
	socket.onclose = retry;
	socket.onerror = retry;
}

/** Abre (o vuelve a abrir, si ha cambiado la cuenta) la conexión. */
export const startDirect = (config, device, who) => {
	if (!config || !config.key) return;
	const same = config.key === key && device === deviceId && who === owner && socket;
	key = String(config.key);
	path = config.path ? String(config.path) : '/app/';
	deviceId = device;
	owner = who;
	if (!visibilityBound && typeof document !== 'undefined') {
		visibilityBound = true;
		// Al volver a la app, si se había caído, enseguida.
		document.addEventListener('visibilitychange', () => {
			if (!document.hidden && key && !socket) {
				attempt = 0;
				connect();
			}
		});
	}
	if (same) return;
	attempt = 0;
	connect();
};

/** Conectada sin sesión, por el canal de la instalación (fluxerInstall.js). */
export const directIsAnonymous = () => Boolean(key) && !owner;

export const stopDirect = () => {
	key = null;
	close();
};
