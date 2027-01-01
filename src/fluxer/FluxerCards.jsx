// FluxerPlayer: avisos de la cuenta, QR del portal y «Reportar un problema».
import { Index, Match, Show, Switch, createEffect, createSignal, on, onCleanup } from 'solid-js'
import { activeElement } from '@solidtv/solid'
import Dialog from '../ui/components/Dialog.jsx'
import Keyboard from '../ui/components/Keyboard.jsx'
import CoreDialog from '../ui/components/shell/CoreDialog.jsx'
import QrLinkDialog from '../ui/components/shell/QrLinkDialog.jsx'
import { coreFrame } from '../ui/components/shell/coreFrame.js'
import { roboto } from '../ui/components/shell/MessageMarkdown.js'
import { OverNav } from '../ui/layers.jsx'
import { openNativeInput, usesNativeKeyboard } from '../ui/components/account/nativeInput.js'
import { theme } from '../ui/theme.js'
import { isInside } from '../app/PageStack.jsx'
import { shell, shellApp } from '../state/shell/shellState.js'
import { toast } from '../state/store.js'
import { closeCard, currentCard } from './fluxerCards.js'
import { hubReport } from './fluxerHub.js'
import { openPortal } from './fluxerPortal.js'
import { SPEED_SYMPTOMS, SYMPTOMS, reportBody, reportTitle } from './fluxerReport.js'
import ItemMenu from '../ui/components/modals/ItemMenu.jsx'
import { detailTokens } from '../pages/Details/modern/tokens.js'
import FluxerReportTest from './FluxerReportTest.jsx'
import FluxerGear from './FluxerGear.jsx'
import FluxerSagaWatched from './FluxerSagaWatched.jsx'
import { fs } from './fluxerStrings.js'

const ROW_H = 72
// Las informativas se van solas.
const AUTO_CLOSE_MS = 10000

function Report(props) {
  const [cur, setCur] = createSignal(0)
  const [sending, setSending] = createSignal(false)
  // El síntoma con el que se ofrece el test de velocidad.
  const [testing, setTesting] = createSignal('')
  const frame = () => coreFrame({ title: fs.reportProblem, subtitle: reportTitle(props.item), wide: true, bodyH: SYMPTOMS.length * ROW_H, cancel: false })
  let root
  let kb
  let text = ''
  const send = async (symptom, comment, testId) => {
    if (sending()) return
    setSending(true)
    try {
      const id = await hubReport(reportBody(props.item, symptom, comment, testId))
      toast(id === null ? fs.reportNeedsFluxerLogin : fs.reportSent)
      props.onDone()
    } catch (e) {
      toast(fs.reportFailed)
      setSending(false)
    }
  }
  const written = (submitted) => {
    root.setFocus()
    if (submitted && text.trim()) send('other', text.trim())
  }
  const ask = () => {
    text = ''
    if (usesNativeKeyboard()) {
      openNativeInput({ value: '', maxLength: 1000, rect: { x: 400, y: 480, w: 1120, h: 90 }, onChange: (v) => (text = v), onClose: written })
      return
    }
    kb.open({ value: '', purpose: 'text', maxLength: 1000 })
    kb.setFocus()
  }
  return (
    <view
      ref={(n) => {
        root = n
        props.ref(n)
      }}
      width={1920}
      height={1080}
      onUp={() => {
        setCur(Math.max(0, cur() - 1))
        return true
      }}
      onDown={() => {
        setCur(Math.min(SYMPTOMS.length - 1, cur() + 1))
        return true
      }}
      onEnter={() => {
        if (SYMPTOMS[cur()] === 'other') ask()
        else if (SPEED_SYMPTOMS.indexOf(SYMPTOMS[cur()]) >= 0) setTesting(SYMPTOMS[cur()])
        else send(SYMPTOMS[cur()])
        return true
      }}
      onBack={() => {
        props.onDone()
        return true
      }}
      onKeyPress={() => true}
    >
      <CoreDialog title={fs.reportProblem} subtitle={sending() ? fs.reportSending : reportTitle(props.item)} wide bodyH={SYMPTOMS.length * ROW_H} />
      <view x={frame().bodyX} y={frame().bodyY}>
        <Index each={SYMPTOMS}>
          {(symptom, i) => (
            <view y={i * ROW_H} width={frame().bodyW} height={ROW_H} color={cur() === i ? theme().accentA(0.25) : '#00000000'} onPointerOver={() => setCur(i)}>
              <text fontFamily={roboto()} fontSize={27} lineHeight={32} x={42} y={20} color={theme().os(cur() === i ? 1 : 0.8)}>
                {fs.symptoms[symptom()]}
              </text>
            </view>
          )}
        </Index>
      </view>
      <Keyboard ref={(n) => (kb = n)} overlay onKeyboardChange={(v) => (text = v)} onKeyboardClose={written} />
      <view width={1920} height={1080}>
        <Show when={testing()}>
          <FluxerReportTest
            ref={(n) => n && setTimeout(() => testing() && n.setFocus(), 0)}
            item={props.item}
            sending={sending()}
            before={props.before}
            send={(id) => send(testing(), undefined, id)}
            onExit={props.onDone}
          />
        </Show>
      </view>
    </view>
  )
}

