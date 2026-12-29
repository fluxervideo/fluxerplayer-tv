// FluxerPlayer: el estado del plan, para Mi cuenta y el menú.
import {createEffect, createSignal, on} from 'solid-js';

import {hubMe} from './fluxerHub.js';
import {fs} from './fluxerStrings.js';

export const DAY = 24 * 60 * 60 * 1000;
export const dateOf = (value) => {
	const date = value ? new Date(value) : null;
	return date && !isNaN(date.getTime()) ? date : null;
};

/** La cuenta la lleva otra persona (lo dice el Hub): sin nada de pagos. */
export const managedAccount = (me) => me?.customer?.managed_account === true;

export const planState = (plan) => {
	// Los planes indefinidos llevan una fecha muy lejana.
	const end = dateOf(plan.ends_at);
	const ends = end && end - Date.now() < 3650 * DAY ? end : null;
	const days = ends ? Math.ceil((ends - Date.now()) / DAY) : null;
	const alone = plan.auto_renew === true && plan.balance_covers_next_renewal === true;
	const active = plan.status === 'active';
	const status = !active ? plan.status_label || fs.noPlan : days !== null && days <= 7 && !alone ? fs.subscriptionEndsInDays(days) : fs.subscriptionActive;
	return {active, ends, days, status};
};

/** «Premium · Activa» del usuario abierto; se relee al abrir el menú. */
export const planLine = (user, open) => {
	const [line, setLine] = createSignal('');
	createEffect(on([user, open], ([id, opened], had) => {
		if (!had || had[0] !== id) setLine('');
		else if (!opened) return;
		hubMe().then((me) => {
			if (user() !== id) return;
			const plan = me?.plan;
			setLine(plan ? [plan.name, planState(plan).status].filter(Boolean).join(' · ') : '');
		}).catch(() => {});
	}));
	return line;
};
