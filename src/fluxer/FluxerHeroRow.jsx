// FluxerPlayer: los destacados puestos como una fila más del Inicio nuevo. Props como las de MediaRow.
import { Dynamic } from '@solidtv/solid'
import { barComponent } from '../ui/components/home/bars.js'
import { SHOWCASE_H } from './FluxerShowcase.jsx'

/** La fila, con los títulos y lo que abre cada uno. */
export const heroRow = (hero) => {
  const h = hero.style === 'showcase' ? SHOWCASE_H : hero.style === 'banner' ? 556 : 1080
  return {
    key: 'fluxer-hero', id: 'fluxer-hero', title: '', items: hero.items, cards: [], seeAll: null, fluxerHero: hero, look: hero.look, band: false,
    box: { titleY: 0, subtitleY: 0, scrollerY: 0, cardsY: 0, laneH: h, panelY: 0, h: h + 30, top: 0 },
  }
}

export default function FluxerHeroRow(props) {
  const hero = () => props.row.fluxerHero
  let bar
  return (
    <view
      ref={(n) => {
        n.focusIndex = () => {}
        n.cur = () => 0
        if (props.ref) props.ref(n)
      }}
      y={props.y || 0}
      width={1920}
      height={props.box.h}
      forwardFocus={() => {
        if (bar) bar.setFocus()
        return !!bar
      }}
      onFocusChanged={(has) => has && props.onRowFocus && props.onRowFocus({ raw: {} }, props.row.key, 0)}
    >
      <Dynamic component={barComponent(hero().style, hero().tree)} ref={(n) => (bar = n)} items={hero().items} rowPeek={0} tree={hero().tree} alpha={1} onBarInfo={hero().onBarInfo} onBarPlay={hero().onBarPlay} />
    </view>
  )
}
