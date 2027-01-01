// FluxerPlayer: los sonidos de la app (Ajustes → «Sonidos»): cortos y flojos, y
// siempre callados con un vídeo delante. Los de los menús, también si ya suena
// otra cosa (un tráiler, la música de una ficha…).
import {activeElement, getRenderer} from '@solidtv/solid';
import * as settings from '../state/settings.js';
import {current} from '../app/router.js';
import {audio as music} from '../state/audioPlayer.js';
import {getPerfTier} from '../utils/perfTier.js';
import {KEYS} from '../utils/keys.js';
import {menuSound, soundAt} from './fluxerMenuSound.js';

export const SOUNDS_KEY = 'fluxerSounds';
const ARROWS = [KEYS.UP, KEYS.DOWN, KEYS.LEFT, KEYS.RIGHT];
const BETWEEN = 70;
// El de los menús suena a cada paso: más flojo que los demás.
const MENU_VOLUME = 0.35;
const IDLE = 20000;

/** Sin elegir nada: en las teles flojas, solo los del Quiz. */
export const soundsMode = (s = settings.all()) => s[SOUNDS_KEY] || (getPerfTier() === 'low' ? 'quiz' : 'all');

const isMenu = (name) => /^(step|bell)\d$|^https?:/.test(name);
const isQuiz = (name) => name.indexOf('quiz_') === 0;

let ctx = null;
let idle = null;
// Nombre → lo ya leído (o su promesa); los del tema que no se dejan leer, su <audio>.
const loaded = {};
const mine = [];

const playerOn = () => String((current() || {}).path || '').indexOf('/player') === 0;
const othersSounding = () => {
	if (music.playing) return true;
	const all = document.querySelectorAll('audio, video');
	for (let i = 0; i < all.length; i++) {
		if (mine.indexOf(all[i]) < 0 && !all[i].paused && !all[i].ended && !all[i].muted && all[i].volume > 0) return true;
	}
	return false;
};

const allowed = (name) => {
	if (typeof document === 'undefined' || document.hidden || playerOn()) return false;
	const mode = soundsMode();
	if (isQuiz(name)) return mode !== 'none' && (name !== 'quiz_music' || !music.playing);
	return mode === 'all' && !othersSounding();
};

const context = () => {
	if (ctx) return ctx;
	const Ctx = window.AudioContext || window.webkitAudioContext;
	if (Ctx) {
		try {
			ctx = new Ctx();
		} catch (e) { /* sin salida de sonido */ }
	}
	return ctx;
};

// En reposo no se queda con la salida de sonido de la tele.
const rest = () => {
	clearTimeout(idle);
	idle = setTimeout(() => {
		if (ctx && ctx.suspend && !tune) ctx.suspend();
	}, IDLE);
};

const urlOf = (name) => (/^https?:/.test(name) ? name : `sounds/${name}.mp3`);

const load = (name) => {
	if (!loaded[name]) {
		loaded[name] = new Promise((resolve) => {
			const asElement = () => {
				const el = document.createElement('audio');
				el.src = urlOf(name);
				el.preload = 'auto';
				mine.push(el);
				resolve({el});
			};
			if (!context()) return asElement();
			const xhr = new XMLHttpRequest();
			xhr.open('GET', urlOf(name));
			xhr.responseType = 'arraybuffer';
			xhr.onerror = asElement;
			xhr.onload = () => {
				if (!xhr.response || !xhr.response.byteLength) return asElement();
				ctx.decodeAudioData(xhr.response, (buffer) => resolve({buffer}), asElement);
			};
			xhr.send();
		});
	}
	return loaded[name];
};

const start = (sound, volume, loop) => {
	if (sound.el) {
		sound.el.loop = !!loop;
		sound.el.volume = volume;
		try {
			sound.el.currentTime = 0;
		} catch (e) { /* aún no se ha leído */ }
		const p = sound.el.play();
		if (p && p.catch) p.catch(() => {});
		return {to: (v) => { sound.el.volume = v; }, stop: () => sound.el.pause()};
	}
	if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
	const source = ctx.createBufferSource();
	const gain = ctx.createGain();
	source.buffer = sound.buffer;
	source.loop = !!loop;
	gain.gain.value = volume;
	source.connect(gain);
	gain.connect(ctx.destination);
	source.start(0);
	rest();
	return {to: (v) => { gain.gain.value = v; }, stop: () => source.stop(0)};
};

const fail = () => {};

export const prepareSounds = (names) => names.forEach((name) => allowed(name) && load(name).catch(fail));

export const playSound = (name) => {
	if (!allowed(name)) return;
	const asked = Date.now();
	load(name).then((sound) => {
		// El primero, si ha tardado en leerse, ya no viene a cuento.
		if (allowed(name) && Date.now() - asked < 600) start(sound, isMenu(name) ? MENU_VOLUME : 0.8);
	}).catch(fail);
};

// ── La música del Quiz ─────────────────────────────────────────────────────

let tune = null;
let wanted = false;

export const quizMusic = (on) => {
	wanted = on && allowed('quiz_music');
	if (!wanted) {
		const old = tune;
		tune = null;
		if (!old) return;
		clearInterval(old.fade);
		old.fade = setInterval(() => {
			old.volume = Math.max(0, old.volume - 0.1);
			old.voice.to(old.volume);
			if (old.volume > 0) return;
			clearInterval(old.fade);
			old.voice.stop();
			rest();
		}, 25);
		return;
	}
	if (tune) return;
	load('quiz_music').then((sound) => {
		if (!wanted || tune) return;
		const now = {voice: start(sound, 0, true), volume: 0};
		tune = now;
		now.fade = setInterval(() => {
			now.volume = Math.min(0.8, now.volume + 0.06);
			now.voice.to(now.volume);
			if (now.volume >= 0.8) clearInterval(now.fade);
		}, 25);
	}).catch(fail);
};

// ── Al moverse por los menús ───────────────────────────────────────────────

let sounded = 0;
let step = 0;
let last = '';

const moved = () => {
	const now = Date.now();
	// Con la flecha apretada, no una por cada paso.
	if (now - sounded < BETWEEN) return;
	const sound = menuSound(settings.get('fluxerMenuSound'));
	// Otro tema: se empieza por el principio.
	if (sound.id !== last) {
		last = sound.id;
		step = 0;
	}
	const name = soundAt(sound, step);
	if (!name || !allowed(name)) return;
	sounded = now;
	step++;
	playSound(name);
};

/** Suena cuando una flecha mueve algo: cambia de sitio el mando, o lo que se pinta (las filas llevan su propia cuenta). */
export const installMenuSounds = () => {
	let before = null;
	const stage = () => {
		const r = getRenderer();
		return r && r.stage;
	};
	const settle = (b) => {
		const st = stage();
		if (st && b.drawing) st.renderRequested = true;
	};
	window.addEventListener('keydown', (e) => {
		if (ARROWS.indexOf(e.keyCode) < 0) return;
		const st = stage();
		if (!st) return;
		const b = {el: activeElement(), drawing: st.renderRequested === true};
		before = b;
		// Lo que esta pulsación mande pintar se distingue de lo que ya se iba a pintar.
		st.renderRequested = false;
		setTimeout(() => settle(b), 0);
	}, true);
	window.addEventListener('keydown', (e) => {
		const b = before;
		before = null;
		const st = stage();
		if (!b || !st || ARROWS.indexOf(e.keyCode) < 0) return;
		const moves = st.renderRequested === true || activeElement() !== b.el;
		settle(b);
		if (moves) moved();
	});
};
