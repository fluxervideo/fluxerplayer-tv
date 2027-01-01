import assert from 'node:assert/strict'
import { chartStep, nextDay, recentDays } from './fluxerQuizChart.js'

const days = recentDays({ today: '2027-01-02', days: 4, scores: [{ date: '2026-12-30', score: 800, correct: 7, total: 10 }, { date: '2027-01-01', score: 0, correct: 0, total: 10 }] })
assert.deepEqual(days.map((d) => [d.day, d.month, d.played, d.score]), [[30, 12, true, 800], [31, 12, false, 0], [1, 1, true, 0], [2, 1, false, 0]])
assert.equal(recentDays({ today: '2027-01-02', days: 30, scores: [] }), null)
assert.equal(recentDays(undefined), null)
assert.equal(chartStep(0), 10)
assert.equal(chartStep(1000), 500)
assert.equal(nextDay(days, 3, -1), 2)
assert.equal(nextDay(days, 2, -1), 0)
assert.equal(nextDay(days, 0, -1), 0)
console.log('fluxerQuizChart: bien')
