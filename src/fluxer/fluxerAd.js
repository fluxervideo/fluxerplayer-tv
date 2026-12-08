// FluxerPlayer: la publicidad del inicio en la tele, siempre una imagen.

const positive = (n) => (Number(n) > 0 ? Number(n) : 0);

// El panel de debajo de una fila «Carousel», y lo que lo separa de ella.
const PANEL = 556;
const PANEL_GAP = 18;

/** {image, aspect, height} de la publicidad, o null si no hay imagen que enseñar. */
export const tvAd = (config) => {
	const c = config || {};
	const own = typeof c.tv_image === 'string' && c.tv_image;
	const image = own || (c.type === 'image' && c.url) || '';
	return image ? {image, aspect: positive(own ? c.tv_aspect : c.aspect), height: c.height || 'row'} : null;
};

/** Lo que ocupa, con `row` el alto de una fila y `room` el ancho que hay. */
export const adBox = (ad, row, room, spacing) => {
	const max = ad.height === 'detail' ? PANEL + 16 : ad.height === 'row_detail' ? row + PANEL_GAP + PANEL : row;
	const aspect = ad.aspect || 4;
	const adH = Math.round(Math.min(max, room / aspect));
	return {adH, adW: Math.round(adH * aspect), h: adH + 20 + (spacing || 0)};
};
