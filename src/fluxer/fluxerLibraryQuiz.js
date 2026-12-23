// FluxerPlayer: las preguntas de Fluxer Quiz que se hacen aquí, en la app, para
// mezclar en la partida libre con las del Hub. Salen de las fichas del servidor:
// la sintonía de una serie, carteles (año, director, reparto), portadas
// tapadas, escenas, sinopsis y la serie que más ha visto. El Hub no se entera:
// no suman en la clasificación ni en las estadísticas. Lo mismo que la app de
// Android (fluxer_library_quiz.dart); sin \p{…} ni lookbehind en las
// expresiones, que las teles viejas no los entienden.
import {api, getApiKey, getServerType, getServerUrl, getTokenParam} from '../services/jellyfinApi.js';
import {getImageUrl} from '../utils/helpers.js';
import {hubQuizSource, startFree} from './fluxerQuiz.js';
import {fs} from './fluxerStrings.js';

const ANSWERS = 4;
const SECONDS = 20;
const KINDS = ['theme', 'image', 'pixels', 'tiles', 'episode', 'synopsis', 'year', 'started', 'director', 'cast', 'absent', 'first', 'common', 'character', 'fact', 'mine'];

const shuffle = (list) => {
	const out = list.slice();
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		const t = out[i];
		out[i] = out[j];
		out[j] = t;
	}
	return out;
};
const coin = () => Math.random() < 0.5;
const items = (res) => (res && Array.isArray(res.Items) ? res.Items : []);

// En nuestro alfabeto: lo escrito en japonés, coreano, ruso… no se pregunta.
const readable = (text) => !/[^\u0000-\u024F\u0300-\u036F\u1E00-\u1EFF\u2000-\u214F]/.test(text);

/** Para comparar: sin mayúsculas, tildes ni signos. */
const plain = (text) => {
	const from = 'áàäâãåéèëêíìïîóòöôõúùüûñç';
	const to = 'aaaaaaeeeeiiiiooooouuuunc';
	return String(text || '').toLowerCase().split('').map((c) => (from.indexOf(c) >= 0 ? to[from.indexOf(c)] : c)).join('')
		.replace(/[^a-z0-9\u00C0-\u024F]+/g, ' ').trim();
};

const tmdbOf = (ids) => {
	if (!ids || typeof ids !== 'object') return null;
	const k = Object.keys(ids).find((key) => key.toLowerCase() === 'tmdb' && String(ids[key] || ''));
	return k ? String(ids[k]) : null;
};

const toTitle = (j) => {
	const year = j.ProductionYear || Number.parseInt(String(j.PremiereDate || '').split('-')[0], 10) || null;
	const name = String(j.Name || '').trim();
	const tmdb = tmdbOf(j.ProviderIds);
	return {
		id: String(j.Id), name, year, minutes: Math.floor((j.RunTimeTicks || 0) / 600000000), tmdb,
		genres: new Set((j.Genres || []).map(String)),
		poster: (j.ImageTags && j.ImageTags.Primary) || null,
		backdrop: (j.BackdropImageTags || [])[0] || null,
		directors: [], cast: [], faces: [], roles: [], overview: '', episode: null,
		key: tmdb || `${name.toLowerCase()}·${year}`
	};
};

// El nombre del personaje, sin «(voz)» y similares; null si no sirve.
const roleOf = (role) => {
	const text = String(role || '').replace(/\([^)]*\)/g, '').trim();
	if (text.length < 2 || text.length > 40 || !readable(text) || /[/,;]/.test(text)) return null;
	return /^(self|himself|herself|él mismo|ella misma|narrador|narrator)\b/i.test(text) ? null : text;
};

