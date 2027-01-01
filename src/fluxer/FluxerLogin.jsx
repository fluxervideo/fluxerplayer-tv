// FluxerPlayer: la entrada. «¿Quién va a ver?» con los usuarios del aparato, o
// un código y un QR que el cliente acepta desde el móvil. Con `relink` (usuario)
// pide volver a entrar; con `mode` addUser va directa al código.
import { FluxerThemeLogo } from './FluxerDecoration.jsx'
import { Show, createSignal, onCleanup, onMount } from 'solid-js'
import { hasFocus } from '@solidtv/solid'
import Dialog from '../ui/components/Dialog.jsx'
import Ring from '../ui/components/Ring.jsx'
import ProfileCarousel, { carouselHeight } from '../ui/components/account/ProfileCarousel.jsx'
import PillRow from '../ui/components/account/PillRow.jsx'
import { loginColors, themeDy } from '../ui/components/account/look.js'
import { qrDataUrl } from '../ui/components/account/qr.js'
import { roboto } from '../ui/components/shell/MessageMarkdown.js'
import { fontFor, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { getUserImageUrl } from '../services/jellyfinApi.js'
import { getAllServersArray } from '../services/multiServerManager.js'
import * as auth from '../state/auth.js'
import { getStore } from '../state/store.js'
import { enterApp } from '../state/shell/gate.js'
import { requestExit } from '../state/shell/exit.js'
import { router } from '../app/router.js'
import { withoutCompanions } from './fluxerCompanions.js'
import { completeLogin, pollLogin, removeUser, sessionFromHub, startLogin } from './fluxerLogin.js'
import { ownerKey } from './fluxerStore.js'
import { fs } from './fluxerStrings.js'
import { installCode, onInstallCode } from './fluxerInstall.js'

const FAILURES_BEFORE_NOTICE = 3
const LINE_H = 33

const pretty = (code) => (code && code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code || '')
const shortUrl = (url) => {
  const match = /^[a-z]+:\/\/([^?#]*)/i.exec(url || '')
  return match ? match[1].replace(/\/+$/, '') : url || ''
}

export default function FluxerLogin(props) {
  const store = getStore()
  const colors = loginColors()
  // loading, users, code o connecting
  const [view, setView] = createSignal('loading')
  const [users, setUsers] = createSignal([])
  const [hero, setHero] = createSignal(0)
  const [code, setCode] = createSignal(null)
  const [qr, setQr] = createSignal('')
  const [error, setError] = createSignal('')
  const [failed, setFailed] = createSignal(false)
  const [relink, setRelink] = createSignal(props.relink || '')
  const [confirm, setConfirm] = createSignal(false)
  // El código de la instalación, pequeño y casi invisible en una esquina:
  // solo para dictarlo si el soporte lo pide.
  const [installId, setInstallId] = createSignal(installCode())
  const offInstall = onInstallCode((c) => setInstallId(c))
  const adding = () => props.mode === 'addUser' && store.authenticated
  let own
  let carousel
  let userPills
  let codePills
  let dlg
  let timer = null
  let run = 0
  let gone = false

  const stop = () => {
    run += 1
    clearTimeout(timer)
  }
  const applyFocus = () => {
    if (confirm() && dlg) dlg.setFocus()
    else if (view() === 'users') carousel.setFocus()
    else if (view() === 'code') codePills.setFocus()
    else own.setFocus()
  }
  const show = (name) => {
    setView(name)
    queueMicrotask(() => !gone && applyFocus())
  }

  const enter = async (session) => {
    stop()
    const mine = run
    show('connecting')
    const ok = await completeLogin(session).catch((e) => {
      console.warn('[fluxer] entrar', e)
      return false
    })
    if (gone || mine !== run) return
    if (ok) return enterApp(router)
    setError(fs.serverUnreachable(session.serverName || fs.yourServer))
    setFailed(true)
    setCode(null)
    show('code')
  }

  const askCode = async () => {
    stop()
    const mine = run
    setError('')
    setFailed(false)
    setCode(null)
    show('code')
    let current
    try {
      current = await startLogin()
    } catch (e) {
      if (gone || mine !== run) return
      setFailed(true)
      setError(fs.hubUnreachable)
      return
    }
    if (gone || mine !== run) return
    setQr(qrDataUrl(current.approveUrl))
    setCode(current)
    let failures = 0
    const poll = async () => {
      try {
        const result = await pollLogin(current.secret)
        if (gone || mine !== run) return
        failures = 0
        setError('')
        if (result.status === 'approved') return enter(result.session)
        if (result.status === 'expired' || Date.now() > current.expiresAt) return askCode()
      } catch (e) {
        // Un fallo de red suelto no corta la espera.
        if (gone || mine !== run) return
        failures += 1
        if (failures >= FAILURES_BEFORE_NOTICE) setError(fs.stillTrying)
      }
      timer = setTimeout(poll, current.interval)
    }
    timer = setTimeout(poll, current.interval)
  }

  const loadUsers = async () => {
    const list = await withoutCompanions(await getAllServersArray())
    setUsers(
      list
        .sort((a, b) => String(b.lastConnected || '').localeCompare(String(a.lastConnected || '')))
        .map((u) => ({
          key: ownerKey(u.url, u.userId),
          id: u.userId,
          name: u.username,
          imageUrl: u.primaryImageTag ? getUserImageUrl(u.url, u.userId, u.primaryImageTag, u.serverType) : null,
          lines: [],
          entry: u,
        })),
    )
    setHero(0)
    return list.length
  }
  const showUsers = async () => {
    stop()
    const count = await loadUsers().catch(() => 0)
    if (gone) return
    setRelink('')
    setError('')
    if (!count) return askCode()
    show('users')
  }

  const pick = async (item) => {
    stop()
    const mine = run
    const u = item.entry
    show('connecting')
    if (await auth.switchUser(u.serverId, u.userId).catch(() => false)) return enterApp(router)
    if (gone || mine !== run) return
    const session = await sessionFromHub(item.key)
    if (gone || mine !== run) return
    if (session) return enter(session)
    setRelink(u.username)
    askCode()
  }

  const onDialog = async (id) => {
    setConfirm(false)
    const item = users()[hero()]
    if (id !== 'remove' || !item) return applyFocus()
    show('connecting')
    await removeUser(item.entry).catch((e) => console.warn('[fluxer] quitar usuario', e))
    if (!gone) showUsers()
  }
  const onUserPill = (id) => {
    if (id === 'add') return askCode()
    setConfirm(true)
    queueMicrotask(() => dlg && dlg.setFocus())
  }
  const codeButtons = () => {
    const list = []
    if (failed() || code()) list.push({ id: 'new', label: fs.newCode })
    if (adding()) list.push({ id: 'back', label: fs.back })
    else if (users().length) list.push({ id: 'users', label: relink() ? fs.relinkSwitchUser : fs.back })
    return list
  }
  const onCodePill = (id) => {
    if (id === 'new') askCode()
    else if (id === 'users') showUsers()
    else leave()
  }
  const leave = () => {
    stop()
    auth.resumeServer()
    router.back()
  }

  onMount(async () => {
    // Sin sesión: el Hub lo sabe y puede manejar la app (y darle entrada).
    if (!adding()) import('./fluxerRemote.js').then((m) => m.reportInstallation({ onlyIfChanged: true })).catch(() => {})
    const count = await loadUsers().catch(() => 0)
    if (gone) return
    if (count && !adding() && !relink()) show('users')
    else askCode()
  })
  onCleanup(() => {
    offInstall()
    gone = true
    stop()
  })

  const regular = uiFont('regular')
  const medium = uiFont('medium')
  const bold = uiFont('bold')
  const on = (name) => (view() === name ? 1 : 0)
  const carouselH = () => carouselHeight(users()[hero()], users().length, LINE_H)
  const carouselY = () => 250 + (640 - carouselH()) / 2
  const Step = (p) => (
    <view y={p.y}>
      <view width={56} height={56} borderRadius={28} color={theme().accent} />
      <text fontFamily={bold} fontSize={28} lineHeight={56} width={56} x={28} mountX={0.5} y={2} color={theme().onAccent}>
        {p.n}
      </text>
      <text fontFamily={regular} fontSize={30} lineHeight={40} x={84} y={10 + themeDy(30, regular)} maxWidth={800} color={theme().os(0.85)}>
        {p.label}
      </text>
    </view>
  )

  return (
    <view
      width={1920}
      height={1080}
      color="#ffffffff"
      linearGradient={{ angle: ((119 + 180) * Math.PI) / 180, colors: colors.page, stops: [0, 0.5, 1] }}
      forwardFocus={() => {
        applyFocus()
        return true
      }}
      onUp={() => {
        if (view() === 'users') carousel.setFocus()
        return true
      }}
      onDown={() => {
        if (view() === 'users' && !hasFocus(userPills)) userPills.setFocus()
        return true
      }}
      onLeft={() => true}
      onRight={() => true}
      onEnter={() => true}
      onBack={() => {
        if (view() === 'connecting') return true
        if (adding()) leave()
        else if (view() === 'code' && users().length) showUsers()
        else requestExit()
        return true
      }}
    >
      <view ref={own} width={1} height={1} />
      <FluxerThemeLogo x={96.84} y={63.4} w={296} h={66.78} src="resources/logo-and-text.webp" />

      <view alpha={view() === 'loading' || view() === 'connecting' ? 1 : 0}>
        <Ring x={937} y={496} size={46} tint={theme().accent} />
        <text fontFamily={regular} fontSize={28} lineHeight={40} x={960} y={570} mountX={0.5} color={theme().os(0.7)} alpha={on('connecting')}>
          {fs.connecting}
        </text>
      </view>

      <view alpha={on('users')}>
        <text fontFamily={medium} fontSize={40} lineHeight={48} x={960} y={190} mountX={0.5} color={theme().os(0.85)}>
          {fs.whoIsWatching}
        </text>
        <ProfileCarousel
          ref={(n) => (carousel = n)}
          y={carouselY()}
          items={users()}
          colors={colors}
          lineH={LINE_H}
          reach={2}
          onPointerFace={() => view() === 'users' && carousel.setFocus()}
          onCarouselIndex={setHero}
          onCarouselActivate={pick}
        />
        <PillRow
          ref={(n) => (userPills = n)}
          y={943}
          pills={[
            { id: 'add', label: fs.addUser, icon: 'person' },
            { id: 'remove', label: fs.removeUser, danger: true },
          ]}
          colors={colors}
          onPill={onUserPill}
          onPointerPill={(id) => {
            if (view() !== 'users') return
            userPills.select(id)
            userPills.setFocus()
          }}
        />
      </view>

      <view alpha={on('code')}>
        <text fontFamily={bold} fontSize={52} lineHeight={64} x={960} y={170} mountX={0.5} color={theme().onSurface}>
          {relink() ? fs.relinkTitle : fs.loginTitle}
        </text>
        <text fontFamily={fontFor(relink())} fontSize={28} lineHeight={40} x={960} y={244} mountX={0.5} color={theme().os(0.65)}>
          {relink() ? fs.relinkSubtitle(relink()) : fs.loginSubtitleTv}
        </text>
        <view alpha={code() ? 1 : 0}>
          <view x={240} y={350}>
            <Step n="1" y={0} label={fs.stepOpen} />
            <text fontFamily={bold} fontSize={36} lineHeight={48} x={84} y={58} color={theme().accent}>
              {shortUrl(code() && code().approveUrl) || ' '}
            </text>
            <Step n="2" y={150} label={fs.stepCode} />
            <text fontFamily={roboto('bold')} fontSize={88} lineHeight={104} x={84} y={206} letterSpacing={8} color={theme().onSurface}>
              {pretty(code() && code().code) || ' '}
            </text>
            <Step n="3" y={350} label={fs.stepAccept} />
            <text fontFamily={regular} fontSize={26} lineHeight={36} x={84} y={424} color={theme().os(0.65)}>
              {fs.giveCode}
            </text>
          </view>
          <view x={1290} y={340} width={400} height={400} borderRadius={24} color="#ffffffff">
            <view x={24} y={24} width={352} height={352} src={qr() || undefined} />
          </view>
          <text fontFamily={regular} fontSize={26} lineHeight={36} x={1490} y={760} mountX={0.5} color={theme().os(0.65)}>
            {fs.scanQr}
          </text>
        </view>
        <view alpha={!code() && !failed() ? 1 : 0}>
          <Ring x={937} y={496} size={46} tint={theme().accent} />
        </view>
        <text
          fontFamily={regular}
          fontSize={26}
          lineHeight={36}
          x={160}
          y={failed() ? 520 : 850}
          maxWidth={1600}
          contain="width"
          textAlign="center"
          color={error() ? colors.error : theme().os(0.6)}
        >
          {error() || (code() ? fs.waiting : fs.gettingCode)}
        </text>
        <PillRow ref={(n) => (codePills = n)} y={943} pills={codeButtons()} colors={colors} onPill={onCodePill}
          onPointerPill={(id) => {
            if (view() !== 'code') return
            codePills.select(id)
            codePills.setFocus()
          }}
        />
      </view>

      <Show when={installId() && !adding()}>
        <text fontFamily={regular} fontSize={18} lineHeight={24} x={1890} y={1046} mountX={1} letterSpacing={1} color={theme().os(0.22)}>
          {installId()}
        </text>
      </Show>

      <Show when={confirm()}>
        <Dialog
          ref={(n) => (dlg = n)}
          title={fs.removeUser}
          message={fs.removeUserConfirm((users()[hero()] || {}).name || '')}
          buttons={[
            { id: 'cancel', label: fs.cancel },
            { id: 'remove', label: fs.remove, destructive: true },
          ]}
          onDialog={onDialog}
        />
      </Show>
    </view>
  )
}
