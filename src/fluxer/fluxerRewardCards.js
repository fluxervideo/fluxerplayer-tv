// FluxerPlayer: los logros, los avatares y las recompensas como carteles de la
// rejilla (FluxerRewardTile.jsx), y la ventana con botones de cada uno.
import { fitText, textWidth } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { fs } from './fluxerStrings.js'
import { fluxerShow } from './fluxerCards.js'
import { tileOpts } from './fluxerTiles.js'

export const SQUARE = { cols: 7, w: 256, h: 340, gap: 20 }
// Los salvapantallas, apaisados.
export const WIDE = { cols: 4, w: 440, h: 330, gap: 20 }

export const squareOpts = () => ({ ...tileOpts(), cellH: 340, cardW: 226, posterH: 226, cardH: 226 + 70, boldFont: uiFont('bold') })
export const wideOpts = () => ({ ...tileOpts(), cellW: 440, cellH: 330, cardW: 410, posterH: 230, cardH: 230 + 70, boldFont: uiFont('bold') })

/**
 * `shape` 'circle' o 'wide'; `frame` (logros: el aro de su rareza, '' si no
 * tiene); `dim` si no se tiene; `badge` («Puesto», «Nuevo»).
 */
export const rewardCard = (key, i, { name, subtitle, image, raw, shape = 'circle', frame, dim = false, badge = '', icon = 'emoji_events' }) => {
  const title = fitText(name || '', 20, 'medium', 220)
  const sub = subtitle || ''
  return {
    key, idx: i, title, titleFont: fontFor(title, 'medium'), subtitle: sub, subtitleFont: fontFor(sub), image: image || '', raw,
    shape, frame, dim, badge, badgeW: badge ? Math.ceil(textWidth(badge, 17, 'bold')) + 28 : 0, icon,
  }
}

/** Una ventana con botones; responde con el id del pulsado ('cancel' si se cierra). */
export const askCard = (title, text, buttons, cancel = fs.close) =>
  new Promise((resolve) => {
    fluxerShow({ kind: 'card', title, text: text || ' ', buttons: [{ id: 'cancel', label: cancel, primary: !(buttons && buttons.length) }].concat(buttons || []), onAnswer: resolve })
  })

export const progressText = (it) => {
  const p = it.progress || {}
  return p.target > 0 ? `${Math.min(p.current || 0, p.target)}/${p.target}` : ''
}

/** Lo que lleva, de 0 a 1; null sin progreso. */
export const progressPart = (it) => {
  const p = it.progress || {}
  return p.target > 0 ? Math.min(1, (p.current || 0) / p.target) : null
}

/** La fecha en que lo consiguió, corta. */
export const earnedText = (it) => {
  const d = it.earned_at ? new Date(it.earned_at) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString() : ''
}
