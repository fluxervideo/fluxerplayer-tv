import assert from 'node:assert/strict'
import { asVersion, keptAmong, sameFile, titleOf, twinStream } from './fluxerSameFile.js'

const no = () => false
const yes = () => true
const file = (Path, Size) => ({ Type: 'Movie', Path, MediaSources: [{ Id: 'v', Path, Size }] })

assert.equal(titleOf('/a/b/Uno (2011) [imdb=tt1].mkv'), 'Uno')
assert.equal(titleOf('/a/Dos.mkv'), 'Dos')
// Mismo tamaño: el mismo archivo.
assert.equal(sameFile(file('/a/x.mkv', 5e9), file('/b/y.mkv', 5e9), no), true)
assert.equal(sameFile(file('/a/x.mkv', 5e9), file('/b/x.mkv', 6e9), no), false)
// En una carpeta de la lista basta el nombre.
assert.equal(sameFile(file('/a/x.mkv', 5e9), file('/b/x.mkv', 6e9), yes), true)
// Sin tamaños, los cuatro últimos trozos.
assert.equal(sameFile(file('/m/1/p/q/r/x.mkv'), file('/n/p/q/r/x.mkv'), no), true)
assert.equal(sameFile(file('/m/1/p/q/r/x.mkv'), file('/n/p/q/z/x.mkv'), no), false)
assert.equal(sameFile({ Type: 'Movie' }, file('/n/x.mkv', 5e9), yes), false)
// Se queda la del acompañante, y lo que no se ha podido leer.
assert.deepEqual(keptAmong([file('/a/x.mkv', 5e9), null, file('/b/y.mkv', 5e9)], { isCompanion: (i) => i === 2, isDirect: no }), [1, 2])
assert.equal(asVersion(file('/a/x.mkv', 5e9), 'otra'), null)
const st = (...idx) => ({ MediaSources: [{ MediaStreams: idx.map((Index) => ({ Type: 'Audio', Index })) }] })
assert.equal(twinStream(st(1, 2), st(3, 4), 'Audio', 2), 4)
assert.equal(twinStream(st(1, 2), st(3), 'Audio', 2), undefined)
assert.equal(twinStream(st(1), st(1), 'Subtitle', -1), -1)
console.log('fluxerSameFile: bien')
