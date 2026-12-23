// FluxerPlayer: las portadas de los documentos (PDF), por su id de extra. Aparte
// de fluxerDocuments.js para que utils/helpers.js no cargue el Hub.

export const DOCUMENT_PREFIX = 'fluxerdoc-';
export const documentCovers = new Map();

/** La portada de un documento, o undefined si [itemId] no es un documento. */
export const documentCover = (itemId) => (typeof itemId === 'string' && itemId.startsWith(DOCUMENT_PREFIX) ? documentCovers.get(itemId) || null : undefined);
