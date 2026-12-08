// FluxerPlayer: el estilo de ficha que el Hub fija para una fila del inicio.

const STYLES = {classic: 'v1', modern: 'v2', spotlight: 'v3', nouveau: 'v4', minimalist: 'v5', stage: 'v6', premiere: 'v7', quickLook: 'v8', frost: 'v9', marquee: 'v10'};

/** 'v1'…'v10', o '' si la fila no lo fija. */
export const rowDetailStyle = (homeRows, rowId) => {
	const row = (homeRows || []).find((r) => r.id === rowId);
	return (row && row.fluxer && STYLES[row.fluxer.detailStyle]) || '';
};
