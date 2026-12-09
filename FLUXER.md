# FluxerPlayer TV

Cliente de Fluxer para Samsung (Tizen), LG (webOS) y Fire TV con Vega OS, basado en la app SolidTV
de [Moonfin Smart-TV](https://github.com/Moonfin-Client/Smart-TV) (MPL-2.0).

## Remotos

- `upstream` → Moonfin Smart-TV. `origin` → este repo. Se trabaja en `main`.

Juntar lo nuevo de Moonfin:

```sh
git fetch upstream
git merge upstream/main
```

Después, poner el commit en `moonfinBase` (`fluxer/version.json`) y revisar si
trae funciones que convenga ocultar.

## Dónde está lo propio

- `src/fluxer/`: todo el código propio. `fluxer/`: marca y versión.
- Los ficheros de Moonfin se tocan lo mínimo, con el comentario `// FLUXER`:
  `git grep -n FLUXER -- src ':!src/fluxer'`.

| En `src/fluxer/` | Qué |
|---|---|
| `FluxerLogin`, `fluxerLogin`, `fluxerSession`, `fluxerStore` | entrar con Fluxer, usuarios y sesión |
| `fluxerHub`, `fluxerWatcher`, `fluxerNotices`, `FluxerCards` | FluxerHub: avisos, QR del portal y reportar un problema |
| `fluxerCompanions`, `fluxerTwins`, `fluxerSameFile` | servidores acompañantes y copias del mismo archivo |
| `fluxerSettings`, `fluxerSync` | valores por defecto, ajustes fijados y guardados en la cuenta |
| `fluxerFeatures` | funciones de Moonfin que no salen |
| `fluxerHubHome`, `fluxerRows`, `FluxerAdRow`, `fluxerDetailStyle` | inicio: filas, publicidad y estilo de ficha |
| `fluxerBars`, `FluxerBillboard`, `FluxerKayrousel`, `fluxerTrending` | barra de inicio |
| `FluxerSagas`, `FluxerSaga`, `FluxerPlatforms`, `FluxerTopics`, `fluxerGenres` | sagas, plataformas, temáticas y géneros |
| `FluxerBand`, `fluxerPosterKind`, `fluxerPosterInfo` | tipo y calidad en los pósteres |
| `fluxerTheme`, `fluxerThemes` | tema Fluxer y temas guardados |
| `FluxerScreensaver`, `fluxerSaver` | salvapantallas |
| `fluxerSettingsScreens`, `fluxerPlan` | Mi cuenta Fluxer |

## Marca

- `fluxer/branding.json`: nombre e identificadores. **Los identificadores no
  se cambian nunca**: son los de la app instalada en las teles.
- `fluxer/branding/overlay/`: imágenes que sustituyen a las de Moonfin.
- `node fluxer/apply_branding.cjs` la aplica antes de empaquetar y
  `--revert` la quita. No se guarda en git.

## Compilar y probar

```sh
npm install
npm run build:webos                      # dist/webos-legacy, se abre en un navegador
node scripts/checks.mjs <parte de la ruta>

node fluxer/apply_branding.cjs
npm run package:webos                    # .ipk (necesita @webos-tools/cli)
npm run package:tizen -- --unsigned      # .wgt
node fluxer/apply_branding.cjs --revert
```

## Publicar

Las versiones normales llevan el mismo número que FluxerPlayer para Android y
salen a la vez. Las betas van por su cuenta.

1. `version` en `fluxer/version.json` y su sección en `CHANGELOG-FLUXER.md`.
2. Etiqueta `vX.Y.Z` o `vX.Y.Z-beta.N`: el workflow «FluxerPlayer TV Release»
   compila, firma y publica. Lanzado a mano solo compila.

`…/releases/latest/download/FluxerPlayer_LG.ipk`, `FluxerPlayer_Samsung.wgt` y
`FluxerPlayer_FireTV_Vega.vpkg` llevan siempre a la última versión normal; las betas no cuentan.

Samsung y LG se actualizan solas en segundo plano (`src/fluxer/fluxerUpdate.js`,
`scripts/ota/`): descargan el código nuevo y
comprueban la firma con `fluxer/ota/public.pem`. Si cambia el nombre, los
iconos o los permisos hay que reinstalar.
