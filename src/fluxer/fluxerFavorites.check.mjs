import assert from 'node:assert/strict'
import { bucket, cardName, filtersFor, gridGroup, groupsFor, matchesStatus, scopeTypes, sortLocally, statusCounts } from './fluxerFavorites.js'

const items = [
  { Id: 'm1', Type: 'Movie', Name: 'B', UserData: { Played: true } },
  { Id: 'm2', Type: 'Movie', Name: 'A' },
  { Id: 's1', Type: 'Series', Name: 'S' },
  { Id: 'p1', Type: 'Person', Name: 'P' },
  { Id: 'e1', Type: 'Episode', Name: 'Piloto', SeriesName: 'S', ParentIndexNumber: 1, IndexNumber: 2, UserData: { Played: true } },
]
const by = bucket(items)
assert.deepEqual(by.movie.map((i) => i.Id), ['m1', 'm2'])
assert.deepEqual(by.person.map((i) => i.Id), ['p1'])
// Pendientes y Vistas: solo películas, series y episodios.
assert.deepEqual(groupsFor('pending').map((g) => g.key), ['series', 'movie', 'episode'])
assert.equal(groupsFor('all').length, 9)
assert.equal(filtersFor('pending', 'movie'), 'IsFavorite,IsUnplayed')
assert.equal(filtersFor('watched', 'episode'), 'IsFavorite,IsPlayed')
assert.equal(filtersFor('pending', 'person'), 'IsFavorite')
assert.equal(matchesStatus(items[0], 'pending'), false)
assert.equal(matchesStatus(items[3], 'watched'), true)
assert.deepEqual(statusCounts(by, 'all'), { pending: 2, watched: 2 })
assert.deepEqual(statusCounts(by, 'movies'), { pending: 1, watched: 1 })
assert.equal(scopeTypes('series'), 'Series')
assert.equal(gridGroup('all', null), null)
assert.equal(gridGroup('all', 'person'), 'person')
assert.equal(gridGroup('movies', null), 'movie')
assert.equal(cardName(items[4]), 'S · T1 E2')
assert.deepEqual(sortLocally(by.movie, 'SortName').map((i) => i.Id), ['m2', 'm1'])
console.log('fluxerFavorites: bien')
