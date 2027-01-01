// FluxerPlayer: los carteles de las páginas propias (sagas, plataformas, temáticas).
import { focusMs, slideMs } from '../ui/components/library/motion.js'
import { fitText } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { getServerUrl } from '../services/jellyfinApi.js'
import { getImageUrl } from '../utils/helpers.js'

export const TILE = { cols: 7, w: 256, h: 462, gap: 20 }

export const tileOpts = () => {
  const t = theme()
  return {
    cellW: 256, cellH: 462, padX: 10, padY: 12, cardW: 226, cardH: 339 + 70, posterH: 339, showText: true, ms: focusMs(200),
    slide: slideMs(200), artBg: t.os(0.05), mutedIcon: t.os(0.3), favY: 8, boldFont: uiFont('bold'), watchedBg: t.badgeWatched,
    onBadge: t.onBadge, tSize: 20, tY: 10, tLh: 33, sSize: 17, sY: 40, sLh: 33, loadingBg: t.os(0.07), titleColor: t.onSurface, subColor: t.os(0.6),
  }
}

export const itemImage = (it, type, tag, o) => getImageUrl(it._serverUrl || getServerUrl(), it.Id, type, { ...o, tag })

/** Un elemento del servidor como cartel de la rejilla. */
export const tileCard = (it, i, { subtitle = '', icon = 'lib_movie', badges = false } = {}) => {
  const tag = it.ImageTags && it.ImageTags.Primary
  const title = fitText(it.Name || '', 20, 'medium', 220)
  const data = it.UserData || {}
  return {
    key: `${it._serverId || ''}-${(it._fluxerSaga && it._fluxerSaga.id) || it.Id}-${i}`, idx: i, icon, title, titleFont: fontFor(title, 'medium'),
    subtitle, subtitleFont: fontFor(subtitle), fav: badges && !!data.IsFavorite, played: badges && !!data.Played, clip: null,
    image: it._fluxerPoster || (tag ? itemImage(it, 'Primary', tag, { maxHeight: 420, quality: 85 }) : ''),
    raw: it, seen: it._fluxerSeen || 0,
  }
}
