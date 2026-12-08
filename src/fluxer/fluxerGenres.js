// FluxerPlayer: los géneros que significan lo mismo, en uno solo en castellano.
// Al abrirlo se busca por todos sus nombres a la vez.

// Nombre en minúsculas y sin acentos → géneros a los que pertenece.
const ALIASES = {
	'accion': ['Acción'],
	'action': ['Acción'],
	'accio': ['Acción'],
	'action & adventure': ['Acción', 'Aventura'],
	'aventura': ['Aventura'],
	'adventure': ['Aventura'],
	'aventures': ['Aventura'],
	'animacion': ['Animación'],
	'animation': ['Animación'],
	'animacio': ['Animación'],
	'ciencia ficcion': ['Ciencia ficción'],
	'science fiction': ['Ciencia ficción'],
	'sci-fi': ['Ciencia ficción'],
	'ciencia-ficcio': ['Ciencia ficción'],
	'sci-fi & fantasy': ['Ciencia ficción', 'Fantasía'],
	'fantasia': ['Fantasía'],
	'fantasy': ['Fantasía'],
	'comedia': ['Comedia'],
	'comedy': ['Comedia'],
	'crimen': ['Crimen'],
	'crime': ['Crimen'],
	'crim': ['Crimen'],
	'documental': ['Documental'],
	'documentary': ['Documental'],
	'drama': ['Drama'],
	'familia': ['Familia'],
	'familiar': ['Familia'],
	'family': ['Familia'],
	'kids': ['Familia'],
	'children': ['Familia'],
	'infantil': ['Familia'],
	'historia': ['Historia'],
	'historica': ['Historia'],
	'history': ['Historia'],
	'misterio': ['Misterio'],
	'mystery': ['Misterio'],
	'misteri': ['Misterio'],
	'musica': ['Música'],
	'music': ['Música'],
	'musical': ['Música'],
	'belica': ['Bélica'],
	'war': ['Bélica'],
	'guerra': ['Bélica'],
	'war & politics': ['Bélica'],
	'oeste': ['Western'],
	'western': ['Western'],
	'romance': ['Romance'],
	'romantica': ['Romance'],
	'terror': ['Terror'],
	'horror': ['Terror'],
	'suspense': ['Suspense'],
	'thriller': ['Suspense'],
	'pelicula de tv': ['Película de TV'],
	'pelicula de television': ['Película de TV'],
	'tv movie': ['Película de TV'],
	'noticias': ['Noticias'],
	'news': ['Noticias'],
	'telerrealidad': ['Telerrealidad'],
	'reality': ['Telerrealidad'],
	'programa de entrevistas': ['Programa de entrevistas'],
	'talk': ['Programa de entrevistas'],
	'talk show': ['Programa de entrevistas'],
	'telenovela': ['Telenovela'],
	'soap': ['Telenovela'],
	'martial arts': ['Artes marciales'],
	'artes marciales': ['Artes marciales'],
	'mini-series': ['Miniserie'],
	'miniseries': ['Miniserie'],
	'miniserie': ['Miniserie'],
	'sport': ['Deporte'],
	'sports': ['Deporte'],
	'deporte': ['Deporte']
};

const FROM = 'áàäâéèëêíìïîóòöôúùüûç';
const TO = 'aaaaeeeeiiiioooouuuuc';
const keyOf = (name) => String(name || '').trim().toLowerCase().split('').map((ch) => {
	const i = FROM.indexOf(ch);
	return i < 0 ? ch : TO.charAt(i);
}).join('');

/** Junta los géneros ({Id, Name, ChildCount}); el juntado lleva en `_names` lo que se busca («Acción|Action»). */
export const groupGenres = (genres) => {
	const groups = {};
	(genres || []).forEach((genre) => {
		(ALIASES[keyOf(genre.Name)] || [genre.Name]).forEach((name) => (groups[name] = groups[name] || []).push(genre));
	});
	return Object.keys(groups).map((name) => {
		const members = groups[name];
		if (members.length === 1 && members[0].Name === name) return members[0];
		const names = members.map((g) => g.Name).filter((n, i, all) => all.indexOf(n) === i);
		return {...members[0], Name: name, ChildCount: 0, _names: names.join('|')};
	}).sort((a, b) => (keyOf(a.Name) < keyOf(b.Name) ? -1 : 1));
};
