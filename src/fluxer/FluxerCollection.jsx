// FluxerPlayer: Recompensas (modo Gaming): lo que ha ganado de un tipo
// (`type`: avatar o screensaver), con lo que se puede hacer con cada cosa.
import { createSignal } from 'solid-js'
import * as settings from '../state/settings.js'
import FluxerGridPage from './FluxerGridPage.jsx'
import FluxerRewardTile from './FluxerRewardTile.jsx'
import { equipReward, loadRewards } from './fluxerGaming.js'
import { SQUARE, WIDE, askCard, earnedText, rewardCard, squareOpts, wideOpts } from './fluxerRewardCards.js'
import { loadSaverVideos, saverCategoryOf, saverVideoId } from './fluxerSaver.js'
import { fluxerShow } from './fluxerCards.js'
import { fs } from './fluxerStrings.js'

const saverInUse = (id) => {
  const s = settings.all()
  return s.screensaverEnabled !== false && s.fluxerSaver === 'videos' && saverVideoId(s) === id
}

export default function FluxerCollection(props) {
  const type = () => props.type || 'avatar'
  const wide = () => type() === 'screensaver'
  const [title, setTitle] = createSignal(type() === 'screensaver' ? fs.screensavers : fs.avatars)
  let data = null
  const load = async () => {
    data = await loadRewards()
    const group = data && data.collection.find((g) => g.type === type())
    if (!group) return []
    setTitle(`${fs.rewardsMenu} · ${group.name}`)
    const worn = (data.equipped || {}).avatar_id
    return group.items.map((it, i) => {
      const used = type() === 'screensaver' ? it.youtube_id && saverInUse(it.youtube_id) : it.id === worn
      return rewardCard(`col-${type()}-${it.id}-${i}`, i, {
        name: it.name, subtitle: it.detail || earnedText(it), image: it.image_url, raw: it, shape: group.shape === 'wide' ? 'wide' : 'circle',
        badge: used ? fs.wearing : it.new ? fs.rewardNew : '', icon: wide() ? 'movie' : 'face',
      })
    })
  }
  const useSaver = async (id) => {
    let category = saverCategoryOf(id)
    if (!category) {
      await loadSaverVideos().catch(() => {})
      category = saverCategoryOf(id)
    }
    if (!category) return false
    settings.update({ screensaverEnabled: true, fluxerSaver: 'videos', fluxerSaverCategory: category, fluxerSaverVideo: id })
    return true
  }
  const select = async (card) => {
    const it = card.raw
    const text = [it.detail, earnedText(it)].filter(Boolean).join('\n\n')
    if (type() === 'screensaver') {
      if (!it.youtube_id) return askCard(it.name, text).then(() => false)
      if (saverInUse(it.youtube_id)) return askCard(it.name, [text, fs.screensaverInUse].filter(Boolean).join('\n\n')).then(() => false)
      const id = await askCard(it.name, text, [{ id: 'use', label: fs.screensaverUse, primary: true }])
      if (id !== 'use') return false
      if (await useSaver(it.youtube_id)) return true
    } else {
      const worn = data && (data.equipped || {}).avatar_id === it.id
      const id = await askCard(it.name, text, [{ id: 'wear', label: worn ? fs.avatarTakeOff : fs.avatarWear, primary: true }])
      if (id !== 'wear') return false
      if (await equipReward({ avatar_id: worn ? null : it.id })) return true
    }
    fluxerShow({ kind: 'card', title: fs.rewardsMenu, text: fs.hubUnavailable })
    return false
  }
  return (
    <FluxerGridPage
      page={props.page}
      title={title()}
      empty={fs.rewardsNone}
      cell={wide() ? WIDE : SQUARE}
      opts={wide() ? wideOpts() : squareOpts()}
      tile={FluxerRewardTile}
      load={load}
      onSelect={select}
    />
  )
}
