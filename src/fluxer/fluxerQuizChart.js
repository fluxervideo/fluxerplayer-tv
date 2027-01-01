// FluxerPlayer: cuentas del gráfico de «Mis estadísticas» de Fluxer Quiz. Sin red.

const num = (v) => (typeof v === 'number' ? v : Number.parseInt(v, 10) || 0);
const pad = (n) => (n < 10 ? `0${n}` : String(n));

/** El reto diario de los últimos días, hasta hoy (el del Hub), con los que no jugó. Null si no hay nada que enseñar. */
export const recentDays = (raw) => {
	const today = /^(\d{4})-(\d\d)-(\d\d)/.exec(String((raw && raw.today) || ''));
	const scores = raw && Array.isArray(raw.scores) ? raw.scores : [];
	if (!today || !scores.length) return null;
	const byDate = {};
	scores.forEach((d) => d && (byDate[String(d.date).slice(0, 10)] = d));
	const out = [];
	for (let i = num(raw.days) - 1; i >= 0; i--) {
		const date = new Date(Date.UTC(Number(today[1]), Number(today[2]) - 1, Number(today[3]) - i));
		const d = byDate[`${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`];
		out.push({day: date.getUTCDate(), month: date.getUTCMonth() + 1, played: !!d, score: num(d && d.score), correct: num(d && d.correct), total: num(d && d.total)});
	}
	return out;
};

/** Cada cuánto va una línea: 1, 2 o 5 seguido de ceros, y como mucho cuatro líneas. */
export const chartStep = (best) => {
	const top = best * 1.1;
	for (let zeros = 10; ; zeros *= 10) {
		for (const n of [1, 2, 5]) if (n * zeros * 4 >= top) return n * zeros;
	}
};

/** El día al que se va desde `from`: se salta los que no jugó, menos hoy. */
export const nextDay = (days, from, step) => {
	for (let i = from + step; i >= 0 && i < days.length; i += step) if (days[i].played || i === days.length - 1) return i;
	return from;
};
