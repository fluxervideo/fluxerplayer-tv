// FluxerPlayer: Mis logros (modo Gaming), lo que en Android es su submenú y el
// resumen: lo que lleva puesto, cuánto lleva de logros y avatares, el título
// (izquierda y derecha para elegirlo) y lo que está a punto de conseguir.
import { For, Show, createSignal, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import { fontsReady } from '../ui/components/library/measure.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { focusNav, focusSideNav } from '../app/focus.js'
import { equipReward, loadRewards } from './fluxerGaming.js'
import { quizOffered } from './fluxerQuiz.js'
import { progressPart, progressText } from './fluxerRewardCards.js'
import { fluxerShow } from './fluxerCards.js'
import { useTrouble } from './fluxerTrouble.js'
import { fs } from './fluxerStrings.js'

const X = 100
const TOP = 420
const ROW_W = 860
const ROW_H = 86
const STEP = 100
const GOLD = '#ffc83cff'
const NEAR_X = 1060
const NEAREST = 6

const percent = (owned, total) => (total ? Math.floor((owned / total) * 100) : 0)

export default function FluxerRewardsHome(props) {
  const [data, setData] = createSignal(null)
  const [failed, setFailed] = createSignal(false)
  const [cur, setCur] = createSignal(0)
  const [focused, setFocused] = createSignal(false)
  const [titleAt, setTitleAt] = createSignal(0)
  let holder = null

  const titles = () => [{ id: null, title: fs.titleNone }].concat(((data() && data().achievements) || []).filter((a) => a.owned && a.title))
  const load = async () => {
    const d = await loadRewards()
    setFailed(!d)
    setData(d)
    if (d) {
      const at = titles().findIndex((t) => t.id === ((d.equipped || {}).title_id || null))
      setTitleAt(Math.max(0, at))
    }
  }
  const trouble = useTrouble(failed, () => load(), () => fs.rewardsFailed)
  onMount(async () => {
    await fontsReady()
    if (holder) holder.setFocus()
    load()
  })

  const avatars = () => (data() ? data().packs.flatMap((p) => p.avatars) : [])
  const worn = () => {
    const d = data()
    if (!d) return null
    const eq = d.equipped || {}
    const avatar = avatars().find((a) => a.id === eq.avatar_id) || null
    const badge = (eq.badges || [])[0] || null
    return { avatar, title: eq.title || '', badge, frame: badge ? badge.frame_url || d.frames[badge.rarity] || '' : '' }
  }
  const near = () => {
    const d = data()
    if (!d) return []
    return d.achievements.concat(avatars())
      .filter((it) => !it.owned && !it.secret && progressPart(it) != null && progressPart(it) > 0)
      .sort((a, b) => progressPart(b) - progressPart(a))
      .slice(0, NEAREST)
  }
  const count = (list) => {
    const owned = list.filter((a) => a.owned).length
    return { owned, total: list.length, part: list.length ? owned / list.length : 0 }
  }
  const rows = () => {
    const d = data()
    if (!d) return []
    const ach = count(d.achievements)
    const av = count(avatars())
    const out = [
      { id: 'achievements', title: fs.achievements, text: fs.rewardsCount(ach.owned, ach.total), part: ach.part, right: `${percent(ach.owned, ach.total)} %`, to: '/fluxer/rewards' },
      { id: 'avatars', title: fs.avatars, text: fs.rewardsCount(av.owned, av.total), part: av.part, right: `${percent(av.owned, av.total)} %`, to: '/fluxer/avatars' },
    ]
    if (titles().length > 1) out.push({ id: 'title', title: `${fs.titleLabel}: ${titles()[titleAt()].title}`, text: fs.titleChange, right: '‹ ›' })
    d.collection.filter((g) => g.items.length).forEach((g) => {
      out.push({ id: `col-${g.type}`, title: `${fs.rewardsMenu} · ${g.name}`, text: '', right: String(g.items.length), to: `/fluxer/collection/${g.type}` })
    })
    if (quizOffered()) out.push({ id: 'ranking', title: `${fs.quiz} · ${fs.quizRanking}`, text: '', right: '', to: '/fluxer/quiz/ranking' })
    return out
  }
  const current = () => rows()[cur()] || null

  const saveTitle = async () => {
    const t = titles()[titleAt()]
    if (await equipReward({ achievement_id: t.id })) return load()
    fluxerShow({ kind: 'card', title: fs.myAchievements, text: fs.hubUnavailable })
  }
  const side = (by) => {
    const row = current()
    if (!row || row.id !== 'title') return (by < 0 && focusSideNav()) || true
    setTitleAt((titleAt() + by + titles().length) % titles().length)
    return true
  }

  return (
    <view
      width={1920}
      height={1080}
      forwardFocus={() => {
        if (holder) holder.setFocus()
        return true
      }}
      onUp={() => {
        if (cur() > 0) setCur(cur() - 1)
        else focusNav()
        return true
      }}
      onDown={() => {
        if (cur() < rows().length - 1) setCur(cur() + 1)
        return true
      }}
      onLeft={() => side(-1)}
      onRight={() => side(1)}
      onEnter={() => {
        const row = current()
        if (!row) {
          if (failed()) load()
        } else if (row.id === 'title') saveTitle()
        else if (row.to) router.to(row.to)
        return true
      }}
      onBack={() => {
        router.back()
        return true
      }}
    >
      <view ref={(n) => (holder = n)} width={1} height={1} autofocus onFocusChanged={(f) => {
        setFocused(f)
        // Al volver de ponerse algo, al día.
        if (f && data()) load()
      }} />
      <view width={1920} height={1080} colorTl={theme().background} colorTr={theme().surface} colorBl={theme().surface} colorBr={theme().surface} />
      <text fontFamily={uiFont('bold')} fontSize={40} x={X} y={125} lineHeight={48} color={theme().onSurface}>
        {fs.myAchievements}
      </text>
      <Show when={data()}>
        <Show when={data().syncing}>
          <text fontFamily={uiFont()} fontSize={22} x={X} y={176} lineHeight={30} color={theme().os(0.65)}>
            {fs.rewardsSyncing}
          </text>
        </Show>
        <text fontFamily={uiFont('bold')} fontSize={26} x={X} y={215} lineHeight={34} color={theme().os(0.8)}>
          {fs.wearingNow}
        </text>
        <view x={X} y={262} width={ROW_W} height={130}>
          <view width={ROW_W} height={130} borderRadius={14} color={theme().os(0.06)} />
          <Show when={worn() && (worn().avatar || worn().title || worn().badge)} fallback={
            <text fontFamily={uiFont()} fontSize={24} x={28} y={65} mountY={0.5} maxWidth={ROW_W - 56} maxLines={2} color={theme().os(0.7)}>
              {fs.wearingNothing}
            </text>
          }>
            <Show when={worn().avatar && worn().avatar.image_url}>
              <view x={20} y={15} width={100} height={100} borderRadius={50} src={worn().avatar.image_url} />
            </Show>
            <text fontFamily={fontFor(worn().title || ' ', 'bold')} fontSize={30} x={worn().avatar ? 145 : 28} y={worn().badge ? 22 : 45} lineHeight={40} maxWidth={ROW_W - 330} maxLines={1} color={GOLD}>
              {worn().title || ' '}
            </text>
            <Show when={worn().badge}>
              <text fontFamily={fontFor(worn().badge.name)} fontSize={22} x={worn().avatar ? 145 : 28} y={72} lineHeight={30} maxWidth={ROW_W - 330} maxLines={1} color={theme().os(0.75)}>
                {`${fs.medal}: ${worn().badge.name}`}
              </text>
              <view x={ROW_W - 125} y={10} width={110} height={110}>
                <Show when={worn().badge.image_url}>
                  <view x={10} y={10} width={90} height={90} borderRadius={45} src={worn().badge.image_url} />
                </Show>
                <Show when={worn().frame}>
                  <view width={110} height={110} src={worn().frame} textureOptions={{ resizeMode: { type: 'contain' } }} />
                </Show>
              </view>
            </Show>
          </Show>
        </view>
        <For each={rows()}>
          {(row, i) => {
            const on = () => focused() && cur() === i()
            const ink = () => (on() ? theme().onFocus : theme().onSurface)
            return (
              <view x={X} y={TOP + i() * STEP} width={ROW_W} height={ROW_H} pivot={0.5} scale={on() ? 1.02 : 1} transition={tx({ scale: { duration: 160, easing: 'ease-out' } })}>
                <view width={ROW_W} height={ROW_H} borderRadius={14} color={on() ? theme().focus : theme().os(0.08)} />
                <text fontFamily={fontFor(row.title, 'bold')} fontSize={28} x={28} y={row.text ? 12 : 26} lineHeight={36} maxWidth={ROW_W - 200} maxLines={1} color={ink()}>
                  {row.title}
                </text>
                <Show when={row.text}>
                  <text fontFamily={fontFor(row.text)} fontSize={20} x={28} y={50} lineHeight={26} maxWidth={ROW_W - 200} maxLines={1} color={on() ? theme().onFocus : theme().os(0.65)}>
                    {row.text}
                  </text>
                </Show>
                <text fontFamily={uiFont('bold')} fontSize={26} x={ROW_W - 28} y={ROW_H / 2} mountX={1} mountY={0.5} color={ink()}>
                  {row.right || ' '}
                </text>
                <Show when={row.part != null}>
                  <view x={28} y={ROW_H - 10} width={ROW_W - 56} height={4} borderRadius={2} color={on() ? '#00000033' : theme().os(0.12)} />
                  <view x={28} y={ROW_H - 10} width={Math.max(4, (ROW_W - 56) * row.part)} height={4} borderRadius={2} color={on() ? theme().onFocus : GOLD} />
                </Show>
              </view>
            )
          }}
        </For>
        <Show when={near().length}>
          <text fontFamily={uiFont('bold')} fontSize={26} x={NEAR_X} y={215} lineHeight={34} color={theme().os(0.8)}>
            {fs.almostThere}
          </text>
          <For each={near()}>
            {(it, i) => (
              <view x={NEAR_X} y={262 + i() * 110} width={760} height={96}>
                <view width={760} height={96} borderRadius={14} color={theme().os(0.06)} />
                <Show when={it.image_url}>
                  <view x={14} y={13} width={70} height={70} borderRadius={35} src={it.image_url} alpha={0.6} />
                </Show>
                <text fontFamily={fontFor(it.name || '', 'medium')} fontSize={24} x={104} y={14} lineHeight={32} maxWidth={520} maxLines={1} color={theme().onSurface}>
                  {it.name || ''}
                </text>
                <text fontFamily={fontFor(it.description || it.how || '')} fontSize={19} x={104} y={46} lineHeight={26} maxWidth={520} maxLines={1} color={theme().os(0.6)}>
                  {it.description || it.how || ' '}
                </text>
                <text fontFamily={uiFont('bold')} fontSize={22} x={740} y={34} mountX={1} mountY={0.5} color={theme().os(0.85)}>
                  {progressText(it)}
                </text>
                <view x={104} y={80} width={636} height={4} borderRadius={2} color={theme().os(0.12)} />
                <view x={104} y={80} width={Math.max(4, 636 * progressPart(it))} height={4} borderRadius={2} color={GOLD} />
              </view>
            )}
          </For>
        </Show>
      </Show>
      <Show when={!data() && !failed()}>
        <Spinner x={928} y={560} size={64} />
      </Show>
      <Show when={failed()}>
        <text fontFamily={uiFont()} fontSize={26} x={960} y={560} mountX={0.5} color={theme().os(0.6)}>
          {trouble()}
        </text>
      </Show>
    </view>
  )
}
