// FluxerPlayer: «Reportar un problema» con un título. Lo abren el menú del
// título y el reproductor; lo enseña FluxerReportDialog (montado en App).

/** Solo para lo que se reproduce (películas, capítulos, vídeos). */
const REPORTABLE = ['Movie', 'Episode', 'Video', 'MusicVideo', 'Series', 'Season'];
export const fluxerCanReport = (item) => Boolean(item) && REPORTABLE.includes(item.Type);

/** Los mismos que en la cuenta de Fluxer. */
export const SYMPTOMS = ['wont_start', 'buffering', 'cuts', 'bad_quality', 'audio', 'lang_missing', 'wrong_item', 'other'];

/** Con estas se ofrece antes el test de velocidad. */
export const SPEED_SYMPTOMS = ['wont_start', 'buffering', 'cuts'];

// Lo que el Hub no tiene como síntoma va como «Otra cosa» con su texto (en español, para quien lo revisa).
const AS_COMMENT = {
	lang_missing: 'Falta el audio o los subtítulos en mi idioma',
	wrong_item: 'No es el capítulo o la película que dice'
};

/** «Serie · T2E5 · Título» o «Película (2021)». */
export const reportTitle = (item) => {
	if (!item) return '';
	if (item.Type === 'Episode') {
		const se = `${item.ParentIndexNumber != null ? `T${item.ParentIndexNumber}` : ''}${item.IndexNumber != null ? `E${item.IndexNumber}` : ''}`;
		return [item.SeriesName, se, item.Name].filter(Boolean).join(' · ');
	}
	return item.ProductionYear ? `${item.Name} (${item.ProductionYear})` : item.Name || '';
};

/** Lo que llega a FluxerHub (api/app/reports). */
export const reportBody = (item, symptom, comment, testId) => ({
	connection_test_id: testId,
	app_version: process.env.REACT_APP_VERSION,
	type: 'technical_issue',
	title: reportTitle(item),
	symptom: AS_COMMENT[symptom] ? 'other' : symptom,
	comment: comment || AS_COMMENT[symptom],
	// Si el título es de un servidor acompañante, cuál.
	server_url: item._serverUrl,
	emby_item_id: item.Id,
	emby_item_type: item.Type,
	season_number: item.Type === 'Episode' ? item.ParentIndexNumber : undefined,
	episode_number: item.Type === 'Episode' ? item.IndexNumber : undefined
});
