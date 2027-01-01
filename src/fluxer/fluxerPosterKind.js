// FluxerPlayer: qué dice la banda de un cartel, según la ruta y el tamaño del vídeo.

export const BAND_TYPES = ['Movie', 'Series', 'Episode'];

/** Está en una biblioteca en catalán: una carpeta `catala` o acabada en `-catala`. */
export const isCatalan = (path) => String(path || '').toLowerCase().split(/[\\/]/).some((part) => part === 'catala' || /-catala$/.test(part));

/** {kind, quality, catalan?} de un título con Path, Width y Height; null si no lleva banda. */
export const posterInfo = (raw) => {
	if (!raw || !BAND_TYPES.includes(raw.Type)) return null;
	const folders = String(raw.Path || '').toLowerCase().split(/[\\/]/);
	const uhd = folders.includes('4k');
	const tv = folders.includes('tv');
	const cat = isCatalan(raw.Path) ? {catalan: true} : {};
	if (raw.Type === 'Series') return {kind: tv ? 'tv' : 'series', quality: uhd ? '4K' : '', ...cat};
	const w = Number(raw.Width) || 0;
	const h = Number(raw.Height) || 0;
	let quality = '';
	if (uhd || w >= 3200 || h >= 1800) quality = '4K';
	else if (w >= 1100 || h >= 650) quality = 'HD';
	else if (w > 0 || h > 0) quality = 'SD';
	return {kind: raw.Type === 'Movie' ? 'movie' : tv ? 'tv' : 'episode', quality, ...cat};
};

export const bandHeight = (width) => Math.round(Math.max(24, Math.min(34, width * 0.13)));