const readPeople = (t, all) => {
	const people = (Array.isArray(all) ? all : []).filter((p) => p && readable(String(p.Name || '')));
	const of = (type) => people.filter((p) => p.Type === type && p.Name).map((p) => String(p.Name));
	t.directors = of('Director');
	t.cast = of('Actor');
	t.faces = people.filter((p) => p.Type === 'Actor' && p.Name && p.Id && p.PrimaryImageTag)
		.map((p) => ({name: String(p.Name), id: String(p.Id), tag: p.PrimaryImageTag, role: roleOf(p.Role)}));
	t.roles = people.filter((p) => p.Type === 'Actor').map((p) => roleOf(p.Role)).filter(Boolean);
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// La sinopsis, recortada y sin decir el título.
const synopsisOf = (t) => {
	let text = t.overview.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
	[t.name, t.name.split(/[:(]/)[0].trim()].forEach((title) => {
		if (title.length > 2) text = text.replace(new RegExp(`(^|[^A-Za-z0-9\\u00C0-\\u024F])${escape(title)}(?![A-Za-z0-9\\u00C0-\\u024F])`, 'gi'), '$1…');
	});
	if (text.length < 80 || !readable(text)) return null;
	if (text.length <= 260) return text;
	const cut = text.slice(0, 260);
	return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
};

/** Hace las preguntas con lo leído del servidor. */
const maker = ({movies, series, shows, watched, poster, backdrop, episode, face}) => {
	const used = new Set();
	const about = (t) => [t.year == null ? t.name : `${t.name} (${t.year})`].concat(t.directors.length ? [fs.quizDirectedBy(t.directors.slice(0, 2).join(', '))] : []).join(' · ');

	const pick = (from, ask) => {
		const left = shuffle(from.filter((t) => !used.has(t.key))).slice(0, 10);
		for (const t of left) {
			const q = ask(t);
			if (!q) continue;
			used.add(t.key);
			return q;
		}
		return null;
	};

	// Las demás, primero las que se le parecen: mismos géneros y misma época.
	const others = (t, from, level) => {
		const alike = (o) => {
			const all = new Set([...o.genres, ...t.genres]).size;
			const both = [...o.genres].filter((g) => t.genres.has(g)).length;
			const years = o.year == null || t.year == null ? 15 : Math.abs(o.year - t.year);
			return (all === 0 ? 0 : both / all) - Math.min(years, 40) / 25;
		};
		const list = shuffle(from.filter((o) => o.key !== t.key)).sort((a, b) => alike(b) - alike(a));
		const near = [20, 10, 5][level - 1];
		return shuffle(list.slice(0, near)).concat(list.slice(near));
	};

	const build = (t, text, right, wrong, extra, sorted = false) => {
		const seen = new Set([plain(right)]);
		const answers = [right];
		for (const w of wrong) {
			if (answers.length >= ANSWERS) break;
			const p = plain(w);
			if (!p || seen.has(p)) continue;
			seen.add(p);
			answers.push(w);
		}
		if (answers.length < ANSWERS) return null;
		const final = sorted ? answers.slice().sort() : shuffle(answers);
		return {text, answers: final, right: final.indexOf(right), explanation: about(t), ...extra};
	};

	const named = (t, from, level, text, extra) => build(t, text, t.name, others(t, from, level).map((o) => o.name), extra);

	const person = (t, text, right, of, level) => {
		const own = new Set(t.directors.concat(t.cast).map(plain));
		const wrong = [];
		others(t, movies, level).forEach((o) => wrong.push(...shuffle(of(o)).slice(0, 1)));
		return build(t, text, right, wrong.filter((n) => !own.has(plain(n))), {image_url: poster(t)});
	};

	const first = (t, level) => {
		const gap = [8, 4, 2][level - 1];
		const later = others(t, movies, level).find((o) => o.year != null && o.poster && o.year >= t.year + gap && plain(o.name) !== plain(t.name));
		if (!later) return null;
		const both = shuffle([t, later]);
		return {
			text: fs.quizAskFirst, answers: both.map((o) => o.name), answer_images: both.map(poster),
			right: both.indexOf(t), explanation: `${t.name} (${t.year}) · ${later.name} (${later.year})`
		};
	};

	const otherRoles = (t, role) => {
		const right = plain(role);
		return t.roles.filter((r) => plain(r).indexOf(right) < 0 && right.indexOf(plain(r)) < 0).slice(0, 8);
	};

	const fact = (level) => {
		const yes = coin();
		const ask = (t, text, {also, other} = {}) => ({
			text, answers: [fs.quizYes, fs.quizNo], right: yes ? 0 : 1,
			explanation: [about(t)].concat(also ? [also] : []).join(' · '),
			...(other ? {photos: [poster(t), poster(other)]} : {image_url: poster(t)})
		});
		const someone = (t, of) => {
			if (yes) return shuffle(of(t))[0] || null;
			const own = new Set(t.directors.concat(t.cast).map(plain));
			const pool = [];
			others(t, movies, level).forEach((o) => pool.push(...shuffle(of(o)).slice(0, 1)));
			return pool.find((n) => !own.has(plain(n))) || null;
		};
		// Años redondos, y lejos del suyo: de un país a otro baila.
		const limit = (t) => {
			const gap = [7, 4, 2][level - 1];
			const y = yes ? Math.ceil((t.year + gap) / 5) * 5 : Math.floor((t.year - gap) / 5) * 5;
			return y > new Date().getFullYear() ? null : y;
		};
		const films = movies.filter((t) => t.poster);
		const asks = shuffle([
			() => pick(films.filter((t) => t.directors.length === 1), (t) => {
				const who = someone(t, (o) => o.directors);
				return who && ask(t, fs.quizFactDirected(who, t.name));
			}),
			() => pick(films.filter((t) => t.cast.length >= 3), (t) => {
				const who = someone(t, (o) => o.cast.slice(0, 3));
				return who && ask(t, fs.quizFactAppears(who, t.name), {also: yes ? null : fs.quizNotIn(who)});
			}),
			() => pick(films.filter((t) => t.faces.length), (t) => {
				const who = shuffle(t.faces.slice(0, 5).filter((f) => f.role))[0];
				const role = !who ? null : yes ? who.role : shuffle(otherRoles(t, who.role))[0];
				return role ? {...ask(t, fs.quizFactPlays(who.name, role, t.name)), explanation: fs.quizPlays(who.name, who.role, t.name)} : null;
			}),
			() => pick(films.filter((t) => t.minutes > 60), (t) => {
				const gap = [20, 12, 6][level - 1];
				const limits = [90, 120, 150, 180].filter((l) => (yes ? t.minutes >= l + gap : t.minutes <= l - gap));
				const l = yes ? limits[limits.length - 1] : limits[0];
				return l ? ask(t, fs.quizFactLasts(t.name, l), {also: fs.quizLasts(t.minutes)}) : null;
			}),
			() => pick(films.filter((t) => t.minutes > 60), (t) => {
				const gap = [30, 20, 10][level - 1];
				const o = others(t, movies, level).find((x) => x.poster && x.minutes > 60 && (yes ? t.minutes >= x.minutes + gap : t.minutes <= x.minutes - gap));
				return o ? {...ask(t, fs.quizFactLonger(t.name, o.name), {other: o}), explanation: `${t.name}: ${fs.quizLasts(t.minutes)} · ${o.name}: ${fs.quizLasts(o.minutes)}`} : null;
			}),
			() => pick(films.filter((t) => t.year != null), (t) => {
				const y = limit(t);
				return y ? ask(t, fs.quizFactBefore(t.name, y)) : null;
			}),
			() => pick(shows.filter((t) => t.year != null && t.poster), (t) => {
				const y = limit(t);
				return y ? ask(t, fs.quizFactStarted(t.name, y)) : null;
			})
		]);
		for (const a of asks) {
			const q = a();
			if (q) return q;
		}
		return null;
	};

	const common = (t, level) => {
		const two = shuffle(t.faces.slice(0, 4)).slice(0, 2);
		const names = new Set(two.map((f) => plain(f.name)));
		if (names.size < 2) return null;
		const shared = (o) => o.cast.map(plain).filter((n) => names.has(n)).length;
		const rest = others(t, movies, level).filter((o) => shared(o) < 2 && plain(o.name) !== plain(t.name));
		const q = build(t, fs.quizAskCommon, t.name, rest.filter((o) => shared(o) === 1).concat(rest.filter((o) => shared(o) === 0)).map((o) => o.name),
			{photos: two.map((f) => face(f.id, f.tag))});
		return q && {...q, explanation: fs.quizBothIn(two[0].name, two[1].name, t.name)};
	};

	const character = (t) => {
		const who = shuffle(t.faces.slice(0, 5).filter((f) => f.role))[0];
		if (!who) return null;
		const q = build(t, fs.quizAskCharacter(t.name), who.role, shuffle(otherRoles(t, who.role)), {photos: [face(who.id, who.tag)]});
		return q && {...q, explanation: fs.quizPlays(who.name, who.role, t.name)};
	};

	const absent = (t, level) => {
		const cast = new Set(t.cast.map(plain));
		const inside = shuffle(t.faces.slice(0, 6)).slice(0, 3);
		let outside = null;
		for (const o of others(t, movies, level)) {
			outside = o.faces.slice(0, 4).find((f) => !cast.has(plain(f.name)));
			if (outside) break;
		}
		if (!outside) return null;
		const photos = {};
		[outside].concat(inside).forEach((f) => {
			photos[f.name] = face(f.id, f.tag);
		});
		const q = build(t, fs.quizAskAbsent(t.name), outside.name, inside.map((f) => f.name), t.poster ? {image_url: poster(t)} : {});
		return q && {...q, answer_images: q.answers.map((a) => photos[a] || '')};
	};

	// Cuanto más difícil, más juntos los años; nunca seguidos.
	const year = (t, level, text) => {
		const gap = [8, 4, 2][level - 1];
		const now = new Date().getFullYear();
		const below = Math.floor(Math.random() * ANSWERS);
		const jitter = () => (gap > 1 ? Math.floor(Math.random() * Math.floor(gap / 2)) : 0);
		let years = [];
		for (let i = 1; i <= below; i++) years.push(t.year - i * gap - jitter());
		for (let i = 1; i < ANSWERS; i++) years.push(t.year + i * gap + jitter());
		years = years.filter((y) => y <= now).slice(0, ANSWERS - 1);
		for (let y = t.year - (below + 1) * gap; years.length < ANSWERS - 1; y -= gap) years.push(y);
		return build(t, text, String(t.year), years.map(String), {image_url: poster(t)}, true);
	};

	// La serie que más horas ha visto, con otras tres. Solo si va claramente por delante.
	const mine = () => {
		if (watched.length < ANSWERS || used.has('mine')) return null;
		used.add('mine');
		const [top, second] = watched;
		if (top.hours < second.hours * 1.15 || top.hours - second.hours < 1) return null;
		const rest = shuffle(watched.slice(1, 7));
		const answers = shuffle([top.name].concat(rest.slice(0, ANSWERS - 1).map((w) => w.name)));
		if (new Set(answers.map(plain)).size < ANSWERS) return null;
		return {text: fs.quizAskMine, answers, right: answers.indexOf(top.name), explanation: fs.quizMineHours(top.name, Math.round(top.hours))};
	};

	const question = (kind, level) => {
		const all = {};
		series.concat(shows).forEach((o) => {
			all[o.key] = o;
		});
		const q = {
			theme: () => pick(series, (t) => named(t, Object.values(all), level, fs.quizAskTheme, {sound: t.id})),
			image: () => pick(movies.filter((t) => t.backdrop), (t) => named(t, movies, level, fs.quizAskImage, {image_url: backdrop(t)})),
			pixels: () => pick(movies.filter((t) => t.poster), (t) => named(t, movies, level, fs.quizAskCover, {image_url: poster(t), reveal: 'pixels'})),
			tiles: () => pick(movies.filter((t) => t.poster), (t) => named(t, movies, level, fs.quizAskCover, {image_url: poster(t), reveal: 'tiles'})),
			episode: () => pick(shows.filter((t) => t.episode), (t) => named(t, shows, level, fs.quizAskEpisode, {image_url: episode(t)})),
			synopsis: () => pick(movies.filter((t) => synopsisOf(t)), (t) => named(t, movies, level, fs.quizAskSynopsis, {detail: synopsisOf(t)})),
			mine,
			fact: () => fact(level),
			first: () => pick(movies.filter((t) => t.year != null && t.poster), (t) => first(t, level)),
			common: () => pick(movies.filter((t) => t.faces.length >= 2), (t) => common(t, level)),
			character: () => pick(movies.filter((t) => t.faces.length && t.roles.length >= ANSWERS), character),
			absent: () => pick(movies.filter((t) => t.faces.length >= 3), (t) => absent(t, level)),
			year: () => pick(movies.filter((t) => t.year != null && t.poster), (t) => year(t, level, fs.quizAskYear)),
			started: () => pick(shows.filter((t) => t.year != null && t.poster), (t) => year(t, level, fs.quizAskStarted)),
			director: () => pick(movies.filter((t) => t.directors.length === 1 && t.poster), (t) => person(t, fs.quizAskDirector, t.directors[0], (o) => o.directors, level)),
			cast: () => pick(movies.filter((t) => t.cast.length >= 3 && t.poster), (t) => person(t, fs.quizAskCast, t.cast[Math.floor(Math.random() * 3)], (o) => o.cast.slice(0, 3), level))
		}[kind]();
		return q && {...q, kind};
	};

	/** Como mucho `count`, de fácil a difícil si no se pide una dificultad. */
	return (count, difficulty) => {
		const out = [];
		// Las de sí o no, el doble: hay muchas distintas.
		const kinds = shuffle(KINDS.concat(['fact']));
		for (let i = 0; out.length < count && i < count * kinds.length; i++) {
			const level = difficulty || 1 + Math.floor((out.length * 3) / count);
			const q = question(kinds[i % kinds.length], level);
			if (q) out.push({...q, difficulty: level});
		}
		return out;
	};
};

// Las horas que ha visto de las series que más ha visto.
const readWatched = async () => {
	const HOUR = 36000000000;
	const ticks = (j) => j.RunTimeTicks || 0;
	const all = items(await api.getItems({IncludeItemTypes: 'Series', Recursive: true, Fields: 'RecursiveItemCount', EnableImageTypes: '', EnableTotalRecordCount: false, EnableUserData: true}));
	const about = (j) => {
		const total = j.RecursiveItemCount || 0;
		const left = j.UserData && j.UserData.UnplayedItemCount;
		return left == null ? 0 : (total - left) * (ticks(j) === 0 ? 0.6 : ticks(j) / HOUR);
	};
	const top = all.filter((j) => about(j) > 0).sort((a, b) => about(b) - about(a)).slice(0, 8);
	const out = await Promise.all(top.map((j) => api.getItems({
		ParentId: j.Id, IncludeItemTypes: 'Episode', Recursive: true, Filters: 'IsPlayed', EnableImageTypes: '', EnableTotalRecordCount: false, EnableUserData: false
	}).then((r) => ({name: String(j.Name), hours: items(r).reduce((sum, e) => sum + ticks(e), 0) / HOUR})).catch(() => null)));
	return out.filter((w) => w && w.hours > 0 && readable(w.name)).sort((a, b) => b.hours - a.hours);
};

const timeout = (promise, ms, fallback) => Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(fallback), ms))]);

