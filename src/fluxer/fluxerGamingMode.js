// FluxerPlayer: si el modo Gaming está puesto, con los ajustes ya juntados. Sin
// importar nada, para que lo lean los ajustes sin dar la vuelta (fluxerGaming.js).
export const GAMING_KEY = 'fluxerGamingMode';

/** Encendido mientras no se elija otra cosa; las cuentas Fluxer Kids no lo tienen. */
export const gamingOn = (s) => s[GAMING_KEY] !== false && !(s.kidsModeEnabled === true && s.fluxerKidsOwner);
