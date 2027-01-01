// FluxerPlayer: la etiqueta «CAT», con las cuatro barras, de lo que está en catalán. Props: `x`, `y`, `h`, `outlined` (con borde, sobre el amarillo del 4K).
import { Index } from 'solid-js'
import { hex } from '../ui/color.js'

const YELLOW = '#ffc91fff'
const INK = '#3a2500ff'
const RED = '#da121aff'

export const catalanWidth = (h) => Math.round(h * 2.8)

export default function FluxerCatalan(props) {
  const h = () => props.h
  return (
    <view
      x={props.x || 0}
      y={props.y || 0}
      width={catalanWidth(h())}
      height={h()}
      borderRadius={Math.round(h() * 0.2)}
      color={YELLOW}
      border={{ width: props.outlined ? 1.5 : 0, color: hex(INK) }}
    >
      <text fontFamily="roboto-bold" fontSize={h() * 0.72} lineHeight={h() * 0.86} x={h() * 0.28} y={h() * 0.09} color={INK}>
        CAT
      </text>
      <Index each={[0, 1, 2, 3]}>
        {(i) => <view x={h() * 1.84} y={h() * (0.24 + 0.145 * i())} width={h() * 0.68} height={Math.max(1, h() * 0.085)} color={RED} />}
      </Index>
    </view>
  )
}