/** La dirección de la sintonía de la serie `id`, o null. */
export const themeSongUrl = async (id) => {
	const res = await api.getThemeSongs(id).catch(() => null);
	const song = items(res)[0];
	if (!song) return null;
	const type = getServerType();
	if (type === 'plex') return null;
	return `${getServerUrl()}/Audio/${encodeURIComponent(song.Id)}/stream?static=true&audioCodec=mp3&audioBitrate=128000&${getTokenParam(type)}=${encodeURIComponent(getApiKey())}`;
};

/** `count` preguntas (y alguna de más), o [] si con lo del servidor no se puede. */
const makeLibraryQuestions = async (count, difficulty) => {
	const titles = async (type, limit, theme) => {
		const res = await api.getItems({
			IncludeItemTypes: type, Recursive: true, SortBy: 'Random', Limit: limit, ...(theme ? {HasThemeSong: true} : {}), CollapseBoxSetItems: false,
			Fields: 'Genres,ProviderIds,ProductionYear,PremiereDate', EnableImageTypes: 'Primary,Backdrop', ImageTypeLimit: 1, EnableTotalRecordCount: false, EnableUserData: false
		});
		const seen = new Set();
		return items(res).map(toTitle).filter((t) => t.name && readable(t.name) && !seen.has(t.key) && seen.add(t.key));
	};
	const [all, series, shows] = await Promise.all([titles('Movie', 140), titles('Series', 60, true), titles('Series', 60)]);
	let movies = all.slice(0, 120);
	if (movies.length) {
		const people = await api.getItems({Ids: movies.map((t) => t.id).join(','), Fields: 'People,Overview', EnableTotalRecordCount: false, EnableUserData: false});
		const byId = {};
		items(people).forEach((j) => {
			byId[String(j.Id)] = j;
		});
		movies.forEach((t) => {
			readPeople(t, (byId[t.id] || {}).People);
			t.overview = String((byId[t.id] || {}).Overview || '');
		});
	}
	// Las más conocidas: casi siempre, las que tienen a más gente con foto.
	movies = movies.sort((a, b) => b.faces.length - a.faces.length).slice(0, 70);
	await Promise.all(shows.slice(0, 8).map((t) => api.getItems({
		ParentId: t.id, IncludeItemTypes: 'Episode', Recursive: true, SortBy: 'Random', Limit: 3, EnableTotalRecordCount: false, EnableUserData: false
	}).then((r) => items(r).forEach((j) => {
		if (j.ImageTags && j.ImageTags.Primary) t.episode = {id: String(j.Id), tag: j.ImageTags.Primary};
	})).catch(() => {})));
	const watched = await timeout(readWatched().catch(() => []), 6000, []);
	const base = getServerUrl();
	const make = maker({
		movies, series, shows, watched,
		poster: (t) => getImageUrl(base, t.id, 'Primary', {maxHeight: 720, tag: t.poster}),
		backdrop: (t) => getImageUrl(base, t.id, 'Backdrop', {maxWidth: 960, tag: t.backdrop}),
		episode: (t) => getImageUrl(base, t.episode.id, 'Primary', {maxWidth: 960, tag: t.episode.tag}),
		face: (id, tag) => getImageUrl(base, id, 'Primary', {maxHeight: 480, tag})
	});
	// Unas de más, por si alguna sintonía o imagen no carga.
	return make(count + 4, difficulty);
};

