#!/usr/bin/env node
// FluxerPlayer TV: aplica la marca (fluxer/branding.json), la versión propia
// (fluxer/version.json) y las imágenes (fluxer/branding/overlay/) sobre los
// ficheros de Moonfin, justo antes de compilar. En git no se cambian, así que
// la marca nunca da conflictos al fusionar una versión nueva de Moonfin.
//
// Si Moonfin cambia un texto que esto busca, para con un error que dice qué
// fichero revisar.
//
//   node fluxer/apply_branding.cjs           aplicar
//   node fluxer/apply_branding.cjs --revert  deshacer (git checkout de lo tocado)

const fs = require('fs');
const path = require('path');
const {execFileSync} = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OVERLAY = path.join(__dirname, 'branding', 'overlay');
// Lista de lo tocado, para --revert. Fuera de git (.git/info/exclude).
const APPLIED = path.join(ROOT, '.fluxer-branding-applied');

const brand = JSON.parse(fs.readFileSync(path.join(__dirname, 'branding.json'), 'utf8'));
const {version} = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8'));

const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

const git = (...args) => execFileSync('git', args, {cwd: ROOT, encoding: 'utf8'});

if (process.argv.includes('--revert')) {
	if (!fs.existsSync(APPLIED)) {
		console.log('apply_branding: no hay nada aplicado.');
		process.exit(0);
	}
	const files = fs.readFileSync(APPLIED, 'utf8').split('\n').filter(Boolean);
	git('checkout', '--', ...files);
	fs.unlinkSync(APPLIED);
	console.log(`apply_branding: deshecho (${files.length} ficheros).`);
	process.exit(0);
}

if (fs.existsSync(APPLIED)) {
	console.error('apply_branding: ya está aplicada. Para volver a aplicarla: node fluxer/apply_branding.cjs --revert');
	process.exit(1);
}

const repoUrl = `https://github.com/${brand.githubRepo}`;
const webos = brand.webosAppId;
const tizenApp = `${brand.tizenPackageId}.${brand.tizenAppName}`;

