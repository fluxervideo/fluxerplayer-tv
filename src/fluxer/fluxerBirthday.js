// FluxerPlayer: la fila de Ajustes con la fecha de nacimiento, para el tema dinámico y el regalo de ese día.

import {navEntry} from '../pages/Settings/schemaEntries.js';
import {birthday, saveBirthday} from './fluxerThemePacks.js';
import {fs} from './fluxerStrings.js';

export const birthdayEntry = (sid) => {
	const born = birthday();
	const bornText = born ? born.split('-').reverse().join('/') : '';
	return navEntry(sid, fs.birthday, bornText || fs.birthdayNone, 'calendar_today_outlined', {
		press: (pg) => pg.openKeyboard({
			value: bornText, purpose: 'text', maxLength: 10,
			done: async (value) => {
				const typed = String(value || '').trim();
				const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(typed);
				const date = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
				const valid = date && date.getDate() === Number(m[1]) && date.getMonth() === Number(m[2]) - 1 && date < new Date() && Number(m[3]) > 1900;
				if (typed && !valid) return pg.showToast(fs.birthdayWrong);
				const iso = valid ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
				if (!(await saveBirthday(iso))) return pg.showToast(fs.hubUnavailable);
				pg.refresh();
			}
		})
	});
};