const toPlayable = (q, i, total) => ({
	id: i, number: i + 1, total, text: q.text, detail: q.detail || '', imageUrl: q.image_url || '', category: '',
	answers: q.answers, seconds: SECONDS, leftMs: SECONDS * 1000, photos: q.photos || [], answerImages: q.answer_images || [],
	audioUrl: '', sound: q.sound || '', reveal: q.reveal || '', difficulty: q.difficulty, own: true
});

/** Las preguntas de la app en una partida, con la cuenta como la lleva el Hub. */
const librarySource = (all, count) => {
	const questions = all.slice(0, count);
	const spare = all.slice(count);
	let answered = 0;
	let correct = 0;
	let score = 0;
	let streak = 0;
	let best = 0;
	const finished = () => answered >= questions.length;
	const game = () => ({id: 0, daily: false, total: questions.length, answered, correct, score, streak, bestStreak: best, perfectBonus: 0, finished: finished()});
	return {
		game,
		/** Se queda con `n`, repartidas: van de fácil a difícil. */
		keep: (n) => {
			if (n >= questions.length) return;
			const chosen = new Set();
			for (let i = 0; i < n; i++) chosen.add(Math.floor((i * questions.length) / n));
			const copy = questions.splice(0);
			copy.forEach((q, i) => (chosen.has(i) ? questions : spare).push(q));
		},
		next: async () => ({game: game(), question: finished() ? null : toPlayable(questions[answered], answered, questions.length), rewards: []}),
		replace: () => {
			if (finished()) return false;
			if (spare.length) questions[answered] = {...spare.pop(), difficulty: questions[answered].difficulty};
			else questions.splice(answered, 1);
			return true;
		},
		answer: async (question, choice, ms) => {
			const q = questions[answered];
			const right = choice === q.right;
			let points = 0;
			streak = right ? streak + 1 : 0;
			if (right) {
				const speed = 1 - Math.max(0, Math.min(1, ms / (SECONDS * 1000)));
				points = Math.round((100 + 100 * speed) * [1, 1.25, 1.5][(q.difficulty || 1) - 1]) + Math.min(100, 10 * (streak - 1));
				// Entre dos se acierta con más facilidad.
				if (q.answers.length === 2) points = Math.round(points / 2);
				correct++;
			}
			best = Math.max(best, streak);
			score += points;
			answered++;
			return {game: game(), rewards: [], result: {correct: right, rightChoice: q.right, points, explanation: q.explanation || ''}};
		}
	};
};

