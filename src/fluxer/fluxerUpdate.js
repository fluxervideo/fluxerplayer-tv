// FluxerPlayer: en LG y Samsung la versión nueva se descarga en segundo plano y,
// ya lista, el menú ofrece reiniciar. Si no se pulsa, se pone sola al volver a abrir.

import {downloadOtaUpdate} from '../services/versionChecker.js';
import {shell, shellApp} from '../state/shell/shellState.js';
import {relaunchApp} from '../utils/appLifecycle.js';
import {flushEvents, logEvent} from './fluxerEvents.js';

// La marca del cargador (scripts/ota/loader.js): «<versión> <paquete>».
const READY = 'moonfin_update_ready';
const RETRY_MS = 60000;

let downloading = '';
let retry = null;
const found = new Set();

/** El botón de actualizar: lo apunta y reinicia con la versión ya descargada. */
export const relaunchToUpdate = async () => {
	logEvent('app.update.install_started', {version: shell.fluxerUpdate, message: 'Botón, ya descargada'});
	try {
		await Promise.race([flushEvents(), new Promise((resolve) => setTimeout(resolve, 3000))]);
	} catch (e) { /* da igual */ }
	relaunchApp();
};

export const canUpdateItself = () => typeof window !== 'undefined' && Boolean(window.__moonfinOta);

const playing = () => {
	const app = shellApp();
	return ((app && app.$router.state.path) || '').indexOf('/player') === 0;
};

// Sin sitio para dos versiones, el cargador borra la que está en marcha: eso solo con la ventana.
const hasRoom = (manifest) => new Promise((resolve) => {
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
	if (!found.has(latestVersion)) {
		found.add(latestVersion);
		logEvent('app.update.found', {version: latestVersion});
	}
	if (ota.ready) {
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
			logEvent('app.update.downloaded', {version: latestVersion});
		},
		(e) => {
			console.warn('[VERSION] Background download failed:', e);
			logEvent('app.update.download_failed', {version: latestVersion, message: (e && e.message) || e, detail: e && e.stack});
			keepRunning();
		}
	).then(() => {
		downloading = '';
	});
	return true;
};
