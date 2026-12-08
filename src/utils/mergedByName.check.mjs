// Las bibliotecas del mismo nombre en varios servidores son una: node --conditions=browser src/utils/mergedByName.check.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

registerHooks({
  resolve(spec, ctx, next) {
    if (/services\/i18n(\.js)?$/.test(spec)) return { url: 'data:text/javascript,export default (s) => s', shortCircuit: true }
    if (spec.startsWith('.') && !/\.m?js$/.test(spec)) spec += '.js'
    return next(spec, ctx)
  },
})
const { inMergedLibrary, mergeLibrariesByName, mergedLibraryType } = await import('./mergedCopies.js')
const lib = (Id, Name, CollectionType, _serverId) => ({ Id, Name, CollectionType, _serverId })

const out = mergeLibrariesByName([
  lib('1', 'Películas', 'movies', 'a'), lib('2', 'Cine 4K', 'movies', 'a'), lib('3', 'Otros', 'mixed', 'a'),
  lib('4', 'películas ', 'movies', 'b'), lib('5', 'Otros', 'mixed', 'b'),
])
assert.deepEqual(out.map((l) => l.Name), ['Películas', 'Cine 4K', 'Otros', 'Otros'])
assert.equal(out[0]._mergedType, 'movies')
assert.equal(mergedLibraryType(out[0].Id), 'movies')
assert.equal(out[1].Id, '2')
assert.ok(inMergedLibrary(lib('4', 'películas ', 'movies', 'b'), out[0].Id))
assert.ok(!inMergedLibrary(lib('2', 'Cine 4K', 'movies', 'a'), out[0].Id))
console.log('mergedByName ok')
