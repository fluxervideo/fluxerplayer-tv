// FluxerPlayer: Ajustes → «Mi cuenta Fluxer»: plan, recargar saldo, test de
// velocidad, invitar y diagnóstico.

import serverLogger from '../services/serverLogger.js';
import * as settings from '../state/settings.js';
import $L from '../services/i18n.js';
import {router} from '../app/router.js';
import {shellApp} from '../state/shell/shellState.js';
import {KIDS_PIN, clearedLockout, lockoutRemaining, pinMatches, registerFailedAttempt, tooManyAttempts} from '../utils/pinLockout.js';
import {buttonsBlock, inputBlock, spinnerBlock} from '../ui/components/settings/blocks.js';
import {navEntry, toggleEntry} from '../pages/Settings/schemaEntries.js';
import {appRequest, hubMe} from './fluxerHub.js';
import {DAY, dateOf, managedAccount, planState} from './fluxerPlan.js';
import {openPortal, showQr} from './fluxerPortal.js';
import {measureDownload, measureLatency} from './fluxerSpeedTest.js';
import {fs} from './fluxerStrings.js';
import {unlockAdult} from './fluxerKids.js';
import {birthday, saveBirthday} from './fluxerThemePacks.js';
import {GAMING_KEY, QUIET_KEY, gamingEnabled, gamingOffered} from './fluxerGaming.js';
import {quizHome, quizOffered, saveQuizName} from './fluxerQuiz.js';
import {runSetup} from './fluxerSetup.js';

export const SCREENS = {};
export const CUSTOM = {};

const TOP_UP_DAYS = 9;
const CHECK_EVERY = 30000;
const SUPPORT_AFTER = 10 * 60 * 1000;

