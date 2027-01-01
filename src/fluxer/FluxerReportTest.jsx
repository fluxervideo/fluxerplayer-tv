// FluxerPlayer: al reportar un corte se ofrece medir la conexión, y el resultado va con el reporte. Siempre se
// puede enviar sin él. `send(idDelTest)`, `sending`, `onExit` y `before()`, que deja de descargar lo que se ve.
import { Show, createSignal, onCleanup } from 'solid-js'
import Dialog from '../ui/components/Dialog.jsx'
import { testForReport } from './fluxerSpeedTest.js'
import { fs } from './fluxerStrings.js'

const mbps = (v) => `${Number(v).toFixed(v < 10 ? 1 : 0)} Mbps`

export default function FluxerReportTest(props) {
  const [step, setStep] = createSignal('offer')
  const [result, setResult] = createSignal(null)
  const [error, setError] = createSignal('')
  const [live, setLive] = createSignal({ fraction: 0, speed: null })
  const signal = {}
  const stop = () => {
    signal.left = true
    if (signal.stop) signal.stop()
  }
  onCleanup(stop)
  const run = async () => {
    setStep('testing')
    setResult(null)
    setLive({ fraction: 0, speed: null })
    let out = null
    let why = ''
    try {
      if (props.before) await props.before()
      out = await testForReport(props.item, signal, (fraction, speed) => !signal.left && setLive({ fraction, speed }))
    } catch (e) {
      why = (e && e.data && e.data.message) || ''
    }
    if (signal.left) return
    setResult(out)
    setError(why || (out && out.error) || fs.speedTestUnavailable)
    setStep(out && out.status === 'done' ? 'result' : 'failed')
  }
  const verdict = () => (result() || {}).verdict
  const low = () => verdict() === 'insufficient' || verdict() === 'tight'
  const title = () => {
    if (step() === 'offer') return fs.reportTestOffer
    if (step() === 'testing') return fs.speedTest
    if (step() === 'failed') return fs.speedTestFailed
    return verdict() === 'insufficient' ? fs.reportTestLow : low() ? fs.reportTestTight : fs.reportTestGood
  }
  const message = () => {
    if (props.sending) return fs.reportSending
    if (step() === 'offer') return fs.reportTestOfferHelp
    if (step() === 'testing') return `${Math.round(live().fraction * 100)} %${live().speed ? `  ·  ${mbps(live().speed)}` : ''}\n\n${fs.speedTestDontLeave}`
    if (step() === 'failed') return `${error()}\n\n${fs.reportTestFailedHelp}`
    const r = result()
    const numbers = typeof r.avg_mbps === 'number' ? fs.reportTestNumbers(mbps(r.avg_mbps), typeof r.needed_mbps === 'number' ? mbps(r.needed_mbps) : '', r.is_sample_video === true) : ''
    return [numbers, low() ? fs.reportTestAdvice : fs.reportTestGoodHelp].filter(Boolean).join('\n\n')
  }
  const buttons = () => {
    if (step() === 'offer') return [{ id: 'send', label: fs.reportTestSkip }, { id: 'run', label: fs.reportTestRun, primary: true }]
    if (step() === 'testing') return [{ id: 'cancel', label: fs.reportTestExit }]
    const again = low() || step() === 'failed'
    return [
      { id: 'cancel', label: fs.reportTestExit },
      again && { id: 'run', label: fs.reportTestRepeat },
      { id: 'send', label: again ? fs.reportSendAnyway : fs.reportSend, primary: true },
    ].filter(Boolean)
  }
  // Cada paso es otro diálogo: el botón principal, elegido.
  return (
    <view width={1920} height={1080}>
      <Show when={step()} keyed>
        <Dialog
          ref={props.ref}
          title={title()}
          message={message()}
          buttons={buttons()}
          start={Math.max(0, buttons().findIndex((b) => b.primary))}
          onDialog={(id) => {
            if (props.sending) return
            if (id === 'run') run()
            else if (id === 'send') props.send(result() && result().id)
            else props.onExit()
          }}
        />
      </Show>
    </view>
  )
}