export default function FluxerCards(props) {
  let back = null
  let node = null
  const take = (n) => {
    node = n
    if (n) setTimeout(() => node === n && currentCard() && n.setFocus(), 0)
  }
  // Al salir el primero se apunta dónde estaba el mando, y al cerrar el último vuelve ahí.
  createEffect(
    on(currentCard, (card, before) => {
      if (card && !before) back = activeElement()
      if (!card && before) {
        const el = back
        back = null
        node = null
        setTimeout(() => {
          if (el && el.parent && el.setFocus) el.setFocus()
          else props.onClosed()
        }, 0)
      }
    }),
  )
  // Si la página de debajo le quita el mando (el inicio al recargarse), la ventana
  // lo recupera: sin él no se podría cerrar. Al cerrarla vuelve a donde quería la página.
  createEffect(
    on(activeElement, (el) => {
      const n = node
      if (!el || !n || !currentCard() || isInside(el, n) || shell.timesUp || (shellApp() && shellApp().overlay)) return
      back = el
      setTimeout(() => node === n && currentCard() && n.setFocus(), 0)
    }),
  )
  const answer = (id) => {
    const card = currentCard()
    closeCard()
    if (card && card.onClose) card.onClose()
    if (card && card.onAnswer) card.onAnswer(id)
    if (id === 'action' && card && card.portal) openPortal(card.portal, card.action)
  }
  // Las que solo informan (un aviso de la cuenta, o las de un solo «OK»). Las que hay que contestar, no.
  createEffect(
    on(currentCard, (card) => {
      if (!card || card.kind !== 'card' || !(card.timeout || !card.buttons)) return
      const timer = setTimeout(() => currentCard() === card && answer('timeout'), AUTO_CLOSE_MS)
      onCleanup(() => clearTimeout(timer))
    }),
  )
  const of = (kind) => currentCard() && currentCard().kind === kind && currentCard()
  return (
    <view>
      <Show when={currentCard()} keyed>
        <OverNav>
          <Switch>
            <Match when={of('card')} keyed>
              {(card) => (
                <Dialog
                  ref={take}
                  title={card.title}
                  message={card.text}
                  buttons={
                    card.buttons ||
                    (card.portal
                      ? [{ id: 'cancel', label: fs.later }, { id: 'action', label: card.action, primary: true }]
                      : [{ id: 'cancel', label: fs.ok, primary: true }])
                  }
                  onDialog={answer}
                />
              )}
            </Match>
            <Match when={of('qr')} keyed>
              {(card) => (
                <view
                  ref={take}
                  width={1920}
                  height={1080}
                  onEnter={() => answer('cancel') || true}
                  onBack={() => answer('cancel') || true}
                  onKeyPress={() => true}
                >
                  <QrLinkDialog title={card.title} url={card.url} shown={card.shown} />
                </view>
              )}
            </Match>
            <Match when={of('menu')} keyed>
              {(card) => <ItemMenu ref={take} menu={card.menu} held={card.held} tokens={detailTokens()} onMenuPick={answer} onMenuClose={() => answer('cancel')} />}
            </Match>
            <Match when={of('sagaWatched')} keyed>
              {(card) => <FluxerSagaWatched ref={take} title={card.title} load={card.load} onDone={() => answer('cancel')} />}
            </Match>
            <Match when={of('gear')} keyed>
              {(card) => <FluxerGear ref={take} settings={card.settings} arrange={card.arrange} held={card.held} side={card.side} onDone={() => answer('cancel')} />}
            </Match>
            <Match when={of('homeMenu')} keyed>
              {(card) => <FluxerGear ref={take} title={card.title} items={card.items} onPick={answer} onDone={() => answer('cancel')} />}
            </Match>
            <Match when={of('report')} keyed>
              {(card) => <Report ref={take} item={card.item} before={card.before} onDone={() => answer('cancel')} />}
            </Match>
          </Switch>
        </OverNav>
      </Show>
    </view>
  )
}
