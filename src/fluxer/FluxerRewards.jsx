// FluxerPlayer: Mis logros (modo Gaming). Al pulsar uno conseguido se puede
// llevar su título o ponerlo de medalla.
import { createSignal } from 'solid-js'
import FluxerGridPage from './FluxerGridPage.jsx'
import FluxerRewardTile from './FluxerRewardTile.jsx'
import { equipReward, loadRewards, rewardsSeen } from './fluxerGaming.js'
import { SQUARE, askCard, progressText, rewardCard, squareOpts } from './fluxerRewardCards.js'
import { fluxerShow } from './fluxerCards.js'
import { fs } from './fluxerStrings.js'

export default function FluxerRewards(props) {
  const [note, setNote] = createSignal('')
  let data = null
  const load = async () => {
    data = await loadRewards()
    if (data) rewardsSeen() // Ya las ha visto: el Hub deja de contarlas como nuevas.
    if (!data) {
      setNote('')
      return []
    }
    const all = data.achievements
    const owned = all.filter((a) => a.owned).length
    setNote(data.syncing ? fs.rewardsSyncing : fs.rewardsCount(owned, all.length))
    // Por grupos, en el orden del Hub; los sin grupo, al final.
    const order = new Map(data.groups.map((g, i) => [g.id, i]))
    const pos = (a) => (order.has(a.group_id) ? order.get(a.group_id) : order.size)
    const sorted = all.map((a, i) => [a, i]).sort((x, y) => pos(x[0]) - pos(y[0]) || x[1] - y[1]).map((x) => x[0])
    const eq = data.equipped || {}
    const badges = (eq.badges || []).map((b) => b.id)
    const groupName = new Map(data.groups.map((g) => [g.id, g.name]))
    return sorted.map((a, i) => {
      const hidden = a.secret && !a.owned
      const worn = a.owned && (eq.title_id === a.id || badges.includes(a.id))
      const subtitle = a.owned ? groupName.get(a.group_id) || fs.rewardEarned : progressText(a) || fs.rewardPending
      return rewardCard(`ach-${a.id}`, i, {
        name: hidden ? fs.secretAchievement : a.name, subtitle, image: hidden ? '' : a.image_url, raw: a,
        frame: hidden ? '' : data.frames[a.rarity] || '', dim: !a.owned, badge: worn ? fs.wearing : a.new ? fs.rewardNew : '', icon: hidden ? 'lock' : 'emoji_events',
      })
    })
  }
  const select = async (card) => {
    const a = card.raw
    if (a.secret && !a.owned) {
      await askCard(fs.secretAchievement, fs.secretAchievementHint)
      return false
    }
    const text = [a.description, a.owned ? '' : progressText(a)].filter(Boolean).join('\n\n')
    if (!a.owned) {
      await askCard(a.name, text)
      return false
    }
    const eq = (data && data.equipped) || {}
    const titled = eq.title_id === a.id
    const badged = (eq.badges || []).some((b) => b.id === a.id)
    const buttons = []
    if (a.title) buttons.push({ id: 'title', label: titled ? fs.takeOffTitle : fs.wearTitle(a.title), primary: true })
    buttons.push({ id: 'badge', label: badged ? fs.takeOffBadge : fs.wearBadge, primary: !a.title })
    const id = await askCard(a.name, text, buttons)
    if (id !== 'title' && id !== 'badge') return false
    const body = id === 'title' ? { achievement_id: titled ? null : a.id } : { badges: badged ? [] : [a.id] }
    if (await equipReward(body)) return true
    fluxerShow({ kind: 'card', title: fs.myAchievements, text: fs.hubUnavailable })
    return false
  }
  return (
    <FluxerGridPage
      page={props.page}
      title={fs.achievements}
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
