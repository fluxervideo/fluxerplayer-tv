// FluxerPlayer: textos propios en español e inglés.

const language = () => {
	try {
		const stored = localStorage.getItem('moonfin_uiLanguage') ||
			JSON.parse(localStorage.getItem('moonfin_settings') || '{}').uiLanguage;
		if (stored) return stored;
	} catch (e) { /* sin almacenamiento */ }
	return (typeof navigator !== 'undefined' && navigator.language) || 'en';
};

// El idioma solo cambia reiniciando la app, así que basta con leerlo una vez.
const es = String(language()).toLowerCase().startsWith('es');
const t = (spanish, english) => (es ? spanish : english);

export const fs = {
	// Modo Gaming: logros y avatares.
	gamingMode: t('Modo Gaming', 'Gaming mode'),
	gamingModeHint: t('Logros, avatares y Fluxer Quiz. Menú fijo a la izquierda.', 'Achievements, avatars and Fluxer Quiz. Menu fixed on the left.'),
	gamingSection: t('Modo Gaming', 'Gaming mode'),
	myAchievements: t('Mis logros', 'My achievements'),
	myAvatars: t('Mis avatares', 'My avatars'),
	rewardsSee: t('Ver', 'See'),
	rewardsNewTitle: t('¡Recompensas nuevas!', 'New rewards!'),
	rewardsNewText: (n) => (n === 1 ? t('Has conseguido una recompensa.', 'You have earned a reward.') : t(`Has conseguido ${n} recompensas.`, `You have earned ${n} rewards.`)),
	rewardsQuiet: t('Ocultar avisos de logros durante un vídeo', 'Hide achievement pop-ups during a video'),
	rewardsQuietHint: t('Salen al cerrar el vídeo.', 'They show once you close the video.'),
	rewardsFailed: t('No se han podido cargar tus logros y avatares.', 'Your achievements and avatars could not be loaded.'),
	rewardsSyncing: t('Contando lo que ya has visto…', 'Counting what you have already watched…'),
	rewardsCount: (owned, total) => t(`${owned} de ${total} conseguidos`, `${owned} of ${total} earned`),
	rewardEarned: t('Conseguido', 'Earned'),
	rewardPending: t('Pendiente', 'To earn'),
	rewardNew: t('Nuevo', 'New'),
	wearing: t('Puesto', 'In use'),
	secretAchievement: t('Logro secreto', 'Secret achievement'),
	secretAchievementHint: t('Sigue viendo y lo descubrirás.', 'Keep watching and you will find out.'),
	avatarSecret: t('Avatar secreto', 'Secret avatar'),
	avatarWear: t('Usar como avatar', 'Use as avatar'),
	avatarTakeOff: t('Quitarme este avatar', 'Stop using this avatar'),
	avatarFromFluxer: t('Te lo dio Fluxer.', 'Fluxer gave it to you.'),
	avatarFromGift: t('Te tocó en el regalo de bienvenida.', 'It came in your welcome gift.'),
	avatarNotByWatching: t('Este avatar lo da Fluxer.', 'This avatar is given by Fluxer.'),
	wearTitle: (title) => t(`Título «${title}»`, `Title "${title}"`),
	takeOffTitle: t('Quitar el título', 'Remove the title'),
	wearBadge: t('Usar como medalla', 'Use as medal'),
	takeOffBadge: t('Quitar la medalla', 'Remove the medal'),
	// «Actualizar a la beta 4» o «Actualizar a la versión 1.7.0».
	updateTo: (version) => {
		const v = String(version || '').replace(/^[vV]/, '');
		const beta = /-beta\.(\d+)$/.exec(v);
		return beta
			? t(`Actualizar a la beta ${beta[1]}`, `Update to beta ${beta[1]}`)
			: t(`Actualizar a la versión ${v}`, `Update to version ${v}`);
	},
	updateDownloading: (version) => t(
		`La versión ${version} se está descargando. Cuando esté lista, el menú ofrecerá actualizar.`,
		`Version ${version} is downloading. The menu will offer to update when it is ready.`
	),
	kidsAccountTitle: 'Fluxer Kids',
	kidsAccountSubtitle: t('Esta cuenta es de Fluxer Kids', 'This is a Fluxer Kids account'),
	kidsAccountInfo: t('La edad máxima y el PIN de adulto se cambian en la web de Fluxer.', 'The age limit and the adult PIN are changed on the Fluxer website.'),
	kidsNoPinTitle: t('Falta el PIN de adulto', 'No adult PIN yet'),
	kidsNoPin: t(
		'Pide a un adulto que ponga un PIN en la web de Fluxer. Mientras no lo haya, cerrar sesión no está protegido.',
		'Ask an adult to set a PIN on the Fluxer website. Until then, signing out is not protected.'
	),
	kidsAdultTitle: t('PIN de adulto', 'Adult PIN'),
	kidsAdultHelp: t('Para cerrar sesión o cambiar de cuenta, escribe el PIN de adulto.', 'To sign out or switch accounts, enter the adult PIN.'),
	kidsContinue: t('Continuar', 'Continue'),
	betaUpdates: t('Recibir versiones beta', 'Get beta versions'),
	fluxerThemes: t('Temas Fluxer', 'Fluxer themes'),
	fluxerThemesHelp: t('Un tema Fluxer lo deja todo puesto de una vez: colores, menú, destacados, filas, ficha, efectos y salvapantallas. Al quitarlo, vuelve todo a como lo tenías.', 'A Fluxer theme sets everything at once: colours, menu, featured bar, rows, details, effects and screensaver. Remove it and everything goes back to how you had it.'),
	fluxerThemeNone: t('Mis ajustes', 'My settings'),
	fluxerThemeNoneSub: t('Sin tema Fluxer: lo que tú elijas', 'No Fluxer theme: your own choices'),
	fluxerThemeDynamic: t('Dinámico', 'Dynamic'),
	fluxerThemeDynamicSub: (name) => (name ? t(`Cambia solo según la época del año. Hoy: ${name}`, `Changes by itself through the year. Today: ${name}`) : t('Cambia solo según la época del año', 'Changes by itself through the year')),
	fluxerThemeOn: t('Puesto', 'In use'),
	decorations: t('Decoraciones', 'Decorations'),
	decorationsHelp: t('Los adornos de los temas, como las ramas y luces de Navidad o el gorro del avatar. Apágalos si no te gustan o si la tele va lenta.', 'Theme decorations, like the Christmas branches and lights or the avatar hat. Turn them off if you do not like them or the TV is slow.'),
	birthdaySection: t('Tu cumpleaños', 'Your birthday'),
	birthday: t('Fecha de nacimiento', 'Date of birth'),
	birthdayHelp: t('Opcional. Con el tema dinámico, ese día la app se viste de fiesta y hay un regalo.', 'Optional. With the dynamic theme, that day the app dresses up for a party and there is a gift.'),
	birthdayNone: t('Sin poner', 'Not set'),
	birthdayFormat: t('Escríbela como DD/MM/AAAA, o déjalo vacío para quitarla.', 'Type it as DD/MM/YYYY, or leave it empty to remove it.'),
	birthdayWrong: t('Esa fecha no es válida. Escríbela como DD/MM/AAAA.', 'That date is not valid. Type it as DD/MM/YYYY.'),
	documentsBooks: t('Libros', 'Books'),
	documentsArt: t('Arte', 'Art'),
	documentsOther: t('Otros documentos', 'Other documents'),
	documentsFilter: t('Con PDF', 'With PDF'),
	documentGone: t('Este documento ya no está disponible.', 'This document is no longer available.'),
	betaUpdatesHelp: t('Prueba las novedades antes que nadie. Pueden tener fallos.', 'Try new features first. They may have bugs.'),
	trending: t('Tendencias de Fluxer', 'Trending on Fluxer'),
	signInWithFluxer: t('Entrar con Fluxer', 'Sign in with Fluxer'),
	loginTitle: t('Inicia sesión en Fluxer', 'Sign in to Fluxer'),
	loginSubtitleTv: t('Entra con tu móvil', 'Sign in with your phone'),
	relinkTitle: t('Vuelve a entrar con Fluxer', 'Sign in with Fluxer again'),
	relinkSubtitle: (user) => t(
		`Para seguir como ${user}, entra otra vez con tu cuenta de Fluxer`,
		`To keep watching as ${user}, sign in with your Fluxer account again`
	),
	relinkSwitchUser: t('Cambiar de usuario', 'Switch user'),
	relinkSignOut: t('Cerrar sesión', 'Sign out'),
	stepOpen: t('En tu móvil u ordenador, entra en', 'On your phone or computer, go to'),
	stepCode: t('Escribe este código', 'Enter this code'),
	stepAccept: t('Elige tu cuenta y pulsa «Dar acceso a la app»', 'Choose your account and tap “Give the app access”'),
	scanQr: t('o escanea con la cámara', 'or scan with the camera'),
	waiting: t('Esperando a que lo aceptes…', 'Waiting for you to accept…'),
	gettingCode: t('Pidiendo un código…', 'Getting a code…'),
	connecting: t('Conectando con tu servidor…', 'Connecting to your server…'),
	newCode: t('Pedir otro código', 'Get a new code'),
	back: t('Volver', 'Back'),
	hubUnreachable: t('No se ha podido contactar con Fluxer. Revisa tu conexión.', 'Could not reach Fluxer. Check your connection.'),
	stillTrying: t('Sin conexión con Fluxer, reintentando…', 'No connection to Fluxer, retrying…'),
	serverUnreachable: (name) => t(
		`Acceso aceptado, pero no se ha podido conectar con ${name}. Inténtalo de nuevo.`,
		`Access granted, but ${name} could not be reached. Please try again.`
	),
	sessionFailed: t('No se ha podido abrir la sesión. Inténtalo de nuevo.', 'Could not open the session. Please try again.'),
	hubSessionFailed: t(
		'No se ha podido entrar con tu cuenta. Usa el código para volver a vincular la app.',
		'Could not sign in with your account. Use the code to link the app again.'
	),
	whoIsWatching: t('¿Quién va a ver?', 'Who is watching?'),
	addUser: t('Añadir usuario', 'Add user'),
	removeUser: t('Quitar este usuario', 'Remove this user'),
	removeUserConfirm: (name) => t(
		`${name} dejará de estar en este aparato. Para volver tendrá que entrar con su cuenta de Fluxer.`,
		`${name} will be removed from this device. Signing in with their Fluxer account brings them back.`
	),
	remove: t('Quitar', 'Remove'),
	cancel: t('Cancelar', 'Cancel'),
	autoLoginTitle: t('Al abrir la app', 'When the app opens'),
	autoLoginLastUser: t('Entrar con el último usuario', 'Continue as the last user'),
	autoLoginThisUser: t('Entrar con este usuario', 'Continue as this user'),
	autoLoginAsk: t('Preguntar quién va a ver', 'Ask who is watching'),

	// Avisos de la cuenta (FluxerHubNotices)
	later: t('Más tarde', 'Later'),
	skip: t('Omitir', 'Skip'),
	themeIntroTitle: t('Elige cómo se ve FluxerPlayer', 'Choose how FluxerPlayer looks'),
	themeIntroSubtitle: t('¿Quieres elegir el tema? Puedes cambiarlo cuando quieras en Ajustes › Apariencia.', 'Want to choose the theme? You can change it anytime in Settings › Appearance.'),
	themeIntroStart: t('Elegir tema', 'Choose theme'),
	myTheme: t('Volver a mi tema', 'Back to my theme'),
	myThemeSubtitle: (name) => t(`${name}, con tu disposición de antes`, `${name}, with your previous layout`),
	savedThemes: t('Mis temas guardados', 'My saved themes'),
	savedThemesSubtitle: t('Hasta 5, en tu cuenta: los tienes en todos tus aparatos.', 'Up to 5, in your account: on all your devices.'),
	saveCurrentTheme: t('Guardar el tema actual', 'Save current theme'),
	savedOtherDevice: t('Guardado en otro tipo de aparato: aquí solo los colores', 'Saved on another device type: colors only here'),
	useThisTheme: t('Usar este tema', 'Use this theme'),
	deleteTheme: t('Borrar', 'Delete'),
	deleteThemeQuestion: (name) => t(`¿Borrar «${name}»?`, `Delete "${name}"?`),
	themeMissing: t('Ese tema no está en esta tele.', 'That theme is not on this TV.'),
	themes: t('Temas', 'Themes'),
	hubUnavailable: t('No se ha podido conectar. Prueba más tarde.', 'Could not connect. Try again later.'),
	ok: t('Entendido', 'OK'),
	connectingToFluxer: t('Conectando con los servidores de Fluxer…', 'Connecting to Fluxer servers…'),
	profileMenu: t('Menú de perfil', 'Profile menu'),
	remoteNoticeTitle: t('Asistencia de Fluxer', 'Fluxer support'),
	remoteNoticeText: t('Un administrador está revisando la app', 'An administrator is checking the app'),
	assistRequestTitle: t('Asistencia remota', 'Remote assistance'),
	assistRequestText: t('Un administrador de Fluxer pide permiso para revisar tu FluxerPlayer a distancia. Si estás de acuerdo, dile este número:', 'A Fluxer administrator is asking for permission to check your FluxerPlayer remotely. If you agree, tell them this number:'),
	assistDeny: t('Denegar', 'Deny'),
	assistConnectedText: t('Un administrador de Fluxer está conectado para ayudarte. Si quieres desconectarlo, pulsa «Cerrar conexión de supervisión».', 'A Fluxer administrator is connected to help you. To disconnect them, press "Close supervision connection".'),
	assistClose: t('Cerrar conexión de supervisión', 'Close supervision connection'),
	assistKeep: t('Seguir', 'Keep'),
	renew: t('Renovar', 'Renew'),
	choosePlan: t('Elegir plan', 'Choose a plan'),
	planTitle: t('Tu plan de Fluxer', 'Your Fluxer plan'),
	planNotActive: (label) => t(
		`Tu plan está «${label}». Renuévalo para seguir viendo Fluxer.`,
		`Your plan is “${label}”. Renew it to keep watching Fluxer.`
	),
	planEndsSoon: (date, days) => (days <= 1
		? t(`Tu plan caduca hoy o mañana (${date}). Renuévalo para no quedarte sin Fluxer.`, `Your plan ends today or tomorrow (${date}). Renew it to keep watching.`)
		: t(`Tu plan caduca en ${days} días (${date}). Renuévalo para no quedarte sin Fluxer.`, `Your plan ends in ${days} days (${date}). Renew it to keep watching.`)),
	serverIncidentTitle: t('Incidencia en tu servidor', 'Problem with your server'),
	serverIncident: (name) => t(
		`Estamos teniendo problemas con ${name}. Ya lo estamos arreglando: si algo no carga, inténtalo en un rato.`,
		`We are having problems with ${name}. We are already fixing it: if something does not load, try again shortly.`
	),
	yourServer: t('tu servidor', 'your server'),

	// Portal por QR (FluxerPortalDialog)
	scanWithPhone: t('Escanéalo con la cámara del móvil', 'Scan it with your phone camera'),
	portalLinkHint: t('Entrarás ya con tu cuenta. El código vale 10 minutos.', 'You will be signed in already. The code is valid for 10 minutes.'),
	portalLoading: t('Preparando el enlace…', 'Preparing the link…'),
	portalFailed: t('No se ha podido preparar el enlace. Inténtalo en un momento.', 'Could not prepare the link. Please try again shortly.'),
	close: t('Cerrar', 'Close'),

	// Mi cuenta Fluxer (FluxerAccountPanel)
	fluxerAccount: t('Mi cuenta Fluxer', 'My Fluxer account'),
	fluxerAccountSubtitle: t('Plan, saldo, renovar e invitar', 'Plan, balance, renew and invite'),
	fluxerAccountUnavailable: t(
		'No se ha podido cargar tu cuenta de Fluxer. Revisa la conexión e inténtalo en un momento.',
		'Could not load your Fluxer account. Check your connection and try again shortly.'
	),
	subscriptionActive: t('Activa', 'Active'),
	noPlan: t('Sin plan', 'No plan'),
	subscriptionEndsInDays: (days) => {
		if (days <= 0) return t('Caduca hoy', 'Ends today');
		if (days === 1) return t('Caduca mañana', 'Ends tomorrow');
		return t(`Caduca en ${days} días`, `Ends in ${days} days`);
	},
	renewsOn: (date) => t(`Se renueva el ${date}`, `Renews on ${date}`),
	endsOn: (date) => t(`Caduca el ${date}`, `Ends on ${date}`),
	autoRenewYes: t('Renovación automática', 'Auto-renew on'),
	autoRenewNo: t('Sin renovación automática', 'Auto-renew off'),
	availableBalance: t('Saldo disponible', 'Available balance'),
	money: (value) => t(`${value.toFixed(2).replace('.', ',')} €`, `€${value.toFixed(2)}`),
	myAccount: t('Mi cuenta', 'My account'),
	trialNotice: t(
		'Estás en la prueba gratis. Para seguir cuando acabe, recarga saldo y elige un plan.',
		'You are on the free trial. To keep watching after it ends, top up your balance and choose a plan.'
	),
	noPlanNotice: t(
		'No tienes un plan activo. Recarga saldo y elige un plan para seguir viendo.',
		'You have no active plan. Top up your balance and choose a plan to keep watching.'
	),
	inviteTitle: t('Tu enlace de invitación', 'Your invite link'),
	inviteCode: (code) => t(`Tu código de invitación: ${code}`, `Your invite code: ${code}`),
	inviteHelp: (reward) => (reward > 0
		? t(`Por cada amigo que se apunte ganas ${reward.toFixed(2).replace('.', ',')} € de saldo.`, `Earn €${reward.toFixed(2)} credit for every friend who joins.`)
		: t('Compártelo con tus amigos.', 'Share it with your friends.')),
	inviteTapForQr: t('Pulsa para ver el código QR.', 'Press to see the QR code.'),

	// Reportar un problema (FluxerReportDialog)
	reportProblem: t('Reportar un problema', 'Report a problem'),
	reportWhatHappens: t('¿Qué pasa?', 'What happens?'),
	reportSending: t('Enviando…', 'Sending…'),
	reportSent: t('Enviado. Lo revisaremos pronto, gracias.', 'Sent. We will look into it soon, thanks.'),
	reportFailed: t('No se ha podido enviar. Inténtalo en un momento.', 'Could not send it. Please try again shortly.'),
	reportNeedsFluxerLogin: t(
		'Para reportar desde la app, entra con «Entrar con Fluxer». También puedes escribirnos desde tu cuenta.',
		'To report from the app, use “Sign in with Fluxer”. You can also write to us from your account.'
	),
	openSupport: t('Abrir soporte', 'Open support'),
	symptoms: {
		wont_start: t('No arranca', "Won't start"),
		buffering: t('Se queda cargando', 'Keeps loading'),
		cuts: t('Se corta o se para', 'Cuts out or stops'),
		bad_quality: t('Se ve mal o pixelado', 'Looks bad or pixelated'),
		audio: t('Problemas con el sonido o los subtítulos', 'Sound or subtitle problems'),
		lang_missing: t('Falta el audio o los subtítulos en mi idioma', 'Audio or subtitles in my language are missing'),
		wrong_item: t('No es el capítulo o la película que dice', 'It is not the episode or movie it says'),
		other: t('Otra cosa', 'Something else')
	},

	// Cuenta, recarga, test de velocidad y diagnóstico
	recharge: t('Recargar saldo', 'Top up balance'),
	rechargeSubtitle: t('PayPal o Bizum, con un código en el concepto', 'PayPal or Bizum, with a code in the reference'),
	rechargeUnavailable: t('No se puede recargar desde la app ahora mismo. Inténtalo en un rato.', 'Topping up from the app is not available right now. Try again later.'),
	rechargeIntro: t('Elige cómo vas a pagar y te daremos los datos y un código, que tendrás que poner como concepto o asunto del pago. El pago lo haces tú desde la app de tu banco (Bizum) o desde PayPal; en cuanto llegue con ese código, el saldo se suma solo.', 'Choose how you will pay and we will give you the details and a code to put as the payment reference. You make the payment yourself from your bank app (Bizum) or PayPal; as soon as it arrives with that code, the balance is added automatically.'),
	rechargeNoMethods: t('No hay ningún método de pago disponible ahora mismo.', 'No payment method is available right now.'),
	rechargeHowMuch: t('¿Cuánto quieres recargar?', 'How much do you want to top up?'),
	enterAmount: t('Escribir la cantidad', 'Enter the amount'),
	putThisConcept: t('Pon este número como concepto o asunto del pago:', 'Put this number as the payment reference:'),
	conceptWhy: t('Así sabremos que el ingreso es tuyo.', 'That is how we know the payment is yours.'),
	rechargePaid: t('He pagado o voy a pagar ahora', 'I have paid or am paying now'),
	rechargeSelfPay: t('La app no cobra nada: el pago lo haces tú desde PayPal o tu banco.', 'The app does not charge anything: you pay from PayPal or your bank.'),
	rechargeWaiting: t('Esperando a que llegue tu pago…', 'Waiting for your payment…'),
	rechargeWaitingHelp: t('Si pones bien el código, suele llegar en un momento. Lo comprobamos solos: puedes dejar esta pantalla abierta o salir, el saldo se sumará igual.', 'With the right code it usually arrives in a moment. We check by ourselves: you can keep this screen open or leave, the balance will be added anyway.'),
	rechargeLate: t('Aún no nos ha llegado tu pago. Si ya lo has hecho, escríbenos por Telegram y lo miramos.', 'Your payment has not arrived yet. If you have already paid, message us on Telegram and we will check.'),
	rechargeRejected: t('No hemos podido confirmar esta recarga. Escríbenos por Telegram y lo miramos.', 'We could not confirm this top-up. Message us on Telegram and we will check.'),
	supportTelegram: t('Soporte por Telegram', 'Telegram support'),
	rechargeLeave: t('Salir', 'Leave'),
	rechargeLeaveHelp: t('El saldo se sumará igual cuando llegue', 'The balance will be added when it arrives'),
	rechargeDone: t('¡Recarga recibida!', 'Top-up received!'),
	rechargeDoneHelp: t('Ya está en tu saldo. Si tu plan se renueva solo, se cobrará de ahí.', 'It is in your balance. If your plan renews automatically, it will be charged from there.'),
	retry: t('Reintentar', 'Retry'),
	paymentsSection: t('Saldo', 'Balance'),
	speedTest: t('Test de velocidad', 'Speed test'),
	speedTestSection: t('Conexión', 'Connection'),
	speedTestSubtitle: t('Comprueba si a este aparato le llega bien lo que ves', 'Check whether this device gets what you watch smoothly'),
	speedTestIntro: t('Elige algo que hayas visto: se descarga un trozo de ese mismo archivo desde tu servidor y te decimos si a este aparato le llega de sobra, justo o no le llega. Tarda unos 15 segundos.', 'Pick something you watched: a piece of that same file is downloaded from your server and we tell you whether this device gets it with room to spare, just enough or not enough. Takes about 15 seconds.'),
	speedTestSample: t('Probar con el vídeo de prueba', 'Test with the sample video'),
	speedTestUnavailable: t('El test de velocidad no está disponible ahora mismo.', 'The speed test is not available right now.'),
	speedTestLatency: t('Midiendo la respuesta del servidor…', 'Measuring server response…'),
	speedTestDownloading: t('Descargando de tu servidor…', 'Downloading from your server…'),
	speedTestSending: t('Calculando el resultado…', 'Working out the result…'),
	speedTestDontLeave: t('No salgas de esta pantalla', 'Stay on this screen'),
	speedTestAgain: t('Hacer otra prueba', 'Run another test'),
	speedTestFailed: t('No se ha podido medir', 'Could not measure'),
	speedTestDone: t('Prueba hecha', 'Test done'),
	verdictPlenty: t('Te llega de sobra', 'Plenty of speed'),
	verdictPlentyHelp: t('Este aparato recibe el vídeo con margen: se debería ver sin cortes.', 'This device receives the video with room to spare: it should play without stalls.'),
	verdictTight: t('Te llega justo', 'Just enough'),
	verdictTightHelp: t('Puede pararse a ratos en las escenas con más movimiento. Si puedes, conecta el aparato por cable o acércalo al router.', 'It may stall now and then in busy scenes. If you can, use a cable or move closer to the router.'),
	verdictInsufficient: t('No te llega', 'Not enough'),
	verdictInsufficientHelp: t('Tu conexión en este aparato no llega a lo que pide este archivo: se parará a menudo. Prueba por cable, acércate al router o revisa tu conexión. Si sigue igual, escríbenos desde Soporte.', 'Your connection on this device is below what this file needs: it will stall often. Try a cable, move closer to the router or check your connection. If it persists, contact Support.'),
	speedAverage: t('Velocidad media', 'Average speed'),
	speedMinMax: t('Mínima / máxima', 'Min / max'),
	speedLatency: t('Respuesta del servidor', 'Server response'),
	speedServer: t('Lo que da tu servidor ahora', 'What your server gives now'),
	inviteSection: t('Invita y gana', 'Invite and earn'),
	diagnosticSection: t('Diagnóstico', 'Diagnostics'),
	recordDiagnostic: t('Grabar diagnóstico', 'Record diagnostics'),
	recordDiagnosticHelp: t('Actívalo, reproduce el fallo y luego envíanoslo. Gasta algo más de memoria: apágalo cuando acabes.', 'Turn it on, reproduce the problem, then send it to us. Uses a bit more memory: turn it off afterwards.'),
	sendDiagnostic: t('Enviar diagnóstico a Fluxer', 'Send diagnostics to Fluxer'),
	sendDiagnosticSubtitle: t('Nos ayuda a encontrar el fallo', 'Helps us find the problem'),
	sendDiagnosticHelp: t('Mandaremos el registro de la app a Fluxer para ver qué ha pasado.', 'We will send the app log to Fluxer to see what happened.'),
	send: t('Enviar', 'Send'),
	yearInFluxer: t('Tu año en Fluxer', 'Your year in Fluxer'),
	yearInFluxerSubtitle: t('Cuánto has visto, tus favoritas y más', 'How much you watched, your favorites and more'),
	yearInFluxerFailed: t('No se ha podido abrir. Inténtalo en un momento.', 'Could not open it. Please try again shortly.'),
	reportOtherTitle: t('Cuéntanos qué pasa', 'Tell us what happens'),
	saga: t('Saga', 'Saga'),
	posterKinds: {
		movie: t('Película', 'Movie'), series: t('Serie', 'Series'), episode: t('Episodio', 'Episode'),
		tv: t('Programa TV', 'TV show'), saga: t('Saga', 'Saga')
	},
	posterBand: t('Tipo y calidad en los pósteres', 'Type and quality on posters'),
	posterBandHelp: t('Una franja al pie: «Película HD», «Episodio 4K», «Programa TV»…', 'A strip at the bottom: "Movie HD", "Episode 4K", "TV show"…'),
	saverStyle: t('Elegir salvapantallas', 'Choose screensaver'),
	saverDigitalClock: t('Reloj digital', 'Digital clock'),
	saverVideos: t('Vídeos', 'Videos'),
	saverCategory: t('Categoría', 'Category'),
	saverVideo: t('Vídeo', 'Video'),
	sakuraSize: t('Tamaño de los pétalos', 'Petal size'),
	sakuraSizes: {
		small: t('Pequeño', 'Small'), normal: t('Normal', 'Normal'), large: t('Grande', 'Large'),
		super: t('Súper grande', 'Extra large'), ultra: t('Ultra grande', 'Ultra large'), giant: t('Gigante', 'Giant')
	},
	sagaStyle: t('Estilo de las sagas', 'Saga style'),
	themeStoreFluxer: t('Exclusivos de Fluxer', 'Fluxer exclusives'),
	themeStoreMore: t('Más temas', 'More themes'),
	sagaStyleHint: t('Cómo se abre una saga', 'How a saga opens'),
	sagaStyleDetail: t('Como las demás fichas', 'Like other detail pages'),
	platforms: t('Plataformas', 'Platforms'),
	noPlatforms: t('No hay plataformas ahora mismo.', 'No platforms right now.'),
	titlesCount: (n) => (n === 1 ? t('1 título', '1 title') : t(`${n} títulos`, `${n} titles`)),
	topics: t('Temáticas', 'Topics'),
	mediaBarFluxer: t('Cartelera', 'Billboard'),
	mediaBarMoonfin: t('Portada', 'Cover'),
	watchNow: t('Ver ahora', 'Watch now'),
	moreInfo: t('Más info', 'More info'),
	topicFeatured: t('Destacados', 'Featured'),
	noTopics: t('No hay temáticas ahora mismo.', 'No topics right now.'),
	topicsLoadFailed: t('No se han podido cargar las temáticas.', 'Could not load the topics.'),
	topicTitlesFailed: t('No se han podido cargar los títulos.', 'Could not load the titles.'),
	noTopicTitles: t('No hay títulos ahora mismo.', 'No titles right now.'),
	sagas: t('Sagas', 'Sagas'),
	noSagas: t('No hay sagas ahora mismo.', 'No sagas right now.'),
	sagaLoadFailed: t('No se ha podido abrir la saga.', 'Could not open the saga.'),
	sagaNotAvailable: t('No disponible', 'Not available'),
	sagaNotYet: t('No la tenemos todavía', "We don't have it yet"),
	sagaRequested: t('Pedida', 'Requested'),
	sagaAlreadyRequested: t('Ya la has pedido. Te avisaremos cuando llegue.', "You've already requested it. We'll let you know when it arrives."),
	sagaHidden: t('No está disponible en tu cuenta.', "It isn't available on your account."),
	sagaRequest: t('Pedir película', 'Request movie'),
	sagaRequestSent: t('Pedida. Te avisaremos cuando llegue.', "Requested. We'll let you know when it arrives."),
	sagaNoRequestsLeft: t('Ya has hecho las peticiones de hoy. Mañana podrás pedir más.', "You've used today's requests. You can ask for more tomorrow."),
	sagaRequestFailed: t('No se ha podido pedir. Inténtalo de nuevo.', 'Could not request it. Please try again.'),
	sagaPlay: t('Reproducir', 'Play'),
	sagaResume: t('Continuar', 'Resume'),
	sagaMoreInfo: t('Más información', 'More info'),
	sagaOther: (name) => t(`También en: ${name}`, `Also in: ${name}`),
	sagaComingSoon: (year) => t('Próximamente', 'Coming soon') + (year ? ` (${year})` : ''),
	sagaInPackage: (name) => t(`Incluida en el paquete ${name}`, `Included in the ${name} pack`),
	sagaInPackageLong: (name) => t(`La tenemos en el paquete extra ${name}. Puedes activarlo desde Mi cuenta en la web de Fluxer.`, `We have it in the ${name} extra pack. You can turn it on from My account on the Fluxer website.`),
	sagaRequestsLeft: (n) => (n === 1 ? t('Te queda 1 petición hoy.', '1 request left today.') : t(`Te quedan ${n} peticiones hoy.`, `${n} requests left today.`)),
	sagaMovies: (n) => (n === 1 ? t('1 película', '1 movie') : t(`${n} películas`, `${n} movies`)),
	sagaWatched: (n) => (n === 1 ? t('1 vista', '1 watched') : t(`${n} vistas`, `${n} watched`)),
	sagaMoviesCount: (available, total) => t(`${available} de ${total} películas`, `${available} of ${total} movies`),
	renewalPrice: (value) => t(`Renovación: ${fs.money(value)}`, `Renewal: ${fs.money(value)}`),
	topUpBefore: (date, missing) => t(`Recarga ${fs.money(missing)} antes del ${date}`, `Top up ${fs.money(missing)} before ${date}`),
	speedTestPick: (days) => t(`Lo que has visto estos ${days} días`, `What you watched in the last ${days} days`),
	speedNeeded: (quality) => t('Lo que pide el archivo', 'What the file needs') + (quality ? ` (${quality})` : ''),
	planPrices: (prices) => t(`Lo que valen los planes: ${prices}.`, `What the plans cost: ${prices}.`),
	planDuration: (n, unit) => {
		if (unit === 'months') return n === 1 ? t('1 mes', '1 month') : t(`${n} meses`, `${n} months`);
		if (unit === 'years') return n === 1 ? t('1 año', '1 year') : t(`${n} años`, `${n} years`);
		return n === 1 ? t('1 día', '1 day') : t(`${n} días`, `${n} days`);
	},
	sendTo: (amount, method) => (amount
		? t(`Envía ${Math.ceil(amount)} € a (${method}):`, `Send €${Math.ceil(amount)} to (${method}):`)
		: t(`Envía a (${method}):`, `Send to (${method}):`)),
	rechargeDoneAmount: (value) => t(`¡Recibidos ${fs.money(value)}!`, `${fs.money(value)} received!`),

	// Vista de Favoritos de Fluxer.
	favorites: t('Favoritos', 'Favorites'),
	favCount: (n) => (n === 1 ? t('1 título', '1 title') : t(`${n} títulos`, `${n} titles`)),
	favTabAll: t('Todo', 'All'),
	favTabMovies: t('Películas', 'Movies'),
	favTabSeries: t('Series', 'Shows'),
	favStatusAll: t('Todos', 'All'),
	favStatusPending: t('Pendientes', 'To watch'),
	favStatusWatched: t('Vistas', 'Watched'),
	favSort: (by) => t(`Orden: ${by}`, `Sort: ${by}`),
	favSortBy: t('Ordenar por', 'Sort by'),
	favSortNames: {
		SortName: t('Nombre', 'Name'),
		DateCreated: t('Fecha de alta', 'Date added'),
		PremiereDate: t('Fecha de estreno', 'Premiere date'),
		CommunityRating: t('Valoración', 'Community rating'),
		CriticRating: t('Crítica', 'Critic rating'),
		DatePlayed: t('Visto por última vez', 'Last played'),
		Runtime: t('Duración', 'Runtime')
	},
	favSeeAll: (n) => t(`Ver todo (${n})`, `See all (${n})`),
	favNextUp: (ep) => t(`Siguiente: ${ep}`, `Next: ${ep}`),
	favRemaining: (n) => (n === 1 ? t('Te queda 1 episodio', '1 episode left') : t(`Te quedan ${n} episodios`, `${n} episodes left`)),
	favNone: t('Aún no tienes favoritos.', 'No favorites yet.'),
	favNothingPending: t('No tienes nada pendiente en favoritos.', 'Nothing left to watch in your favorites.'),
	favNothingWatched: t('Aún no has visto nada de tus favoritos.', 'You have not watched any of your favorites yet.'),
	favSettings: t('Ajustes', 'Settings'),
	favViewStyle: t('Vista', 'View'),
	favImageSize: t('Tamaño de imagen', 'Image size'),
	favSizes: {small: t('Pequeño', 'Small'), medium: t('Mediano', 'Medium'), large: t('Grande', 'Large'), extraLarge: t('Muy grande', 'Extra large')},
	favViews: {fluxer: t('Vista Fluxer', 'Fluxer view'), home: t('Vista de inicio', 'Home view'), library: t('Vista de biblioteca', 'Library view')},
	favGroups: {
		series: t('Series', 'Shows'),
		movie: t('Películas', 'Movies'),
		episode: t('Episodios', 'Episodes'),
		collection: t('Colecciones', 'Collections'),
		person: t('Personas', 'People'),
		musicVideo: t('Vídeos musicales', 'Music videos'),
		artist: t('Artistas', 'Artists'),
		album: t('Álbumes', 'Albums'),
		song: t('Canciones', 'Songs')
	}
};
