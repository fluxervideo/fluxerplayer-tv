/**
 * La pantalla de la app en directo para el Hub: imágenes JPEG pequeñas, solo
 * cuando hay algo nuevo (teclas, puntero) y, sin nada de eso, una comprobación
 * cada pocos segundos. El ritmo se ajusta a lo que tarda el aparato: de 1 a 6
 * por segundo.
 */

const WIDTH = 480;
const FASTEST = 166;
const SLOWEST = 1000;
const BURST = 1500;
const QUIET = 3000;

let until = 0;
let running = false;
let listening = false;
let burstUntil = 0;
let lastCheck = 0;
let last = null;
let interval = FASTEST;

const poke = () => {
	burstUntil = Date.now() + BURST;
};

const listen = () => {
	if (listening || typeof document === 'undefined') return;
	listening = true;
	document.addEventListener('keydown', poke, true);
	document.addEventListener('pointermove', poke, true);
	document.addEventListener('mousemove', poke, true);
	document.addEventListener('wheel', poke, true);
};

const unlisten = () => {
	if (!listening) return;
	listening = false;
	document.removeEventListener('keydown', poke, true);
	document.removeEventListener('pointermove', poke, true);
	document.removeEventListener('mousemove', poke, true);
	document.removeEventListener('wheel', poke, true);
};

const active = () => Date.now() < until;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lo que pinta la app, pequeño y en JPEG (base64). El vídeo va por debajo y sale en negro. */
const capture = () => {
	const renderer = typeof window !== 'undefined' && window.__moonfin ? window.__moonfin.renderer : null;
	const canvas = (renderer && renderer.canvas) || document.querySelector('canvas');
	if (!renderer || !canvas || !canvas.width || !renderer.stage || typeof renderer.stage.drawFrame !== 'function') return null;
	const out = document.createElement('canvas');
	out.width = WIDTH;
	out.height = Math.round((WIDTH * canvas.height) / canvas.width) || Math.round(WIDTH * 9 / 16);
	const g = out.getContext('2d');
	g.fillStyle = '#000';
	g.fillRect(0, 0, out.width, out.height);
	renderer.stage.requestRender();
	renderer.stage.drawFrame();
	g.drawImage(canvas, 0, 0, out.width, out.height);
	return String(out.toDataURL('image/jpeg', 0.6)).replace(/^data:image\/jpeg;base64,/, '');
};

const toBytes = (base64) => {
	const raw = atob(base64);
	const bytes = new Uint8Array(raw.length);
	for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
	return bytes;
};

const loop = async (send) => {
	running = true;
	last = null;
	try {
		while (active()) {
			await sleep(interval);
			const now = Date.now();
			const due = now < burstUntil || now - lastCheck >= QUIET;
			if (!due || (typeof document !== 'undefined' && document.hidden)) continue;
			lastCheck = now;
			const started = Date.now();
			let frame = null;
			try {
				frame = capture();
			} catch (e) {
				frame = null;
			}
			// Lo que tarda el aparato marca el ritmo: rápido en los buenos, sin tirones en los flojos.
			interval = Math.min(SLOWEST, Math.max(FASTEST, (Date.now() - started) * 3));
			if (!frame || frame === last) continue;
			last = frame;
			if (active()) await send(toBytes(frame));
		}
	} catch (e) {
		// Sin directo, la app sigue igual.
	} finally {
		running = false;
		unlisten();
	}
};

/** Mientras el Hub lo renueve (ttl en segundos). */
export const startLive = (ttl, send) => {
	until = Date.now() + Math.min(120, Math.max(10, Number(ttl) || 45)) * 1000;
	listen();
	poke();
	if (!running) loop(send);
};

export const stopLive = () => {
	until = 0;
	unlisten();
};
