// FluxerPlayer: Fluxer Quiz (modo Gaming): el reto de hoy, la partida libre y
// la clasificación, todo en el Hub. La tele enseña todo lo que tienen las
// preguntas (FEATURES): de 2 a 4 respuestas, detalle, fotos, imágenes en las
// respuestas, sonido y la imagen que se va descubriendo.
import {activeOwner, appRequest} from './fluxerHub.js';
import {quizOfferedTo} from './fluxerQuizOffer.js';
import {gamingEnabled} from './fluxerGaming.js';
import {recentDays} from './fluxerQuizChart.js';

const FEATURES = ['answers2', 'answers3', 'reveal', 'detail', 'photos', 'answer_images', 'audio'];

export const quizOffered = () => gamingEnabled() && quizOfferedTo(activeOwner());

const num = (v) => (typeof v === 'number' ? v : Number.parseInt(v, 10) || 0);
const obj = (v) => (v && typeof v === 'object' ? v : {});

/** Lanza un error con `message` (el del Hub, si lo da) si no se puede. */
const send = async (method, path, body) => {
	let out;
	try {
		out = await appRequest(`quiz${path}`, {method, body, rethrow: true, headers: {'X-Fluxer-Quiz': FEATURES.join(',')}});
	} catch (e) {
		const error = new Error((e && e.data && e.data.message) || '');
		error.hub = true;
		throw error;
	}
	if (!out) {
		const error = new Error('');
		error.hub = true;
		throw error;
	}
	return out;
};

export const toGame = (j) => ({
	id: num(j.id), daily: j.mode === 'daily', total: num(j.total), answered: num(j.answered), correct: num(j.correct),
	score: num(j.score), streak: num(j.streak), bestStreak: num(j.best_streak), perfectBonus: num(j.perfect_bonus), finished: j.finished === true
});

const toQuestion = (j) => ({
	id: num(j.id), number: num(j.number), total: num(j.total), text: String(j.text || ''), detail: j.detail || '', imageUrl: j.image_url || '',
	category: j.category || '', answers: (Array.isArray(j.answers) ? j.answers : []).map(String), seconds: num(j.seconds), leftMs: num(j.left_ms),
	photos: (Array.isArray(j.photos) ? j.photos : []).filter((u) => typeof u === 'string' && u).slice(0, 2),
	answerImages: (Array.isArray(j.answer_images) ? j.answer_images : []).map((u) => (typeof u === 'string' && u ? u : '')),
	audioUrl: typeof j.audio_url === 'string' ? j.audio_url : '', reveal: j.reveal === 'pixels' || j.reveal === 'tiles' ? j.reveal : ''
});

const toRewards = (v) => (Array.isArray(v) ? v : []).map((r) => ({name: String(obj(r).name || ''), avatar: obj(r).type === 'avatar', imageUrl: obj(r).image_url || ''}));

const counts = (v) => {
	const out = {};
	Object.entries(obj(v)).forEach(([k, n]) => {
		out[num(k)] = num(n);
	});
	return out;
};

export const quizHome = async () => {
	const j = await send('GET', '', undefined);
	const daily = j.daily ? obj(j.daily) : null;
	const free = j.free ? obj(j.free) : null;
	const profile = obj(j.profile);
	return {
		name: profile.name || '', public: profile.public === true,
		daily: daily && {
			total: num(daily.total), status: daily.status === 'playing' || daily.status === 'done' ? daily.status : 'new',
			game: daily.game ? toGame(obj(daily.game)) : null, update: daily.update === true
		},
		free: free && {
			questions: num(free.questions), min: num(free.min_questions), total: num(free.total), byDifficulty: counts(free.by_difficulty),
			categories: (Array.isArray(free.categories) ? free.categories : []).map((c) => ({id: num(c.id), name: String(c.name), total: num(c.total), byDifficulty: counts(c.by_difficulty)}))
		}
	};
};

/** Si con esa categoría (o todas, null) y dificultad (o cualquiera, null) hay bastantes. */
export const canPlayFree = (free, category, difficulty) => {
	if (!free) return false;
	const from = category || free;
	const n = difficulty ? from.byDifficulty[difficulty] || 0 : from.total;
	return n >= free.min;
};

const start = async (body) => toGame(obj((await send('POST', '/games', body)).game));
export const startDaily = () => start({mode: 'daily'});
export const startFree = (category, difficulty, questions) =>
	start({mode: 'free', category_id: category || null, difficulty: difficulty || null, ...(questions ? {questions} : {})});

/** Una partida del Hub como la juega FluxerQuizPlay.jsx (igual que la mezclada de fluxerLibraryQuiz.js). */
export const hubQuizSource = (first) => {
	let game = first;
	return {
		game: () => game,
		next: async () => {
			const r = await nextQuestion(game.id);
			game = r.game;
			return r;
		},
		answer: async (question, choice, ms) => {
			const r = await answerQuestion(game.id, question.id, choice, ms);
			game = r.game;
			return r;
		},
		replace: () => false
	};
};

export const nextQuestion = async (game) => {
	const j = await send('POST', `/games/${game}/next`, {});
	return {game: toGame(obj(j.game)), question: j.question ? toQuestion(obj(j.question)) : null, rewards: toRewards(j.rewards)};
};

export const answerQuestion = async (game, question, choice, ms) => {
	const j = await send('POST', `/games/${game}/answer`, {question_id: question, choice, ms: Math.max(0, Math.round(ms))});
	return {
		game: toGame(obj(j.game)), rewards: toRewards(j.rewards),
		result: {correct: j.correct === true, rightChoice: j.correct_choice == null ? -1 : num(j.correct_choice), points: num(j.points), explanation: j.explanation || ''}
	};
};

const toRank = (r) => ({position: num(r.position), name: String(r.name || ''), avatarUrl: r.avatar_url || '', title: r.title || '', score: num(r.score), correct: num(r.correct), me: r.me === true});

export const quizRanking = async (period) => {
	const j = await send('GET', `/ranking?period=${period}`, undefined);
	return {rows: (Array.isArray(j.rows) ? j.rows : []).map((r) => toRank(obj(r))), me: j.me ? toRank(obj(j.me)) : null};
};

/** El nombre de la clasificación; null para no salir. Lanza el error del Hub (nombre cogido…). */
export const saveQuizName = (name) => send('PUT', '/profile', {name: name || null, public: Boolean(name)});

export const quizStats = async () => {
	const j = await send('GET', '/stats', undefined);
	return {
		games: num(j.games), daily: num(j.daily), perfect: num(j.perfect), bestScore: num(j.best_score), answered: num(j.answered),
		correct: num(j.correct), bestStreak: num(j.best_streak), averageMs: num(j.avg_ms),
		recent: recentDays(j.recent),
		categories: (Array.isArray(j.categories) ? j.categories : []).map((c) => ({name: String(obj(c).name || ''), answered: num(obj(c).answered), correct: num(obj(c).correct)}))
	};
};
