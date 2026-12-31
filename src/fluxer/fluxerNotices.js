// FluxerPlayer: qué avisos de la cuenta tocan con la respuesta de «me» del Hub
// (sin React, para poder probarlo). Los enseña FluxerHubNotices.

import {getFromStorage, saveToStorage} from '../services/storage.js';
import {fs} from './fluxerStrings.js';

const WARN_DAYS = 5;
const INCIDENT_EVERY = 6 * 60 * 60 * 1000;
const STORAGE_KEY = 'fluxerNotices';
// Con «Más tarde», o si se va solo, vuelve a salir hasta tres veces (como en Android).
const TIMES = 3;

const today = () => new Date().toISOString().slice(0, 10);
const shortDate = (date) => `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;

export const loadSeen = async () => {
	try {
		const stored = await getFromStorage(STORAGE_KEY);
		return {planDay: stored?.planDay || null, maintenances: Array.isArray(stored?.maintenances) ? stored.maintenances : [], incidentAt: stored?.incidentAt || 0, times: stored?.times || {}};
	} catch (e) {
		return {planDay: null, maintenances: [], incidentAt: 0, times: {}};
	}
};

export const saveSeen = async (seen) => {
	try {
		await saveToStorage(STORAGE_KEY, {...seen, maintenances: seen.maintenances.slice(-50)});
	} catch (e) { /* vale para esta sesión */ }
};

/**
 * Lo que ha pasado con un aviso: 'cancel' (Más tarde o Atrás) y 'timeout' (se ha
 * ido solo) lo dejan para otra vez; lo demás, o a la tercera, lo da por visto.
 * Devuelve true si ya no vuelve.
 */
export const settleNotice = (seen, notice, answer, now = Date.now()) => {
	const count = (seen.times[notice.key] || 0) + 1;
	if ((answer === 'cancel' || answer === 'timeout') && count < TIMES) {
		seen.times[notice.key] = count;
		return false;
	}
	delete seen.times[notice.key];
	if (notice.key === 'incident') seen.incidentAt = now;
	else if (notice.maintenance) seen.maintenances.push(notice.maintenance);
	else if (notice.day) seen.planDay = notice.day;
	return true;
};

/** Los avisos que tocan con este «me». */
export const noticesFor = (me, seen, now = Date.now()) => {
	const cards = [];
	const server = me?.server;
	if (server?.status === 'incident' && now - seen.incidentAt >= INCIDENT_EVERY) {
		cards.push({key: 'incident', title: fs.serverIncidentTitle, text: fs.serverIncident(server.name || fs.yourServer)});
	}

	const plan = me?.plan;
	if (plan && seen.planDay !== today()) {
		const status = plan.status || '';
		const endsAt = plan.ends_at ? new Date(plan.ends_at) : null;
		const renewsAlone = plan.auto_renew === true && plan.balance_covers_next_renewal === true;
		const managed = me.customer?.managed_account === true;
		let text = null;
		if (status !== 'active') {
			text = managed ? fs.managedNoPlanNotice : fs.planNotActive(plan.status_label || status);
		} else if (endsAt && !Number.isNaN(endsAt.getTime()) && !renewsAlone) {
			const days = (endsAt.getTime() - now) / (24 * 60 * 60 * 1000);
			if (days <= WARN_DAYS) text = managed ? fs.managedEndsSoon(shortDate(endsAt)) : fs.planEndsSoon(shortDate(endsAt), Math.ceil(days));
		}
		if (text) {
			cards.push({key: `plan-${today()}`, day: today(), title: managed ? fs.managedTitle : fs.planTitle, text, action: plan.is_trial ? fs.choosePlan : fs.renew, plansUrl: me?.urls?.plans || null});
		}
	}

	for (const notice of Array.isArray(me?.notices) ? me.notices : []) {
		if (!notice) continue;
		const title = notice.title || '';
		const body = String(notice.body || '').trim() || title;
		if (notice.kind === 'maintenance') {
			const key = String(notice.id);
			if (seen.maintenances.includes(key)) continue;
			cards.push({key: `maintenance-${key}`, maintenance: key, title, text: body});
			continue;
		}
		// Aviso global: solo los de ventana que aún no ha cerrado.
		if (notice.modal !== true || notice.acknowledged === true || typeof notice.id !== 'number') continue;
		cards.push({key: `notice-${notice.id}`, title, text: body, acknowledge: notice.id});
	}
	return cards;
};
