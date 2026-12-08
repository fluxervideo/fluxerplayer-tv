// FluxerPlayer: la cuenta de Fluxer en el móvil, con un QR ya con la sesión iniciada.
import {FLUXER_HUB_URL} from './fluxerConfig.js';
import {fluxerShow} from './fluxerCards.js';
import {hubPortalLink} from './fluxerHub.js';
import {fs} from './fluxerStrings.js';

const PATHS = {plans: '/portal/planes', account: '/portal/cuenta', support: '/portal/cuenta?tab=Soporte'};

export const showQr = (title, url, hint = '') => {
	const clean = url.replace(/^https?:\/\//, '').split('?')[0];
	fluxerShow({kind: 'qr', title, url, shown: hint ? `${clean}\n${hint}` : clean});
};

/** `to`: plans, account o support. */
export const openPortal = async (to, title) => {
	const url = await hubPortalLink(to).catch(() => null);
	showQr(title, url || `${FLUXER_HUB_URL}${PATHS[to] || '/portal'}`, url ? fs.portalLinkHint : '');
};
