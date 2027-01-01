import assert from 'node:assert/strict'
import { percentOf, titleKey } from './fluxerSagaProgress.js'

assert.equal(titleKey({ Type: 'Movie', ProviderIds: { Tmdb: '603' } }), 'movie:603')
assert.equal(titleKey({ Type: 'Series', ProviderIds: { tmdb: '1399' } }), 'series:1399')
assert.equal(titleKey({ Type: 'Movie', ProviderIds: {} }), '')
assert.equal(percentOf(['movie:603', 'movie:604'], { 'movie:603': true }), 0.5)
assert.equal(percentOf(undefined, { 'movie:603': true }), 0)
console.log('fluxerSagaProgress: bien')
