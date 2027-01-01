// FluxerPlayer: las cuentas de una reproducción: si se paró a cargar, cuánto y con qué precarga. Sin reloj ni
// reproductor propios. Como en Android (fluxer_playback_log.dart). Todo en milisegundos.

const MAX_SAMPLES = 480;
const MAX_STALLS = 200;
const MIN_STALL = 500;
// Tras un salto, lo que tarde en cargar no es un corte.
const SEEK_GRACE = 2000;

const sec = (ms) => Math.floor(ms / 1000);

export const createMeter = () => {
	let elapsed = 0;
	let waiting = 0;
	let watched = 0;
	let paused = 0;
	let stalled = 0;
	let startedAt = null;
	let last = null;
	let stallFrom = null;
	let seekAt = 0;
	let seekLoading = false;
	let count = 0;
	let window = 0;
	let every = 30;
	let samples = [];
	const stalls = [];

	const endStall = (at) => {
		const from = stallFrom;
		stallFrom = null;
		if (from === null || at - from < MIN_STALL) return;
		count++;
		stalled += at - from;
		if (stalls.length < MAX_STALLS) stalls.push([sec(from), Math.round(at - from)]);
	};
	return {
		started: () => startedAt !== null,
		/** Si hay algo que contar: visto un minuto, o si algo fue mal. */
		worthSending: () => watched >= 60000 || (startedAt !== null ? count > 0 : waiting >= 10000),
		/** `m`: {position, duration, ahead (o null), speed, paused, buffering, starting}. */
		tick: (step, m) => {
			const was = last;
			last = m.position;
			elapsed += step;
			// La app ha estado dormida: ese rato no se sabe.
			if (step > 5000) {
				stallFrom = null;
				window = 0;
				return;
			}
			const playing = !m.paused && !m.buffering && !m.starting;
			if (startedAt === null) {
				if (m.starting || m.buffering) waiting += step;
				const moved = was === null ? 0 : m.position - was;
				if (playing && moved > 0 && moved <= 2000) startedAt = elapsed;
				return;
			}
			const moved = m.position - was;
			if (moved > step * (m.speed || 1) + 1500 || moved < -1000) {
				seekAt = elapsed;
				seekLoading = true;
				stallFrom = null;
			}
			if (m.starting) {
				seekAt = elapsed;
				seekLoading = true;
			}
			if (!m.buffering && !m.starting && seekLoading && elapsed - seekAt >= SEEK_GRACE) seekLoading = false;
			const atEnd = m.duration > 0 && m.duration - m.position < 2000;
			if (m.buffering && !m.paused && !seekLoading && !atEnd) {
				if (stallFrom === null) stallFrom = elapsed - step;
			} else if (m.starting || m.paused) stallFrom = null;
			else endStall(elapsed - step);
			if (m.paused) {
				paused += step;
				return;
			}
			if (playing) watched += step;
			window += step;
			if (window < every * 1000) return;
			window = 0;
			// La tele no dice a qué velocidad le llega.
			samples.push([sec(elapsed), null, m.ahead === null ? null : Math.floor(m.ahead / 1000)]);
			if (samples.length >= MAX_SAMPLES) {
				samples = samples.filter((_, i) => i % 2);
				every *= 2;
			}
		},
		/** Lo medido hasta ahora. Si se quedó cargando y se salió, esa parada cuenta. */
		result: () => {
			const open = stallFrom === null ? 0 : elapsed - stallFrom;
			const counts = open >= MIN_STALL;
			return {
				...(startedAt === null ? {} : {start_ms: Math.round(startedAt)}),
				watched_s: sec(watched),
				paused_s: sec(paused),
				stall_count: count + (counts ? 1 : 0),
				stall_ms: Math.round(stalled + (counts ? open : 0)),
				stalls: counts && stalls.length < MAX_STALLS ? stalls.concat([[sec(stallFrom), Math.round(open)]]) : stalls.slice(),
				samples: samples.slice()
			};
		}
	};
};
