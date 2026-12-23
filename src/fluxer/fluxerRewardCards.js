// FluxerPlayer: los logros y los avatares como carteles cuadrados de la rejilla.
import { fitText } from '../ui/components/library/measure.js'
import { fontFor } from '../ui/text.js'
import { fs } from './fluxerStrings.js'
import { fluxerShow } from './fluxerCards.js'
import { tileOpts } from './fluxerTiles.js'

export const SQUARE = { cols: 7, w: 256, h: 340, gap: 20 }

export const squareOpts = () => ({ ...tileOpts(), cellH: 340, cardW: 226, posterH: 226, cardH: 226 + 70 })

export const rewardCard = (key, i, { name, subtitle, image, raw }) => {
  const title = fitText(name || '', 20, 'medium', 220)
  const sub = subtitle || ''
  return {
    key, idx: i, icon: 'lib_movie', title, titleFont: fontFor(title, 'medium'), subtitle: sub, subtitleFont: fontFor(sub),
    fav: false, played: false, clip: null, image: image || '', raw,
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
