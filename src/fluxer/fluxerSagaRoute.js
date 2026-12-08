// FluxerPlayer: la página de una saga ({id, tmdbId}: la película por la que se entra).
export const sagaPath = (saga) => `/fluxer/saga/${saga.id}/${saga.tmdbId}`;
