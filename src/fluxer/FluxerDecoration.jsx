// FluxerPlayer: los adornos de un tema Fluxer. Arriba del inicio, dos esquinas
// y una tira que se repite a lo ancho (las luces); encima del avatar, un adorno
// (un gorro…) y un aro. Nunca reciben el foco.
//
// Los pone el tema (fluxerThemePacks.js, ajuste fluxerDecoration) y el usuario
// los puede apagar en Ajustes › Tema (fluxerDecorations).

import { Show, createMemo, createSignal } from 'solid-js'
import { getRenderer } from '@solidtv/solid'
import * as settings from '../state/settings.js'
import { tx } from '../ui/fx.js'

const CONTAIN = { resizeMode: { type: 'contain' } }

/** La del tema puesto, si el usuario no la ha quitado. */
export const activeDecoration = () => (settings.get('fluxerDecorations') === false ? null : settings.get('fluxerDecoration') || null)

/** Arriba del inicio; [show] dice si se está arriba del todo. [left]: con el menú a la izquierda, esa esquina es suya. */
export function FluxerHomeDecoration(props) {
  const d = () => {
    const deco = activeDecoration()
    return deco && deco.home !== false ? deco : null
  }
  const corner = () => Math.round(250 * ((d() && d().scale) || 1))
  const strip = () => Math.min(Math.round(corner() * 0.34), 52)
  return (
    <view width={1920} height={corner()} alpha={d() && props.show ? (d().opacity || 1) : 0} y={props.show ? 0 : -30} transition={{ alpha: { duration: 250 }, y: { duration: 250, easing: 'ease-out' } }}>
      <Show when={d()} keyed>
        {(deco) => (
          <view>
            <Show when={deco.left && !props.left}>
              <view width={corner()} height={corner()} src={deco.left} textureOptions={CONTAIN} />
            </Show>
            <Show when={deco.right}>
              <view x={1920 - corner()} width={corner()} height={corner()} src={deco.right} textureOptions={CONTAIN} />
            </Show>
            <Show when={deco.top}>
              <view width={1920} height={strip()} src={deco.top} textureOptions={{ resizeMode: { type: 'cover', clipY: 0 } }} />
            </Show>
          </view>
        )}
      </Show>
    </view>
  )
}

/** Encima de un avatar redondo de [size] en (x, y): el aro (1,3 veces) y el adorno (vez y media, asomando por arriba). */
export function FluxerAvatarDecoration(props) {
  const d = () => {
    const deco = activeDecoration()
    return deco && (deco.avatar || deco.avatarFrame) ? deco : null
  }
  return (
    <view>
      <Show when={d()} keyed>
        {(deco) => {
          const s = props.size
          const ring = s * 1.3
          return (
            <view alpha={deco.opacity || 1}>
              <Show when={deco.avatarFrame}>
                <view x={props.x + (s - ring) / 2} y={props.y + (s - ring) / 2} width={ring} height={ring} src={deco.avatarFrame} textureOptions={CONTAIN} />
              </Show>
              <Show when={deco.avatar}>
                <view x={props.x - s * 0.25} y={props.y - s * 0.5} width={s * 1.5} height={s * 1.5} src={deco.avatar} textureOptions={CONTAIN} />
              </Show>
            </view>
          )
        }}
      </Show>
    </view>
  )
}

// ── Láminas: varias piezas en una sola imagen ──────────────────────────────

const sheets = {}
// Lo que mide la imagen, al saberlo; cada trozo se corta una sola vez.
const sheetOf = (url) => {
  if (sheets[url]) return sheets[url]
  const [size, setSize] = createSignal(null)
  const sheet = { size, parent: null, cuts: {} }
  const probe = new Image()
  probe.onload = () => setSize({ w: probe.naturalWidth, h: probe.naturalHeight })
  probe.src = url
  sheet.cut = (key, x, y, w, h) => {
    if (sheet.cuts[key]) return sheet.cuts[key]
    const manager = getRenderer().stage.txManager
    sheet.parent = sheet.parent || manager.createTexture('ImageTexture', { src: url })
    return (sheet.cuts[key] = manager.createTexture('SubTexture', { texture: sheet.parent, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }))
  }
  return (sheets[url] = sheet)
}

