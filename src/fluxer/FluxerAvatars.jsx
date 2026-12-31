// FluxerPlayer: Mis avatares (modo Gaming), por packs. Uno conseguido se
// puede llevar: el Hub lo pone de foto del usuario.
import { createSignal } from 'solid-js'
import FluxerGridPage from './FluxerGridPage.jsx'
import FluxerRewardTile from './FluxerRewardTile.jsx'
import { equipReward, loadRewards, rewardsSeen, packCount } from './fluxerGaming.js'
import { SQUARE, askCard, progressText, rewardCard, squareOpts } from './fluxerRewardCards.js'
import { fluxerShow } from './fluxerCards.js'
import { fs } from './fluxerStrings.js'

export default function FluxerAvatars(props) {
  const [note, setNote] = createSignal('')
  let data = null
  const load = async () => {
    data = await loadRewards()
    if (data) rewardsSeen() // Ya las ha visto: el Hub deja de contarlas como nuevas.
    if (!data) {
      setNote('')
      return []
    }
    setNote(data.syncing ? fs.rewardsSyncing : data.packs.map((p) => `${p.name} ${packCount(p)}`).join('  ·  '))
    const worn = (data.equipped || {}).avatar_id
    const cards = []
    data.packs.forEach((p) => p.avatars.forEach((a) => {
      const hidden = a.secret && !a.owned
      const subtitle = a.owned ? p.name : progressText(a) || p.name
      cards.push(rewardCard(`av-${a.id}`, cards.length, {
        name: hidden ? fs.avatarSecret : a.name, subtitle, image: hidden ? '' : a.image_url, raw: { ...a, pack: p.name },
        dim: !a.owned, badge: a.owned && a.id === worn ? fs.wearing : a.new ? fs.rewardNew : '', icon: hidden ? 'lock' : 'face',
      }))
    }))
    return cards
  }
  const select = async (card) => {
    const a = card.raw
    if (a.secret && !a.owned) {
      await askCard(fs.avatarSecret, fs.secretAchievementHint)
      return false
    }
    const how = !a.owned ? a.how || fs.avatarNotByWatching : a.source === 'gift' ? fs.avatarFromGift : a.source === 'admin' ? fs.avatarFromFluxer : a.how
    const text = [a.pack, how, a.owned ? '' : progressText(a)].filter(Boolean).join('\n\n')
    if (!a.owned) {
      await askCard(a.name, text)
      return false
    }
    const worn = data && (data.equipped || {}).avatar_id === a.id
    const id = await askCard(a.name, text, [{ id: 'wear', label: worn ? fs.avatarTakeOff : fs.avatarWear, primary: true }])
    if (id !== 'wear') return false
    if (await equipReward({ avatar_id: worn ? null : a.id })) return true
    fluxerShow({ kind: 'card', title: fs.myAvatars, text: fs.hubUnavailable })
    return false
  }
  return (
    <FluxerGridPage
      page={props.page}
      title={fs.myAvatars}
      note={note()}
      empty={fs.rewardsFailed}
      cell={SQUARE}
      opts={squareOpts()}
      tile={FluxerRewardTile}
      load={load}
      onSelect={select}
    />
  )
}
