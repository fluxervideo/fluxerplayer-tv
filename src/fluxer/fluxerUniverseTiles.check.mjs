import assert from 'node:assert/strict'
import { parseUniverse, universeTiles } from './fluxerUniverseTiles.js'

const universe = parseUniverse({
  id: 1, name: 'Marvel', card_image: '', hero_image: 'h.jpg', movies: 2, series: 1,
  sagas: [
    { id: 7, name: 'Películas', keys: ['movie:1', 'movie:9'], total: 5 },
    { id: 8, name: 'Series', keys: ['series:1'], total: 1 },
    { id: 9, name: 'Por llegar', keys: [], total: 2 },
    { id: 10, name: 'Vacía', keys: [] },
    { id: 11, name: 'El servidor no la da', keys: ['movie:50'], total: 1 },
  ],
})
assert.equal(universe.card, 'h.jpg')
// La película y la serie con el mismo id no se confunden.
const tiles = universeTiles(universe, { 'movie:1': { Id: 'm1' }, 'series:1': { Id: 's1' } })
assert.deepEqual(tiles.map((t) => [t.id, t.items.map((i) => i.Id).join(), t.missing]), [[7, 'm1', false], [8, 's1', false], [9, '', true]])
assert.deepEqual(universeTiles(universe, {}), [])
assert.equal(parseUniverse(null), null)
console.log('fluxerUniverseTiles: bien')