const section = (k, text) => ({type: 'section', k: `fl-${k}`, text});
const text = (k, value, style) => ({type: 'text', k: `fl-${k}`, text: value, style});
const info = (sid, title, sub, icon) => ({type: 'card', sid: `fl-${sid}`, title, sub, subTone: 'caption', icon, iconStyle: 'tile', trail: 'empty'});
const nav = (sid, title, sub, icon, press) => navEntry(`fl-${sid}`, title, sub, icon, {press});
const shortDate = (date) => `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
const mbps = (v) => (typeof v === 'number' ? `${v.toFixed(v < 10 ? 1 : 0)} Mbps` : '—');

// ── Mi cuenta ──────────────────────────────────────────────────────────────

const planEntries = (me) => {
	const plan = me.plan || {};
	const customer = me.customer || {};
	const price = Number(plan.next_renewal_price) || 0;
	const balance = customer.balance === null || customer.balance === undefined ? null : Number(customer.balance);
	const {active, ends, days, status} = planState(plan);
	const line = [
		status,
		ends && (plan.auto_renew ? fs.renewsOn(shortDate(ends)) : fs.endsOn(shortDate(ends))),
		ends && price > 0 && fs.renewalPrice(price)
	].filter(Boolean).join(' · ');
	const out = [info('plan', plan.name || fs.noPlan, line, 'stars')];
	if (balance !== null) out.push(info('balance', fs.availableBalance, fs.money(balance), 'sell_outlined'));
	if (me.server && me.server.name) out.push(info('server', me.server.name, me.server.status_label || '', 'dns'));
	if (active && plan.auto_renew === true && plan.balance_covers_next_renewal !== true && ends && days < TOP_UP_DAYS && price > 0) {
		out.push(text('topup', fs.topUpBefore(shortDate(ends), price - (balance || 0))));
	}
	if (plan.is_trial) out.push(text('trial', managedAccount(me) ? fs.managedTrialNotice : fs.trialNotice));
	else if (!active) out.push(text('noplan', managedAccount(me) ? fs.managedNoPlanNotice : fs.noPlanNotice));
	return out;
};

const load = async (page) => {
	const st = page._fluxer;
	st.me = await hubMe({fresh: true}).catch(() => null);
	// El nombre de la clasificación de Fluxer Quiz, si la cuenta lo tiene.
	st.quiz = quizOffered() ? await quizHome().catch(() => null) : null;
	st.loading = false;
	page.refresh();
};

const openYear = async (page) => {
	if (page._fluxer.year) return;
	page._fluxer.year = true;
	const data = await appRequest('wrapped').catch(() => null);
	page._fluxer.year = false;
	if (data && data.share_url) showQr(fs.yearInFluxer, data.share_url);
	else page.showToast(fs.yearInFluxerFailed);
};

const sendDiagnostic = async (page) => {
	if (page._fluxer.sending) return;
	page._fluxer.sending = true;
	page.showToast(fs.reportSending);
	try {
		const data = await appRequest('diagnostics', {method: 'POST', body: {log: serverLogger.exportText()}, rethrow: true});
		page.showToast(data === null ? fs.reportNeedsFluxerLogin : fs.reportSent);
	} catch (e) {
		page.showToast(fs.reportFailed);
	}
	page._fluxer.sending = false;
};

CUSTOM.fluxerAccount = (page) => {
	if (!page._fluxer) {
		page._fluxer = {loading: true, me: null};
		load(page);
	}
	const {me, loading} = page._fluxer;
	if (loading) return [spinnerBlock('fl-spin')];
	const recording = settings.get('diagnosticLoggingEnabled') === true;
	const out = me ? planEntries(me) : [text('failed', fs.fluxerAccountUnavailable)];
	if (!managedAccount(me)) out.push(
		section('payments', fs.paymentsSection),
		nav('recharge', fs.recharge, fs.rechargeSubtitle, 'add_circle_outline', (pg) => pg.push({view: 'fluxerRecharge', returnFocusTo: 'fl-recharge'})),
		nav('portal', fs.myAccount, fs.scanWithPhone, 'person', () => openPortal('account', fs.myAccount))
	);
	out.push(
		nav('year', fs.yearInFluxer, fs.yearInFluxerSubtitle, 'auto_awesome', openYear),
		section('speed', fs.speedTestSection),
		nav('speedtest', fs.speedTest, fs.speedTestSubtitle, 'network_check', (pg) => pg.push({view: 'fluxerSpeedTest', returnFocusTo: 'fl-speedtest'}))
	);
	const referral = me && me.referral;
	if (referral && referral.share_url) {
		const code = referral.share_url.split('/').filter(Boolean).pop();
		out.push(
			section('invite', fs.inviteSection),
			nav('invite', fs.inviteCode(code), `${fs.inviteHelp(Number(referral.reward_amount) || 0)} ${fs.inviteTapForQr}`, 'featured_seasonal_and_gifts', () => showQr(fs.inviteTitle, referral.share_url))
		);
	}
	// Para el tema dinámico y el regalo de ese día.
	const born = birthday();
	const bornText = born ? born.split('-').reverse().join('/') : '';
	out.push(
		section('birthday', fs.birthdaySection),
		text('birthday-help', fs.birthdayHelp),
		nav('birthday', fs.birthday, bornText || fs.birthdayNone, 'calendar_today_outlined', (pg) => pg.openKeyboard({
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
		}))
	);
	// Modo Gaming: logros y avatares en el menú, que va siempre a la izquierda.
	if (gamingOffered()) {
		const gaming = gamingEnabled();
		out.push(
			section('gaming', fs.gamingSection),
			toggleEntry('fl-gaming', fs.gamingMode, fs.gamingModeHint, 'military_tech', gaming, (pg) => {
				settings.set(GAMING_KEY, !gaming);
				pg.refresh();
			})
		);
		if (gaming) {
			const quiet = settings.get(QUIET_KEY) === true;
			out.push(toggleEntry('fl-rewards-quiet', fs.rewardsQuiet, fs.rewardsQuietHint, 'notifications', quiet, (pg) => {
				settings.set(QUIET_KEY, !quiet);
				pg.refresh();
			}));
		}
		const quiz = page._fluxer.quiz;
		if (gaming && quiz) {
			const name = quiz.public ? quiz.name : '';
			out.push(
				text('quiz-name-help', fs.quizNameHint),
				nav('quiz-name', fs.quizName, name || fs.quizNameNone, 'person', (pg) => pg.openKeyboard({
					value: name, purpose: 'text', maxLength: 20,
					done: async (value) => {
						const typed = String(value || '').trim().replace(/\s+/g, ' ');
						try {
							await saveQuizName(typed);
						} catch (e) {
							return pg.showToast((e && e.message) || fs.hubUnavailable);
						}
						quiz.name = typed || quiz.name;
						quiz.public = Boolean(typed);
						pg.refresh();
					}
				}))
			);
		}
	}
	out.push(
		section('setup', fs.setupSection),
		toggleEntry('fl-banners', fs.banners, fs.bannersHint, 'branding_watermark_outlined', settings.get('fluxerBanners') !== false, (pg) => {
			settings.set('fluxerBanners', settings.get('fluxerBanners') === false);
			pg.refresh();
		}),
		nav('setup-again', fs.setupAgain, fs.setupAgainSubtitle, 'restart_alt', () => runSetup())
	);
	out.push(
		section('diagnostic', fs.diagnosticSection),
		toggleEntry('fl-record', fs.recordDiagnostic, fs.recordDiagnosticHelp, 'troubleshoot', recording, (pg) => {
			settings.set('diagnosticLoggingEnabled', !recording);
			serverLogger.setRecording(!recording);
			pg.refresh();
		}),
		nav('diagnostic', fs.sendDiagnostic, fs.sendDiagnosticSubtitle, 'cloud_upload', sendDiagnostic)
	);
	return out;
};

// ── Recargar saldo ─────────────────────────────────────────────────────────

const rechargeLoad = async (page, view) => {
	view.step = 'loading';
	view.options = await appRequest('recharge?rich=1').catch(() => null);
	view.step = view.options ? 'method' : 'error';
	page.refresh();
	page.$setTimeout(() => page.focusList(null), 0);
	// Abierta desde el Hub con un método (y un importe): ya en él.
	const pre = view.options && view.preMethod ? (view.options.methods || []).find((m) => m.code === view.preMethod) : null;
	if (pre) {
		const amount = view.preAmount;
		view.preMethod = null;
		chooseMethod(pre)(page);
		if (amount) {
			view.amount = amount;
			page.refresh();
		}
	}
};

const chooseMethod = (method) => async (page) => {
	const view = page.current;
	Object.assign(view, {step: 'pay', method, code: null, amount: null, error: null});
	page.refresh();
	page.focusList(null);
	try {
		const data = await appRequest('recharge/code', {method: 'POST', body: {payment_method: method.code}, rethrow: true});
		if (view.method !== method) return;
		view.code = data && data.code;
		if (!view.code) view.error = fs.rechargeUnavailable;
	} catch (e) {
		view.error = (e.data && e.data.message) || fs.rechargeUnavailable;
	}
	page.refresh();
};

const applyRecharge = (page, view, result) => {
	if (!result || (result.status !== 'completed' && result.status !== 'rejected')) return;
	clearInterval(view.timer);
	view.result = result;
	view.step = result.status === 'completed' ? 'done' : 'waiting';
	if (view.step === 'done' && page._fluxer) load(page);
	page.refresh();
	if (view.step === 'done') page.$setTimeout(() => page.focusList(null), 0);
};

const submitRecharge = (view) => async (page) => {
	if (view.busy || !view.code) return;
	view.busy = true;
	view.error = null;
	try {
		const result = await appRequest('recharge', {
			method: 'POST', body: {payment_method: view.method.code, amount: view.amount, concept: view.code}, rethrow: true
		});
		if (!result) throw new Error('unlinked');
		view.step = 'waiting';
		view.since = Date.now();
		clearInterval(view.timer);
		view.timer = setInterval(async () => {
			applyRecharge(page, view, await appRequest(`recharge/${result.id}`));
			page.refresh();
		}, CHECK_EVERY);
		applyRecharge(page, view, result);
	} catch (e) {
		view.error = (e.data && e.data.message) || fs.rechargeUnavailable;
	}
	view.busy = false;
	page.refresh();
	page.$setTimeout(() => page.focusList(null), 0);
};

const payData = (view) => {
	const out = [];
	if (view.method.destination) out.push(info('destination', fs.sendTo(view.amount, view.method.name), view.method.destination, 'person'));
	out.push(info('concept', fs.putThisConcept, view.code || '····', 'pin'));
	return out;
};

SCREENS.fluxerRecharge = {
	title: () => fs.recharge,
	entries: (page, view) => {
		if (!view.step) rechargeLoad(page, view);
		if (view.step === 'loading') return [spinnerBlock('fl-spin')];
		if (view.step === 'error') {
			return [text('error', fs.rechargeUnavailable), nav('retry', fs.retry, '', 'refresh', (pg) => rechargeLoad(pg, view))];
		}
		const {options} = view;
		if (view.step === 'method') {
			const methods = options.methods || [];
			return [
				options.balance !== undefined && options.balance !== null ? text('balance', `${fs.availableBalance}: ${fs.money(Number(options.balance))}`) : null,
				text('intro', methods.length ? fs.rechargeIntro : fs.rechargeNoMethods),
				...methods.map((m) => nav(`method-${m.code}`, m.name || '', '', 'sell_outlined', chooseMethod(m)))
			].filter(Boolean);
		}
		if (view.step === 'pay') {
			const plans = (options.plans || []).map((p) => `${p.name} (${fs.planDuration(Number(p.duration_value) || 1, p.duration_unit)}): ${p.price} €`).join(' · ');
			return [
				nav('amount', fs.rechargeHowMuch, view.amount ? fs.money(view.amount) : fs.enterAmount, 'edit', (pg) => pg.openKeyboard({
					value: view.amount ? String(view.amount) : '', purpose: 'number', maxLength: 6,
					done: (value) => {
						const amount = parseFloat(String(value).replace(',', '.'));
						view.amount = amount > 0 ? amount : null;
						pg.refresh();
					}
				})),
				plans ? text('plans', fs.planPrices(plans)) : null,
				...payData(view),
				text('why', String(view.method.comment || fs.conceptWhy || '').replace(/\*\*/g, '')),
				view.error ? text('payerror', view.error) : null,
				text('self', fs.rechargeSelfPay),
				buttonsBlock('fl-pay', [{sid: 'fl-paid', label: fs.rechargePaid, primary: true, press: submitRecharge(view)}])
			].filter(Boolean);
		}
		if (view.step === 'done') {
			const {amount, balance} = view.result;
			return [
				text('done', amount ? fs.rechargeDoneAmount(Number(amount)) : fs.rechargeDone),
				balance !== undefined && balance !== null ? text('newbalance', `${fs.availableBalance}: ${fs.money(Number(balance))}`) : null,
				text('donehelp', fs.rechargeDoneHelp),
				nav('close', fs.ok, '', 'check', (pg) => pg.pop())
			].filter(Boolean);
		}
		const rejected = Boolean(view.result && view.result.status === 'rejected');
		const late = rejected || Date.now() - view.since > SUPPORT_AFTER;
		return [
			rejected ? null : text('waiting', `${fs.rechargeWaiting} ${fs.rechargeWaitingHelp}`),
			...payData(view),
			late ? text('late', rejected ? fs.rechargeRejected : fs.rechargeLate) : null,
			late && options.support_url ? nav('support', fs.supportTelegram, fs.scanWithPhone, 'forum', () => showQr(fs.supportTelegram, options.support_url)) : null,
			nav('leave', fs.rechargeLeave, fs.rechargeLeaveHelp, 'exit_to_app', (pg) => pg.pop())
		].filter(Boolean);
	},
	leave: (page, view) => clearInterval(view.timer)
};

// ── Test de velocidad ──────────────────────────────────────────────────────

const speedLoad = async (page, view) => {
	view.step = 'loading';
	page.$setTimeout(() => page.refresh(), 0);
	view.options = await appRequest('connection-test').catch(() => null);
	view.step = view.options ? 'choose' : 'error';
	view.error = null;
	page.refresh();
	page.$setTimeout(() => page.focusList(null), 0);
};

const runSpeed = (view, eventId) => async (page) => {
	const paint = (step) => {
		view.step = step;
		page.refresh();
	};
	view.error = null;
	view.mbps = null;
	view.fraction = 0;
	view.signal = {};
	paint('latency');
	try {
		const started = await appRequest('connection-test', {method: 'POST', body: {event_id: eventId}, rethrow: true});
		const latencies = await measureLatency(started.ping_url);
		if (view.left) return;
		paint('download');
		let painted = 0;
		const measured = await measureDownload({
			url: started.video_url, totalBytes: started.bytes, maxSeconds: started.max_seconds, windowMs: started.window_ms, signal: view.signal,
			onProgress: (fraction, speed) => {
				view.fraction = fraction;
				view.mbps = speed;
				if (Date.now() - painted < 500) return;
				painted = Date.now();
				page.refresh();
			}
		});
		if (view.left) return;
		paint('sending');
		view.result = await appRequest(`connection-test/${started.test.id}/result`, {method: 'POST', body: {...measured, latencies_ms: latencies}, rethrow: true});
		paint(view.result ? 'result' : 'error');
	} catch (e) {
		view.error = e.data && e.data.message;
		paint('error');
	}
	page.$setTimeout(() => page.focusList(null), 0);
};

const speedResult = (r) => {
	const failed = r.status !== 'done';
	const [title, help] = failed ? [fs.speedTestFailed, r.error || ''] : {
		plenty: [fs.verdictPlenty, fs.verdictPlentyHelp],
		tight: [fs.verdictTight, fs.verdictTightHelp],
		insufficient: [fs.verdictInsufficient, fs.verdictInsufficientHelp]
	}[r.verdict] || [fs.speedTestDone, ''];
	const h = Number(r.video_height) || 0;
	const quality = h >= 1800 ? '4K' : h >= 1000 ? '1080p' : h >= 700 ? '720p' : h ? 'SD' : '';
	return [
		section('verdict', title),
		help ? text('help', help) : null,
		failed ? null : info('avg', fs.speedAverage, mbps(r.avg_mbps), 'speed_rounded'),
		r.needed_mbps ? info('needed', fs.speedNeeded(quality), mbps(r.needed_mbps), 'video_file') : null,
		failed ? null : info('minmax', fs.speedMinMax, `${mbps(r.min_mbps)} / ${mbps(r.max_mbps)}`, 'insights'),
		r.latency_ms ? info('latency', fs.speedLatency, `${r.latency_ms} ms`, 'timer') : null,
		r.server_mbps ? info('srv', fs.speedServer, mbps(r.server_mbps), 'dns') : null
	].filter(Boolean);
};

SCREENS.fluxerSpeedTest = {
	title: () => fs.speedTest,
	entries: (page, view) => {
		if (!view.step) speedLoad(page, view);
		const again = nav('again', fs.speedTestAgain, '', 'refresh', (pg) => speedLoad(pg, view));
		switch (view.step) {
			case 'loading':
				return [spinnerBlock('fl-spin')];
			case 'error':
				return [text('error', view.error || fs.speedTestUnavailable), again];
			case 'result':
				return speedResult(view.result).concat([again]);
			case 'choose': {
				const {items = [], sample_video: sample, blocked, available, recent_days: days} = view.options;
				const out = [text('intro', fs.speedTestIntro)];
				if (blocked) out.push(text('blocked', blocked), again);
				else if (!available) out.push(text('unavailable', fs.speedTestUnavailable), again);
				else if (!items.length && sample) out.push(nav('sample', fs.speedTestSample, `${sample.title} · ${sample.server_name}`, 'network_check', runSpeed(view, null)));
				else {
					out.push(section('pick', fs.speedTestPick(days || 7)));
					items.forEach((item) => out.push(nav(`ev-${item.event_id}`, item.title || '', [item.series_name, item.device_name].filter(Boolean).join(' · '), 'movie', runSpeed(view, item.event_id))));
				}
				return out;
			}
			default: {
				const label = {latency: fs.speedTestLatency, sending: fs.speedTestSending}[view.step] || fs.speedTestDownloading;
				const done = view.step === 'download' ? `${Math.round((view.fraction || 0) * 100)} %` : '';
				return [
					info('running', view.mbps ? mbps(view.mbps) : '—', [label, done].filter(Boolean).join(' '), 'network_check'),
					text('stay', fs.speedTestDontLeave)
				];
			}
		}
	},
	leave: (page, view) => {
		view.left = true;
		if (view.signal && view.signal.stop) view.signal.stop();
	}
};

// ── Fluxer Kids ────────────────────────────────────────────────────────────

// Ajustes de una cuenta Kids: sin salida del modo niños; edad y PIN, en la web.
CUSTOM.fluxerKids = () => [
	info('kids-info', fs.kidsAccountSubtitle, fs.kidsAccountInfo, 'child_care'),
	settings.get('kidsPinHash') ? null : info('kids-nopin', fs.kidsNoPinTitle, fs.kidsNoPin, 'lock_open')
].filter(Boolean);

// Al abrir el menú de cuentas desde una cuenta Kids: el PIN de adulto (o el aviso
// de que falta) y, si vale, el menú.
const openAccountMenu = () => {
	unlockAdult();
	if (!router.back()) router.to('/home');
	setTimeout(() => shellApp()?.openAccount(), 400);
};

SCREENS.fluxerKidsAdult = {
	title: () => fs.kidsAdultTitle,
	entries: (page, view) => {
		const s = settings.all();
		if (!s.kidsPinHash) {
			return [
				text('kids-nopin', fs.kidsNoPin),
				buttonsBlock('fl-kids-go', [{sid: 'fl-kids-continue', label: fs.kidsContinue, primary: true, press: openAccountMenu}])
			];
		}
		const check = (pg) => {
			const now = settings.all();
			const waiting = lockoutRemaining(now, KIDS_PIN);
			if (waiting > 0) {
				view.pin = '';
				view.error = tooManyAttempts(waiting);
				pg.refresh();
				return;
			}
			if (!pinMatches(view.pin || '', {hash: now.kidsPinHash})) {
				const {wait, changes} = registerFailedAttempt(now, KIDS_PIN);
				settings.update(changes, {silent: true});
				view.pin = '';
				view.error = wait > 0 ? tooManyAttempts(wait) : $L('Incorrect PIN');
				pg.refresh();
				return;
			}
			settings.update(clearedLockout(KIDS_PIN), {silent: true});
			openAccountMenu();
		};
		return [
			text('kids-help', fs.kidsAdultHelp),
			inputBlock('fl-kids-in', {
				sid: 'fl-kids-pin',
				label: $L('PIN'),
				value: view.pin || '',
				placeholder: $L('4 digits'),
				secret: true,
				purpose: 'numeric',
				maxLength: 4,
				onDone: (value) => {
					view.pin = String(value || '').replace(/\D/g, '').slice(0, 4);
					view.error = '';
					page.refresh();
				}
			}),
			view.error ? text('kids-err', view.error, 'error') : null,
			buttonsBlock('fl-kids-btns', [{sid: 'fl-kids-unlock', label: $L('Unlock'), primary: true, press: check}])
		].filter(Boolean);
	}
};
