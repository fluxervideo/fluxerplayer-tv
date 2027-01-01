// FluxerPlayer: en LG y Samsung la versión nueva se descarga en segundo plano y,
// ya lista, el menú ofrece reiniciar. Si no se pulsa, se pone sola al volver a abrir.
// Con «Instalar actualizaciones automáticamente» apagado no se descarga ni se pone
// sola: el cargador arranca siempre lo último descargado, así que se espera al botón.

import {downloadOtaUpdate} from '../services/versionChecker.js';
import * as settings from '../state/settings.js';
import {shell, shellApp} from '../state/shell/shellState.js';
import {relaunchApp} from '../utils/appLifecycle.js';

// La marca del cargador (scripts/ota/loader.js): «<versión> <paquete>».
const READY = 'moonfin_update_ready';
const RETRY_MS = 60000;

let downloading = '';
let retry = null;

// Con las automáticas apagadas: la versión por descargar, la marca de una ya descargada
// que no debe arrancar sola y la que el usuario ha aceptado en la ventana.
let pending = null;
let held = '';
let approved = '';

export const autoInstall = () => settings.get('fluxerAutoInstall') !== false;

/** La versión que enseña la ventana al pulsar el botón sin tenerla descargada. */
export const pendingUpdate = () => pending;

const mark = (value) => {
	try {
		if (value) localStorage.setItem(READY, value);
		else localStorage.removeItem(READY);
	} catch (e) { /* sin almacenamiento */ }
};

const readyVersion = () => (canUpdateItself() && window.__moonfinOta.ready()) || '';

// La descargada deja de arrancar sola; la que está en marcha, sí.
const hold = () => {
	const version = readyVersion();
	if (!version || version === process.env.REACT_APP_VERSION || version === approved) return;
	try {
		held = localStorage.getItem(READY) || '';
	} catch (e) {
		return;
	}
	mark('');
	keepRunning();
};

const restoreHeld = (version) => {
	if (!held || (version && held.split(' ')[0] !== version)) return false;
	mark(held);
	held = '';
	return true;
};

/** El botón de actualizar: reinicia con la versión ya descargada o, si no lo está, la ventana para descargarla. */
export const relaunchToUpdate = () => {
	const version = shell.fluxerUpdate;
	if (!restoreHeld(version) && pending && pending.latestVersion === version && readyVersion() !== version) {
		approved = version;
		window.dispatchEvent(new Event('fluxer:offer-update'));
		return;
	}
	relaunchApp();
};

export const canUpdateItself = () => typeof window !== 'undefined' && Boolean(window.__moonfinOta);

const playing = () => {
	const app = shellApp();
	return ((app && app.$router.state.path) || '').indexOf('/player') === 0;
};

// Sin sitio para dos versiones, el cargador borra la que está en marcha: eso solo con la ventana.
export const hasRoom = (manifest) => new Promise((resolve) => {
	const storage = navigator.webkitTemporaryStorage;
	if (!storage) return resolve(true);
	storage.queryUsageAndQuota((used, quota) => resolve(quota - used > manifest.bytes * 2), () => resolve(true));
});

// El cargador quita la marca antes de guardar. Si falla, que siga arrancando la que está en marcha.
const keepRunning = () => {
	const config = window.MOONFIN_OTA;
	if (!window.__moonfinOta.read || !config) return;
	try {
		if (!localStorage.getItem(READY)) localStorage.setItem(READY, `${process.env.REACT_APP_VERSION} ${config.shell}`);
	} catch (e) { /* sin almacenamiento */ }
};

/** Se encarga de la versión `next`. False si hay que ofrecerla con la ventana de siempre. */
export const updateInBackground = async (next) => {
	clearTimeout(retry);
	if (!canUpdateItself() || !next || !next.ota) return false;
	const {ota, latestVersion} = next;
	if (!autoInstall()) {
		if (ota.ready) hold();
		else if (!(await hasRoom(ota.manifest))) return false;
		else pending = next;
		shell.fluxerUpdate = latestVersion;
		return true;
	}
	if (restoreHeld(latestVersion) || ota.ready) {
		shell.fluxerUpdate = latestVersion;
		return true;
	}
	if (downloading) return true;
	if (!(await hasRoom(ota.manifest))) return false;
	if (playing()) {
		retry = setTimeout(() => updateInBackground(next), RETRY_MS);
		return true;
	}
	if (downloading) return true;
	downloading = latestVersion;
	downloadOtaUpdate(ota.manifest, () => {}).then(
		() => {
			shell.fluxerUpdate = latestVersion;
			if (!autoInstall()) hold(); // apagado mientras se descargaba
		},
		(e) => {
			console.warn('[VERSION] Background download failed:', e);
			keepRunning();
		}
	).then(() => {
		downloading = '';
	});
	return true;
};

/** Al cambiar «Instalar actualizaciones automáticamente». */
export const autoInstallChanged = () => {
	if (!canUpdateItself()) return;
	if (!autoInstall()) hold();
	else if (!restoreHeld() && pending) updateInBackground(pending);
};
