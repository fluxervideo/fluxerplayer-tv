// FluxerPlayer: la fila de publicidad del inicio: una imagen entera y centrada. Props como las de MediaRow.
import { createSignal } from 'solid-js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'

export default function FluxerAdRow(props) {
  const [focused, setFocused] = createSignal(false)
  const ad = () => props.row.fluxerAd
  const left = () => props.look.inset + (1920 - props.look.inset - 60 - props.box.adW) / 2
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
      onFocusChanged={(has) => {
        setFocused(has)
        if (has && props.onRowFocus) props.onRowFocus({ raw: {} }, props.row.key, 0)
      }}
      onLeft={() => !props.leftNav}
      onRight={() => true}
      onEnter={() => true}
    >
      <view x={left()} y={10} width={props.box.adW} height={props.box.adH} borderRadius={12} src={ad().image} textureOptions={{ resizeMode: { type: 'contain' } }} />
      <view x={left()} y={10} width={props.box.adW} height={props.box.adH} borderRadius={12} color="#00000000" border={{ width: 3, color: focused() ? hex(theme().focus) : 0 }} />
    </view>
  )
}