// [fichero, buscar, reemplazar]. Cada «buscar» tiene que estar (todas sus apariciones se cambian).
const REPLACEMENTS = [
	// Samsung (Tizen). Primero el id completo de la app y después el paquete, que va también en el servicio.
	['packaging/tizen/config.xml', 'id="http://moonfin.org/tizen"', `id="${brand.tizenWidgetId}"`],
	['packaging/tizen/config.xml', 'MoonfinApp.moonfin', tizenApp],
	['packaging/tizen/config.xml', 'MoonfinApp', brand.tizenPackageId],
	['packaging/tizen/config.xml', '<name>Moonfin</name>', `<name>${brand.appName}</name>`],
	['packaging/tizen/config.xml', 'Moonfin Smart Hub Preview Handler Service', `${brand.appName} Smart Hub Preview Handler Service`],
	['packaging/tizen/config.xml', 'A beautiful Jellyfin media client for Samsung Smart TVs.', brand.description],
	['packaging/tizen/config.xml', '<author email="contact@moonfin.org" href="https://github.com/Moonfin-Client/Tizen">Moonfin Contributors</author>', `<author href="${repoUrl}">${brand.publisher}</author>`],
	['packaging/tizen/service/service.js', "packageId + '.moonfin'", `packageId + '.${brand.tizenAppName}'`],

	// LG (webOS). El servicio y la base de datos cuelgan del id de la app.
	['packaging/webos/appinfo.json', '"id": "org.moonfin.webos"', `"id": "${webos}"`],
	['packaging/webos/appinfo.json', '"vendor": "Moonfin"', `"vendor": "${brand.publisher}"`],
	['packaging/webos/appinfo.json', '"title": "Moonfin"', `"title": "${brand.appName}"`],
	['packaging/webos/appinfo.json', '"appDescription": "Jellyfin media client for LG webOS TV"', `"appDescription": "${brand.description}"`],
	['packaging/webos/service/services.json', 'org.moonfin.webos', webos],
	['packaging/webos/service/package.json', 'org.moonfin.webos', webos],
	['packaging/webos/service/service.js', 'org.moonfin.webos', webos],
	['src/services/secureFetch.js', 'luna://org.moonfin.webos.service', `luna://${webos}.service`],
	['src/utils/appLifecycle.js', 'luna://org.moonfin.webos.service', `luna://${webos}.service`],
	['src/platform/webos/storage.js', 'org.moonfin.webos', webos],

	// Nombres de los paquetes y manifiesto del Homebrew Channel (LG).
	['scripts/package.mjs', '`Moonfin_webOS_v', `\`${brand.filePrefix}_webOS_v`],
	['scripts/package.mjs', '`Moonfin_Tizen_Regular_v', `\`${brand.filePrefix}_Tizen_Regular_v`],
	['scripts/package.mjs', "'org.moonfin.webos.manifest.json'", `'${webos}.manifest.json'`],
	['scripts/package.mjs', 'Moonfin is an enhanced Jellyfin client for LG Smart TVs supporting webOS 3+', brand.description],
	['scripts/package.mjs', 'https://raw.githubusercontent.com/Moonfin-Client/Smart-TV/main/packaging/', `https://raw.githubusercontent.com/${brand.githubRepo}/main/fluxer/branding/overlay/packaging/`],
	['scripts/package.mjs', 'https://github.com/Moonfin-Client/Smart-TV', repoUrl],

	// Fire TV con Vega OS. El manifiesto y app.json los rellena vega/build.mjs con esto.
	['vega/build.mjs', "{ id: 'org.moonfin.androidtv', title: 'Moonfin', file: 'Moonfin' }", `{ id: '${brand.vegaAppId}', title: '${brand.appName}', file: '${brand.filePrefix}' }`],
	// Versión sin «-beta.N» en el manifiesto, y un número de compilación que sube con cada beta (la normal es la 99).
	['vega/build.mjs', 'syncManifest(version)\n', "syncManifest(version.split('-')[0])\n"],
	['vega/build.mjs', "const [major, minor, patch] = version.split('.').map(Number)", "const [main, pre] = version.split('-')\n  const [major, minor, patch] = main.split('.').map(Number)"],
	['vega/build.mjs', 'return major * 10000 + minor * 100 + patch', "return (major * 10000 + minor * 100 + patch) * 100 + (pre ? Number(pre.split('.')[1]) : 99)"],
	['vega/shell/package.json', '"appName": "Moonfin"', `"appName": "${brand.appName}"`],

	// OTA: las versiones se publican con etiqueta v<versión> (en este repo ya están las de Moonfin sin «v»).
	['scripts/ota/loader.js', "return C.url + '/' + version + '/moonfin-ota-'", "return C.url + '/v' + version + '/moonfin-ota-'"],

	// Dentro de la app.
	// Cómo se presenta a los servidores y al Hub, como la de Android: «FluxerPlayer for Tizen».
	['src/services/jellyfinApi.js', "appName: 'Moonfin for ", `appName: '${brand.appName} for `],
	['index.html', '<title>Moonfin</title>', `<title>${brand.appName}</title>`],
	['src/services/versionChecker.js', 'https://api.github.com/repos/Moonfin-Client/Smart-TV/releases', `https://api.github.com/repos/${brand.githubRepo}/releases`],
	['src/pages/Settings/settingsSchema.js', 'github.com/Moonfin-Client/Smart-TV', `github.com/${brand.githubRepo}`],

	// Versión propia.
	['package.json', `"version": "${base}"`, `"version": "${version}"`]
];

const touched = new Set();
const failures = [];

for (const [rel, from, to] of REPLACEMENTS) {
	const file = path.join(ROOT, rel);
	const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
	if (text === null || !text.includes(from)) {
		failures.push(`${rel}: no está «${from}»`);
		continue;
	}
	fs.writeFileSync(file, text.split(from).join(to));
	touched.add(rel);
}

if (failures.length) {
	console.error('apply_branding: Moonfin ha cambiado estos ficheros; revisa fluxer/apply_branding.cjs:');
	failures.forEach((line) => console.error(`  - ${line}`));
	if (touched.size) git('checkout', '--', ...touched);
	process.exit(1);
}

// Imágenes: cada una en la misma ruta que la oficial que sustituye.
const listFiles = (dir, prefix = '') => fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
	const rel = prefix + entry.name;
	return entry.isDirectory() ? listFiles(path.join(dir, entry.name), `${rel}/`) : [rel];
});
for (const rel of listFiles(OVERLAY)) {
	const target = path.join(ROOT, rel);
	if (!fs.existsSync(target)) {
		console.error(`apply_branding: la imagen ${rel} no sustituye a ningún fichero de Moonfin.`);
		if (touched.size) git('checkout', '--', ...touched);
		process.exit(1);
	}
	fs.copyFileSync(path.join(OVERLAY, rel), target);
	touched.add(rel);
}

fs.writeFileSync(APPLIED, [...touched].sort().join('\n') + '\n');
console.log(`apply_branding: ${brand.appName} ${version} aplicada (${touched.size} ficheros). Deshacer: node fluxer/apply_branding.cjs --revert`);
