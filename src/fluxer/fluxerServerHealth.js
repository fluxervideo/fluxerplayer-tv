// FluxerPlayer: servidores que no contestan. Un acompañante que no contesta a
// tiempo se aparta 5 minutos: no se le pregunta y las pantallas no le esperan.
// Cada 5 minutos se comprueba por detrás si ha vuelto; si vuelve, se recarga
// el inicio. El servidor abierto nunca se aparta.
//
// Enganches: fluxerCompanions.accountsInUse (los quita) y
// fluxerRows.readCompanions (los aparta al tardar).

const TIMEOUT_MS = 8000;
const RECHECK_MS = 5 * 60 * 1000;

const down = new Set();
let timer = null;

const base = (url) => String(url || '').replace(/\/+$/, '');

export const isDown = (url) => down.has(base(url));

/** ¿Contesta? Cualquier respuesta vale salvo 502/503/504, que da el proxy con el servidor parado. */
const probe = async (url) => {
	try {
		const answer = await Promise.race([
			fetch(`${base(url)}/System/Info/Public`),
			new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS))
		]);
		return ![502, 503, 504].includes(answer.status);
	} catch (e) {
		return false;
	}
};

const recheck = async () => {
	const back = [];
	for (const url of Array.from(down)) {
		if (await probe(url)) {
			down.delete(url);
			back.push(url);
		}
	}
	if (!down.size) {
		clearInterval(timer);
		timer = null;
	}
	if (back.length && typeof window !== 'undefined' && window.dispatchEvent && typeof CustomEvent === 'function') {
		window.dispatchEvent(new CustomEvent('moonfin:browseRefresh', {detail: {libraries: true}}));
	}
};

/** Aparta [url] y lo comprueba cada 5 minutos. */
export const markDown = (url) => {
	const key = base(url);
	if (!key || down.has(key)) return;
	down.add(key);
	console.warn(`[FluxerServerHealth] ${key} no contesta: apartado 5 min`);
	if (!timer) timer = setInterval(recheck, RECHECK_MS);
};

export const HEALTH_TIMEOUT_MS = TIMEOUT_MS;