// Cuál le toca: siempre la misma a cada título, y nunca la de al lado.
const seedOf = (id, index) => {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (Math.imul(hash, 31) + id.charCodeAt(i)) & 0x3fffffff
  ;[0x45d9f3, 0x119de1].forEach((mix) => {
    hash = Math.imul(hash ^ (hash >> 15), mix) & 0x3fffffff
  })
  return (hash ^ (hash >> 15)) * 2 + (index % 2)
}

/** ¿Trae el tema piezas para las carátulas del inicio? Cuánto asoman por arriba. */
export const CARD_PIECE_UP = 48
export const cardPiecesOn = () => {
  const deco = activeDecoration()
  return !!(deco && deco.cards && deco.home !== false)
}

/** La pieza (nieve, telarañas…) que asoma por arriba de una carátula de `w` × `h`. Al ponerse apaisada se va. Props: id, index, w, h. */
export function FluxerCardPiece(props) {
  const piece = createMemo(() => {
    const deco = cardPiecesOn() && activeDecoration()
    if (!deco) return null
    const sheet = sheetOf(deco.cards)
    const size = sheet.size()
    if (!size) return null
    // Una debajo de otra, en huecos de 3:1.
    const cell = size.w / 3
    const count = Math.round(size.h / cell)
    if (!count) return null
    const seed = seedOf(String(props.id || ''), props.index || 0)
    const pairs = Math.floor(count / 2)
    const at = pairs ? (Math.floor(seed / 2) % pairs) * 2 + (seed % 2) : 0
    return sheet.cut(at, 0, at * cell, size.w, cell)
  })
  const w = () => props.w * 1.04
  const shown = () => Math.max(0, Math.min(1, (1.25 - props.w / props.h) / 0.35))
  return (
    <view>
      <Show when={piece()} keyed>
        {(texture) => <view x={(props.w - w()) / 2} y={(-w() / 3) * (80 / 128)} width={w()} height={w() / 3} texture={texture} alpha={shown()} />}
      </Show>
    </view>
  )
}

/** La pegatina del tema en la esquina de la carátula con el foco. Props: w, focused. */
export function FluxerFocusPiece(props) {
  const deco = () => {
    const d = activeDecoration()
    return d && d.focus ? d : null
  }
  return (
    <view>
      <Show when={deco()} keyed>
        {(d) => {
          const side = () => Math.min(props.w * 0.36, 64) * d.scale
          return (
            <view
              x={props.w - side() * 0.7}
              y={-side() * 0.3}
              width={side()}
              height={side()}
              pivot={0.5}
              src={d.focus}
              textureOptions={CONTAIN}
              alpha={props.focused ? d.opacity : 0}
              scale={props.focused ? 1 : 0.4}
              transition={tx({ scale: { duration: 220, easing: 'ease-out' }, alpha: { duration: 120 } })}
            />
          )
        }}
      </Show>
    </view>
  )
}

const MENU_ORDER = ['home', 'search', 'favorites', 'libraries', 'live_tv', 'calendar_month_rounded', 'settings']

/** El icono del menú `src`: el del tema si lo trae. Lo demás, como en un <view>. */
export function FluxerMenuIcon(props) {
  const themed = createMemo(() => {
    const deco = activeDecoration()
    const found = deco && deco.menuIcons && /nav_(\w+)\.webp/.exec(props.src || '')
    const slot = found ? MENU_ORDER.indexOf(found[1]) : -1
    if (slot < 0) return null
    const sheet = sheetOf(deco.menuIcons)
    const size = sheet.size()
    return size && size.w >= (slot + 1) * size.h ? sheet.cut(slot, slot * size.h, 0, size.h, size.h) : null
  })
  // Un poco más grande: los dibujos llevan margen.
  const big = () => props.size * 1.25
  return (
    <view x={props.x} y={props.y} width={props.size} height={props.size} transition={props.move}>
      <view width={props.size} height={props.size} src={props.src || undefined} alpha={props.src && !themed() ? 1 : 0} color={props.color} transition={props.tint} />
      <Show when={themed()} keyed>
        {(texture) => <view x={(props.size - big()) / 2} y={(props.size - big()) / 2} width={big()} height={big()} texture={texture} />}
      </Show>
    </view>
  )
}

/** El logo del tema o, si no trae, el de FluxerPlayer. Props: x, y, w, h, src. */
export function FluxerThemeLogo(props) {
  const own = () => (activeDecoration() || {}).logo
  return <view x={props.x} y={props.y} width={props.w} height={props.h} src={own() || props.src} textureOptions={CONTAIN} />
}
