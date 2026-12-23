// FluxerPlayer: Fluxer Quiz, la imagen «pixelada» que se va viendo mejor (como en
// Android): la misma imagen en cuadros cada vez más pequeños. Se hacen todas al
// cargar la pregunta, en un lienzo, recortada para llenar la caja. Si la imagen no
// deja leerse (otro servidor sin permiso), null: la pantalla la destapa por trozos.

// Cuadros de ancho en cada paso, de muy borrosa a casi nítida.
export const PIXEL_WIDTHS = [8, 12, 18, 26, 38, 56, 84]

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })

const noSmoothing = (ctx) => {
  ctx.imageSmoothingEnabled = false
  ctx.webkitImageSmoothingEnabled = false
  ctx.mozImageSmoothingEnabled = false
}

export const pixelSteps = async (url, w, h) => {
  if (!url || typeof document === 'undefined') return null
  try {
    const img = await loadImage(url)
    const iw = img.naturalWidth || img.width
    const ih = img.naturalHeight || img.height
    if (!iw || !ih) return null
    // Recorte para llenar w×h sin deformar.
    const scale = Math.max(w / iw, h / ih)
    const sw = w / scale
    const sh = h / scale
    const sx = (iw - sw) / 2
    const sy = (ih - sh) / 2
    const small = document.createElement('canvas')
    const big = document.createElement('canvas')
    big.width = w
    big.height = h
    const bctx = big.getContext('2d')
    const out = []
    for (let i = 0; i < PIXEL_WIDTHS.length; i++) {
      const cw = PIXEL_WIDTHS[i]
      const ch = Math.max(1, Math.round((cw * h) / w))
      small.width = cw
      small.height = ch
      const sctx = small.getContext('2d')
      sctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch)
      bctx.clearRect(0, 0, w, h)
      noSmoothing(bctx)
      bctx.drawImage(small, 0, 0, cw, ch, 0, 0, w, h)
      out.push(big.toDataURL('image/jpeg', 0.85))
    }
    return out
  } catch (e) {
    return null
  }
}

// El paso que toca con el tiempo que queda (de 1 a 0).
export const pixelStep = (left) => Math.max(0, Math.min(PIXEL_WIDTHS.length - 1, Math.floor((1 - left) * PIXEL_WIDTHS.length)))