/**
 * La partida libre de todas las categorías: las del Hub con las de la app
 * mezcladas (entre el 20 % y el 80 % del Hub). Si con las del servidor no se
 * puede, solo las del Hub. Lanza el error del Hub si no se puede empezar.
 */
export const startMixed = async (count, difficulty) => {
	const own = await timeout(makeLibraryQuestions(count, difficulty).catch(() => []), 15000, []);
	if (!own.length) return hubQuizSource(await startFree(null, difficulty));
	const library = librarySource(own, count);
	const least = Math.ceil(count * 0.2);
	const most = Math.floor(count * 0.8);
	const share = least + Math.floor(Math.random() * Math.max(1, most - least + 1));
	const hubGame = await startFree(null, difficulty, Math.max(share, count - library.game().total));
	const hub = hubQuizSource(hubGame);
	const given = hubGame.total;
	library.keep(Math.max(count - given, Math.ceil(given / 4)));
	return mixedSource(hub, library);
};

const mixedSource = (hub, library) => {
	let hubGame = hub.game();
	let streak = 0;
	let best = 0;
	// De quién es cada pregunta que queda: true, del Hub.
	let turns = shuffle(Array.from({length: hubGame.total}, () => true).concat(Array.from({length: library.game().total}, () => false)));
	const game = () => {
		const own = library.game();
		// El Hub da puntos por no fallar ninguna de las suyas; aquí, de ninguna.
		const perfect = hubGame.perfectBonus > 0 && own.correct === own.answered;
		return {
			id: hubGame.id, daily: false, total: hubGame.total + own.total, answered: hubGame.answered + own.answered, correct: hubGame.correct + own.correct,
			score: hubGame.score + own.score - (perfect ? 0 : hubGame.perfectBonus), streak, bestStreak: best, finished: !turns.length, perfectBonus: perfect ? hubGame.perfectBonus : 0
		};
	};
	// Sin Hub a media partida: se sigue con las de la biblioteca, si quedan.
	const dropHub = () => {
		if (turns.indexOf(false) < 0) return false;
		turns = turns.filter((t) => !t);
		hubGame = {...hubGame, total: hubGame.answered, finished: true, perfectBonus: 0};
		return true;
	};
	return {
		game,
		next: async () => {
			while (turns.length) {
				let r;
				try {
					r = await (turns[0] ? hub : library).next();
				} catch (e) {
					if (!turns[0] || !dropHub()) throw e;
					continue;
				}
				if (turns[0]) hubGame = r.game;
				if (r.question) {
					const now = game();
					return {game: now, question: {...r.question, number: now.answered + 1, total: now.total}, rewards: r.rewards};
				}
				const done = turns[0];
				turns = turns.filter((t) => t !== done);
			}
			return {game: game(), question: null, rewards: []};
		},
		replace: () => turns.length > 0 && !turns[0] && library.replace(),
		answer: async (question, choice, ms) => {
			let r;
			try {
				r = await (turns[0] ? hub : library).answer(question, choice, ms);
			} catch (e) {
				if (!turns[0] || !dropHub()) throw e;
				return {game: game(), rewards: [], result: {correct: false, rightChoice: -1, points: 0, explanation: '', lost: true}};
			}
			if (turns.shift()) hubGame = r.game;
			streak = r.result.correct ? streak + 1 : 0;
			best = Math.max(best, streak);
			return {game: game(), result: r.result, rewards: r.rewards};
		}
	};
};
