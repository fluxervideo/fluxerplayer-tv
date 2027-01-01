// FluxerPlayer: el logo de lo que se ve, unos segundos arriba a la izquierda al empezar. Con los controles ya sale en ellos.
import { Show, createEffect, createSignal, on, onCleanup } from 'solid-js'
import { tx } from '../ui/fx.js'

const SHOW_MS = 7000
const LOGO = { resizeMode: { type: 'contain', x: 0, y: 0 } }

/** `id`: lo que se ve; `playing`: ya se ve; `hidden`: hay otra cosa encima. */
export default function FluxerPlayerLogo(props) {
  const [up, setUp] = createSignal(false)
  let timer = null
  let shown = ''
  onCleanup(() => clearTimeout(timer))
  createEffect(on(() => [props.id, props.playing], ([id, playing]) => {
    if (!id || !playing || id === shown) return
    shown = id
    setUp(true)
    clearTimeout(timer)
    timer = setTimeout(() => setUp(false), SHOW_MS)
  }))
  return (
    <view width={1920} height={1080} alpha={up() && !props.hidden ? 1 : 0} transition={tx({ alpha: { duration: 400 } })}>
      <Show when={props.logo} keyed>
        {(url) => (
          <view width={1920} height={300}>
            <view width={1920} height={300} colorTop="#00000088" colorBottom="#00000000" />
            <view x={84} y={65} width={500} height={130} src={url} textureOptions={LOGO} />
          </view>
        )}
      </Show>
    </view>
  )
}
