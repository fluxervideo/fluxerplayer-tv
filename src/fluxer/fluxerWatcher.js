// FluxerPlayer: cada cierto tiempo, el inicio, los servidores y los avisos de la cuenta al día.
import {syncCompanions} from './fluxerCompanions.js';
import {fluxerShow} from './fluxerCards.js';
import {hubAcknowledgeNotice, hubMe} from './fluxerHub.js';
import {refreshHubHome} from './fluxerHubHome.js';
import {askSetupOnce} from './fluxerSetup.js';
import {refreshThemePacks, watchThemeDay} from './fluxerThemePacks.js';
import {loadSeen, noticesFor, saveSeen, settleNotice} from './fluxerNotices.js';
import {fs} from './fluxerStrings.js';
import {installRewards, tellRewards} from './fluxerGaming.js';

const FIRST = 8000;
const EVERY = 30 * 60 * 1000;
const RETRY = 60 * 1000;

let timer = null;

/** `ready` dice si ahora se puede enseñar algo; `reload` vuelve a leer las bibliotecas. */
export const startWatcher = ({ready, reload}) => {
	clearTimeout(timer);
	// Tras un vídeo, las recompensas que haya dado se preguntan aparte.
	installRewards(async () => {
		if (ready()) await tellRewards(await hubMe({fresh: true}));
	});
	const check = async () => {
		let next = EVERY;
		try {
			if (!ready()) {
				next = RETRY;
			} else {
				await refreshHubHome();
				refreshThemePacks().catch(() => {});
				watchThemeDay();
				const me = await hubMe({fresh: true});
				if (await syncCompanions()) reload();
				if (!me) {
					next = EVERY;
				} else if (!ready()) {
					next = RETRY;
				} else {
					await askSetupOnce();
					const seen = await loadSeen();
					noticesFor(me, seen).forEach((notice) => fluxerShow({
						kind: 'card',
						sound: 'notice',
						title: notice.title,
						text: notice.text,
						action: notice.action,
						portal: notice.action && notice.plansUrl ? 'plans' : null,
						timeout: true,
						buttons: [{id: 'cancel', label: fs.later}, {id: 'discard', label: fs.discard, primary: !notice.action}]
							.concat(notice.action && notice.plansUrl ? [{id: 'action', label: notice.action, primary: true}] : []),
						onAnswer: (id) => {
							if (settleNotice(seen, notice, id) && notice.acknowledge) hubAcknowledgeNotice(notice.acknowledge);
							saveSeen(seen);
						}
					}));
					await tellRewards(me);
				}
			}
		} catch (e) {
			console.warn('[fluxer] avisos', e);
		}
		timer = setTimeout(check, next);
	};
	timer = setTimeout(check, FIRST);
};
