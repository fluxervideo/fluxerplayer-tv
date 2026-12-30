// FluxerPlayer: «Universos»: todos, cada uno con su imagen y su logo.
import { Show } from 'solid-js'
import FluxerGridPage from './FluxerGridPage.jsx'
import { fitText } from '../ui/components/library/measure.js'
import { slideMs } from '../ui/components/library/motion.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { tx } from '../ui/fx.js'
import { router } from '../app/router.js'
import { loadUniverses } from './fluxerUniverses.js'
import { fs } from './fluxerStrings.js'

const CLEAR = '#00000000'
const COVER = { resizeMode: { type: 'cover' } }
const CONTAIN = { resizeMode: { type: 'contain' } }
const CELL = { cols: 3, w: 600, h: 330, gap: 24 }
const W = 572
const H = 300

function UniverseTile(props) {
  const c = () => props.card || {}
  return (
    <view width={CELL.w} height={CELL.h}>
      <view x={10} y={12} width={W} height={H} pivot={0.5} scale={props.focused ? 1.03 : 1} transition={tx({ scale: { duration: 150 } })} onPointerClick={props.onPointerClick}>
        <view width={W} height={H} borderRadius={20} colorTop={theme().accentA(0.35)} colorBottom={theme().os(0.08)} />
        <view>
          <Show when={c().image} keyed>
            {(url) => <view width={W} height={H} borderRadius={20} src={url} textureOptions={COVER} />}
          </Show>
        </view>
        <view width={W} height={H} borderRadius={20} colorTop="#03081740" colorBottom="#030817eb" />
        <view>
          <Show when={c().logo} keyed fallback={
            <text fontFamily={c().titleFont} fontSize={40} x={W / 2} y={190} mountX={0.5} lineHeight={48} color="#ffffff">
              {c().title || ' '}
            </text>
          }>
            {(url) => <view x={(W - 340) / 2} y={118} width={340} height={118} src={url} textureOptions={CONTAIN} />}
          </Show>
        </view>
        <text fontFamily={uiFont()} fontSize={22} x={W / 2} y={252} mountX={0.5} lineHeight={28} color="#ffffffe0">
          {c().subtitle || ' '}
        </text>
        <view width={W} height={H} borderRadius={20} color={CLEAR} border={{ width: 4, color: props.focused ? hex(theme().focus) : 0 }} />
      </view>
    </view>
  )
}

const load = async () => ((await loadUniverses()) || []).map((u, i) => {
  const title = fitText(u.name, 40, 'bold', W - 40)
  return { key: `universe-${u.id}`, idx: i, title, titleFont: fontFor(title, 'bold'), subtitle: fs.universeCounts(u.movies, u.series), image: u.card.replace('/t/p/w1280/', '/t/p/w780/'), logo: u.logo, id: u.id }
})

export default (props) => (
  <FluxerGridPage
    page={props.page}
    title={fs.universes}
    empty={fs.noUniverses}
    cell={CELL}
    opts={{ ms: slideMs(200) }}
    tile={UniverseTile}
    load={load}
    onSelect={(card) => {
      router.to(`/fluxer/universe/${card.id}`)
    }}
  />
)
