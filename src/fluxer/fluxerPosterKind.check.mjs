import assert from 'node:assert/strict'
import { isCatalan, posterInfo } from './fluxerPosterKind.js'

assert.deepEqual(posterInfo({ Type: 'Movie', Path: '/x/4K/a.mkv', Width: 1920 }), { kind: 'movie', quality: '4K' })
assert.deepEqual(posterInfo({ Type: 'Movie', Path: '/x/a.mkv', Width: 1920, Height: 800 }), { kind: 'movie', quality: 'HD' })
assert.deepEqual(posterInfo({ Type: 'Episode', Path: '/x/tv/a.mkv', Width: 720 }), { kind: 'tv', quality: 'SD' })
assert.deepEqual(posterInfo({ Type: 'Series', Path: '/x/series/a', Width: 1920 }), { kind: 'series', quality: '' })
assert.deepEqual(posterInfo({ Type: 'Movie', Path: '/x/pelis-catala/a.mkv', Width: 1920 }), { kind: 'movie', quality: 'HD', catalan: true })
assert.equal(isCatalan('/x/catala/a'), true)
assert.equal(isCatalan('/x/Catalanes (2020)/a.mkv'), false)
assert.equal(posterInfo({ Type: 'BoxSet' }), null)
console.log('fluxerPosterKind: bien')
