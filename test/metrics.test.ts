import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, summarize, totals } from '../src/metrics.ts';
import { demo } from '../src/demo.ts';
const row = {
  date: '2026-01-01',
  service: 'auth',
  region: 'one',
  requests: 100,
  errors: 5,
  p95_ms: null,
  cost_usd: -1,
};
test('deduplicates exact rows and preserves traffic when optional values are bad', () => {
  const { rows, quality } = clean([
    row,
    row,
    { ...row, service: 'Auth' },
    { ...row, date: '2026-02-30' },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(quality.duplicates, 1);
  assert.equal(quality.labelFlags, 1);
  assert.equal(quality.invalidRows, 1);
  assert.equal(rows[0].p95_ms, null);
  assert.equal(rows[0].cost_usd, null);
});
test('rates are request-weighted and zero requests are unknown', () => {
  const x = clean([row, { ...row, date: '2026-01-02', requests: 10, errors: 5 }]).rows;
  assert.equal(totals(x).errorRate, 10 / 110);
  assert.equal(totals([]).errorRate, null);
});
test('uses full comparable windows and respects the service filter', () => {
  const { rows } = clean(demo);
  assert.equal(summarize(rows, null).attention?.name, 'search');
  assert.equal(summarize(rows, 'auth-api').table.length, 1);
  assert.equal(
    summarize(
      rows.filter((r) => !(r.service === 'search' && r.date === '2026-01-18')),
      'search',
    ).table[0].delta,
    null,
  );
});

test('daily trend reflects selected traffic and leaves missing days unknown', () => {
  const { rows } = clean([
    { ...row, date: '2025-12-16', errors: 1 },
    { ...row, date: '2026-01-14', errors: 5 },
    { ...row, date: '2026-01-14', region: 'two', requests: 400, errors: 5 },
    { ...row, date: '2026-01-14', service: 'billing', requests: 100, errors: 8 },
    { ...row, date: '2026-01-13', requests: 100, errors: 0 },
  ]);
  const trend = summarize(rows, 'auth').daily;
  assert.equal(trend.length, 30);
  assert.deepEqual(trend[0], { date: '2025-12-16', errorRate: 0.01 });
  assert.deepEqual(trend.slice(-14)[0], { date: '2026-01-01', errorRate: null });
  assert.deepEqual(trend.at(-2), { date: '2026-01-13', errorRate: 0 });
  assert.deepEqual(trend.at(-1), { date: '2026-01-14', errorRate: 10 / 500 });
  assert.equal(summarize(rows, null).daily.at(-1)?.errorRate, 18 / 600);
});

test('retains older trend data without shifting the weekly metrics', () => {
  const { rows } = clean([
    { ...row, date: '2025-11-15', errors: 1 },
    { ...row, date: '2026-01-14', errors: 5 },
    { ...row, date: '2026-01-13', service: 'billing', errors: 3 },
  ]);
  const data = summarize(rows, 'auth');
  assert.equal(data.historyDays, 61);
  assert.equal(data.dailyHistory.length, 61);
  assert.equal(data.daily.length, 30);
  assert.deepEqual(data.dailyHistory[0], { date: '2025-11-15', errorRate: 0.01 });
  assert.deepEqual(data.dailyHistory.at(-2), { date: '2026-01-13', errorRate: null });
  assert.equal(data.summary.errors, 5);
  const short = summarize(rows.slice(-1), 'auth');
  assert.equal(short.historyDays, 1);
  assert.equal(short.daily.length, 30);
});
