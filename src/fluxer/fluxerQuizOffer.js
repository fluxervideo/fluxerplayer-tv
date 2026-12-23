// FluxerPlayer: si la cuenta abierta tiene Fluxer Quiz (lo dice «me»). Aparte,
// para que fluxerHub.js lo apunte sin dar la vuelta por fluxerQuiz.js.
import {createSignal} from 'solid-js';

const [offered, setOffered] = createSignal({});

/** Con cada «me» de `owner`. */
export const rememberQuiz = (owner, me) => {
	if (!owner || !me) return;
	const on = me.quiz === true;
	if (Boolean(offered()[owner]) !== on) setOffered({...offered(), [owner]: on});
};

export const quizOfferedTo = (owner) => Boolean(owner && offered()[owner]);
