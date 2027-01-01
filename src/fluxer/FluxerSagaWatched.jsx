// FluxerPlayer: «Marcar como vistas» en una saga: enseña las que faltan por marcar y pregunta antes.
import { createSignal, onCleanup, onMount } from 'solid-js'
import Dialog from '../ui/components/Dialog.jsx'
import { toast } from '../state/store.js'
import { markWatched } from './fluxerSagaWatched.js'
import { fs } from './fluxerStrings.js'

const SHOWN = 12

const nameOf = (it) => `${it.Name || ''}${it.ProductionYear ? ` (${it.ProductionYear})` : ''}${it.Type === 'Series' ? ` · ${fs.posterKinds.series}` : ''}`

export default function FluxerSagaWatched(props) {
  const [pending, setPending] = createSignal(null)
  const [loading, setLoading] = createSignal(true)
  const [done, setDone] = createSignal(-1)
  const [failed, setFailed] = createSignal(0)
  let gone = false
  onCleanup(() => (gone = true))
  onMount(async () => {
    const items = await Promise.resolve(props.load()).catch(() => null)
    if (gone) return
    setPending(items && items.filter((it) => !(it.UserData && it.UserData.Played)))
    setLoading(false)
  })
  const marking = () => done() >= 0
  const ready = () => !!pending() && pending().length > 0
  const text = () => {
    if (loading()) return fs.loading
    if (!pending()) return fs.sagaLoadFailed
    if (!ready()) return fs.sagaAllWatched
    if (marking()) return fs.sagaMarking(done(), pending().length)
    const series = pending().filter((it) => it.Type === 'Series').length
    const list = pending().slice(0, SHOWN).map(nameOf)
    if (pending().length > SHOWN) list.push(fs.sagaMarkMore(pending().length - SHOWN))
    return [failed() ? fs.sagaMarkFailed(failed()) : fs.sagaMarkQuestion(pending().length - series, series), list.join('\n'), series && fs.sagaMarkEpisodes].filter(Boolean).join('\n\n')
  }
  const buttons = () => {
    if (marking()) return []
    return ready() ? [{ id: 'cancel', label: fs.cancel }, { id: 'yes', label: fs.sagaMarkYes, primary: true }] : [{ id: 'cancel', label: fs.back }]
  }
  const mark = async () => {
    const all = pending()
    setDone(0)
    const left = await markWatched(all, (n) => !gone && setDone(n))
    if (gone) return
    if (!left.length) {
      toast(fs.sagaMarked(all.length))
      return props.onDone()
    }
    setFailed(left.length)
    setPending(left)
    setDone(-1)
  }
  return (
    <Dialog
      ref={props.ref}
      title={props.title}
      message={text()}
      buttons={buttons()}
      onDialog={(id) => {
        if (marking()) return
        if (id === 'yes') mark()
        else props.onDone()
      }}
    />
  )
}
