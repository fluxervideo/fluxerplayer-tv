// FluxerPlayer: lo que la cuenta tiene en los temas Fluxer: el tema elegido, lo
// que ha cambiado en cada uno y lo que tiene bloqueado. Está en el Hub, igual en
// todos los aparatos; los cambios viajan como pasos sueltos, para que dos
// aparatos no se pisen.

const has = (o, key) => Object.prototype.hasOwnProperty.call(o, key);

/** Lo mismo que hace el Hub (PlayerThemeState::apply). */
const apply = (mine, op) => {
	const {scope = '', key = '', theme = '', value = null} = op;
	const here = op.here === true;
	switch (op.op) {
		case 'choice':
			mine.choice = value || null;
			break;
		case 'set':
			if (value === null) {
				if (mine.changes[scope]) delete mine.changes[scope][key];
			} else {
				(mine.changes[scope] = mine.changes[scope] || {})[key] = value;
			}
			break;
		case 'reset':
			delete mine.changes[scope];
			break;
		case 'lock':
			mine.locks = mine.locks.filter((l) => !(l.key === key && (!theme || l.theme === theme) && (!here || l.here)));
			mine.locks.push({key, value, theme, here});
			break;
		case 'unlock':
			mine.locks = mine.locks.filter((l) => !(l.key === key && l.theme === theme && l.here === here));
			break;
		default:
	}
};

/** [saved], lo último del Hub (null: nada), con los pasos [pending] encima. */
export const readMine = (saved, pending) => {
	const mine = {choice: null, changes: {}, locks: []};
	if (saved && typeof saved === 'object') {
		mine.choice = saved.choice || null;
		const changes = saved.changes || {};
		// Vacío, puede venir como lista.
		if (!Array.isArray(changes)) Object.keys(changes).forEach((scope) => {
			if (changes[scope] && !Array.isArray(changes[scope])) mine.changes[scope] = {...changes[scope]};
		});
		mine.locks = (Array.isArray(saved.locks) ? saved.locks : []).map((l) => ({key: l.key, value: l.value, theme: l.theme || '', here: l.here === true}));
	}
	(pending || []).forEach((op) => apply(mine, op));
	return mine;
};

/** El que manda en [key] con el tema [theme]: antes el de este aparato y, después, el de solo este tema. */
export const lockIn = (mine, key, theme) => {
	const find = (t, here) => mine.locks.find((l) => l.key === key && l.theme === t && l.here === here);
	return find(theme, true) || find('', true) || find(theme, false) || find('', false) || null;
};

/** Lo que hay encima del tema [theme] en el ámbito [scope]. */
export const overTheme = (mine, scope, theme) => {
	const out = {...(has(mine.changes, scope) ? mine.changes[scope] : null)};
	mine.locks.forEach((l) => {
		const lock = lockIn(mine, l.key, theme);
		if (lock) out[l.key] = lock.value;
	});
	return out;
};
