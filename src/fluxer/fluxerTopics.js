// FluxerPlayer: «Temáticas»: los grupos y subgrupos del Hub y sus títulos.

import {appRequest} from './fluxerHub.js';
import {fs} from './fluxerStrings.js';

const ICONS = new Set(['alien', 'art', 'balance', 'bolt', 'book', 'brush', 'calendar', 'camera', 'castle', 'child', 'contrast', 'crime', 'diamond', 'diversity', 'drugs', 'eye', 'face', 'fact', 'female', 'film', 'fire', 'food', 'game', 'ghost', 'hand', 'heart', 'history', 'idea', 'mafia', 'music', 'nature', 'people', 'quiz', 'religion', 'rocket', 'school', 'science', 'search', 'smile', 'snow', 'space', 'sports', 'star', 'sun', 'surprise', 'technology', 'travel', 'trophy', 'tv', 'vote']);

const iconOf = (name) => `icons/fluxer/${ICONS.has(name) ? name : 'other'}.webp`;

/** Un grupo del Hub con lo que se puede elegir en él, o null si no tiene nada. */
export const parseTopic = (raw) => {
	const subtopics = (Array.isArray(raw.subtopics) ? raw.subtopics : [])
		.filter((sub) => sub && sub.id)
		.map((sub) => ({path: `subtopics/${sub.id}`, name: String(sub.name || ''), icon: iconOf(sub.icon), years: (Array.isArray(sub.years) ? sub.years : []).map(Number).filter(Boolean)}));
	if (raw.featured === true) subtopics.unshift({path: `${raw.id}/featured`, name: fs.topicFeatured, icon: iconOf('star'), years: []});
	return raw.id && subtopics.length ? {
		id: raw.id,
		name: String(raw.name || ''),
		title: String(raw.title || raw.name || ''),
		description: String(raw.description || ''),
		cardImage: raw.card_image || '',
		heroImage: raw.hero_image || '',
		subtopics
	} : null;
};

/** Null si no se han podido leer. */
export const loadTopics = async () => {
	const data = await appRequest('topics').catch(() => null);
	return data && Array.isArray(data.topics) ? data.topics.map(parseTopic).filter(Boolean) : null;
};

/**
 * Los títulos de un subgrupo según el Hub, aún sin los datos del servidor. Null si no se han podido leer.
 * Si va por años (de un premio…), cada título llega con su `edition`, una vez por año.
 */
export const topicTitles = async (subtopic) => {
	const data = await appRequest(`topics/${subtopic.path}${subtopic.years && subtopic.years.length ? '?years=1' : ''}`).catch(() => null);
	return data && Array.isArray(data.items) ? data.items : null;
};
