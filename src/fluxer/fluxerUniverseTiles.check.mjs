import assert from 'node:assert/strict'
import { aloneItems, duelGroups, parseUniverse, universeDuels, universeTiles } from './fluxerUniverseTiles.js'

const universe = parseUniverse({
  id: 1, name: 'Marvel', card_image: '', music_url: 'm.mp3', hero_image: 'h.jpg', movies: 2, series: 1,
  sagas: [
    { id: 7, name: 'Películas', music_url: 's.mp3', keys: ['movie:1', 'movie:9'], total: 5 },
    { id: 8, name: 'Series', keys: ['series:1'], total: 1 },
    { id: 9, name: 'Por llegar', keys: [], total: 2 },
    { id: 10, name: 'Vacía', keys: [] },
    { id: 11, name: 'El servidor no la da', keys: ['movie:50'], total: 1 },
  ],
})
assert.equal(universe.card, 'h.jpg')
assert.equal(universe.music, 'm.mp3')
assert.deepEqual(universe.sagas.slice(0, 2).map((s) => s.music), ['s.mp3', ''])
assert.equal(parseUniverse({ id: 2, music_url: null }).music, '')
// La película y la serie con el mismo id no se confunden.
const tiles = universeTiles(universe, { 'movie:1': { Id: 'm1' }, 'series:1': { Id: 's1' } })
assert.deepEqual(tiles.map((t) => [t.id, t.items.map((i) => i.Id).join()]), [[7, 'm1'], [8, 's1']])
assert.deepEqual(universeTiles(universe, {}), [])
assert.equal(parseUniverse(null), null)
// Las parejas: si falta una de las dos, no sale; el último año, lo primero.
const original = (date) => ({ items: [], release_date: date })
const copies = parseUniverse({
  id: 3, name: 'The Asylum', side_by_side: true,
  items: [], sagas: [{ id: 1, name: 'Tiburones', keys: ['movie:1', 'movie:2', 'movie:3'] }, { id: 2, name: 'Más', keys: ['movie:1', 'movie:4'] }],
  pairs: [
    { key: 'movie:1', release_date: '2020-03-02', original: original('2020-03-01') },
    { key: 'movie:2', release_date: '2026-01-01', original: original('2026-01-31') },
    { key: 'movie:3', release_date: '2020-01-01', original: original('2020-01-01') },
    { key: 'movie:4', release_date: null, original: original('2019-01-01') },
  ],
})
assert.deepEqual(copies.pairs.map((p) => p.days), [1, -30, 0, null])
const have = { 'movie:1': { Id: 'a' }, 'movie:2': { Id: 'b' }, 'movie:3': { Id: 'c' }, 'movie:4': { Id: 'd', ProductionYear: 2019 }, 'movie:5': { Id: 'e' } }
const duels = universeDuels(copies, have, { 'movie:1': {}, 'movie:2': {}, 'movie:4': {} })
assert.deepEqual(duels.map((d) => d.key), ['movie:1', 'movie:2', 'movie:4'])
assert.deepEqual(duelGroups(copies, duels).map((g) => [g.year, g.name, g.duels.map((d) => d.key).join()]), [[2026, '', 'movie:2'], [0, 'Tiburones', 'movie:1'], [0, 'Más', 'movie:4']])
assert.deepEqual(duelGroups(copies, []), [])
assert.deepEqual(aloneItems(copies, have).map((i) => i.Id), ['e'])
assert.equal(universe.sideBySide, false)
console.log('fluxerUniverseTiles: bien')
