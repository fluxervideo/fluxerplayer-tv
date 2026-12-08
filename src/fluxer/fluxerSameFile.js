// FluxerPlayer: copias que son el mismo archivo visto desde dos servidores (el
// de la cuenta y un acompañante). Se queda la del acompañante.

export const partsOf = (path) => String(path).toLowerCase().split(/[/\\]/).filter(Boolean);

const last = (list) => list[list.length - 1];
const tailOf = (parts) => (parts.length < 5 ? null : parts.slice(-4).join('/'));
const sourcesOf = (raw) => ((raw && raw.MediaSources) || []).filter(Boolean);
const sizeOf = (source) => (source && source.Size > 1000000 ? source.Size : null);
const pathsOf = (raw) => [raw && raw.Path].concat(sourcesOf(raw).map((s) => s.Path)).filter((p) => typeof p === 'string' && p);

// Con varias versiones, la primera no siempre es la de este título.
const ownSize = (raw, own) => {
	const sources = sourcesOf(raw);
	return sizeOf(sources.find((s) => s.Path && s.Path === own) || (sources.length === 1 ? sources[0] : null));
};

/** «Uno» de `…/Uno (2011) [imdb=…].mkv`. */
export const titleOf = (path) =>
	last(String(path).split(/[/\\]/)).split(/ \(\d{4}\)| \[/)[0].replace(/\.[A-Za-z0-9]{2,4}$/, '').trim();

/** Los índices de `details` que se quedan. */
export const keptAmong = (details, {isCompanion, isDirect}) => {
	const names = new Set();
	const folders = new Set();
	const tails = new Set();
	const sizes = new Set();
	details.forEach((raw, i) => {
		if (!raw || !isCompanion(i)) return;
		sourcesOf(raw).forEach((source) => sizeOf(source) && sizes.add(sizeOf(source)));
		pathsOf(raw).forEach((path) => {
			const parts = partsOf(path);
			names.add(last(parts));
			parts.forEach((part) => folders.add(part));
			if (tailOf(parts)) tails.add(tailOf(parts));
		});
	});
	const all = details.map((_, i) => i);
	if (!names.size && !sizes.size) return all;
	return all.filter((i) => {
		const raw = details[i];
		if (!raw || isCompanion(i)) return true;
		const own = pathsOf(raw)[0];
		const size = ownSize(raw, own);
		if (size && sizes.has(size)) return false;
		if (!own) return true;
		const parts = partsOf(own);
		if (isDirect(i, own)) {
			if (names.has(last(parts))) return false;
			// La serie entera en un servidor y el episodio suelto en el otro.
			if (raw.Type === 'Series' && folders.has(last(parts))) return false;
		}
		// Sin tamaños que comparar: la misma carpeta y el mismo archivo.
		return !((!size || !sizes.size) && raw.Type !== 'Series' && tails.has(tailOf(parts)));
	});
};

/** ¿Es `companion`, de un acompañante, el mismo archivo que `own`? */
export const sameFile = (own, companion, isListed) =>
	typeof own.Path === 'string' &&
	keptAmong([own, companion], {isCompanion: (i) => i === 1, isDirect: (_, path) => isListed(path)}).length === 1;

/** `raw` con la versión elegida como su archivo; null si no está. */
export const asVersion = (raw, mediaSourceId) => {
	const sources = sourcesOf(raw);
	const picked = mediaSourceId
		? sources.find((s) => s.Id === mediaSourceId)
		: sources.find((s) => s.Path === raw.Path) || sources[0];
	if (!picked) return mediaSourceId ? null : raw;
	return {...raw, Path: picked.Path || raw.Path, MediaSources: [picked]};
};

/** La pista `index` de `from` en `to`: la misma en orden, entre las de su tipo. */
export const twinStream = (from, to, type, index) => {
	if (index === undefined || index === null || index < 0) return index;
	const streams = (raw) =>
		((sourcesOf(raw)[0] || {}).MediaStreams || raw.MediaStreams || []).filter((s) => s.Type === type && !s.IsExternal);
	const a = streams(from);
	const b = streams(to);
	const at = a.findIndex((s) => s.Index === index);
	return at < 0 || a.length !== b.length ? undefined : b[at].Index;
};
