// Generated from src by scripts/build-hosted-api.mjs. Edit the TypeScript source.
export const demo = Array.from({ length: 30 }, (_, i) =>
  ['search', 'auth-api', 'billing', 'reports', 'media', 'notifications', 'gateway', 'ledger'].map(
    (service, j) => ({
      date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
      service,
      region: 'example-1',
      requests: 6000 + j * 220 + i * 12,
      errors: (j + 1) * 3 + (i >= 23 && j === 0 ? (i - 19) * 13 : 0),
      p95_ms: 100 + j * 10,
      cost_usd: 12 + j,
    }),
  ),
).flat();

// Deliberate sample defects illustrate data handling without real records.
demo.push({ ...demo[0] });
demo[11].p95_ms = -1;

const dayMs = 86400000;
const day = (s) => Date.parse(s + 'T00:00:00Z');
const stamp = (ms) => new Date(ms).toISOString().slice(0, 10);
const isDate = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(day(s)) &&
  stamp(day(s)) === s;
const count = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const metric = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/**
 * Validate the fields needed for request and error counts before grouping.
 * Remove identical records first, then flag records that disagree for the
 * same date, service, and region. Optional fields cannot invalidate traffic.
 */
export function clean(input) {
  if (!Array.isArray(input)) throw new Error('Expected a JSON array of usage rows.');
  const quality = {
    duplicates: 0,
    invalidRows: 0,
    conflictingKeys: 0,
    missingLatency: 0,
    costFlags: 0,
    labelFlags: 0,
  };
  const seen = new Set(),
    groups = new Map();
  for (const raw of input) {
    if (
      !raw ||
      typeof raw !== 'object' ||
      !isDate(raw.date) ||
      typeof raw.service !== 'string' ||
      !raw.service.trim() ||
      typeof raw.region !== 'string' ||
      !raw.region.trim() ||
      !count(raw.requests) ||
      !count(raw.errors) ||
      raw.errors > raw.requests
    ) {
      quality.invalidRows++;
      continue;
    }
    const service = raw.service.trim(),
      region = raw.region.trim();
    const exact = JSON.stringify([
      raw.date,
      raw.service,
      raw.region,
      raw.requests,
      raw.errors,
      raw.p95_ms,
      raw.cost_usd,
    ]);
    if (seen.has(exact)) {
      quality.duplicates++;
      continue;
    }
    seen.add(exact);
    // Flag unexpectedly cased labels rather than silently reassigning traffic.
    if (service !== service.toLowerCase()) {
      quality.labelFlags++;
      continue;
    }
    const row = {
      date: raw.date,
      service,
      region,
      requests: raw.requests,
      errors: raw.errors,
      p95_ms: metric(raw.p95_ms) ? raw.p95_ms : null,
      cost_usd: metric(raw.cost_usd) ? raw.cost_usd : null,
    };
    const key = JSON.stringify([row.date, row.service, row.region]);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  const rows = [];
  // A conflicting group has no reliable winner; choosing either record could
  // hide or exaggerate a spike. Drop the whole group instead.
  for (const group of groups.values()) {
    if (group.length !== 1) {
      quality.conflictingKeys++;
      continue;
    }
    const row = group[0];
    if (row.p95_ms === null) quality.missingLatency++;
    if (row.cost_usd === null) quality.costFlags++;
    rows.push(row);
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  return { rows, quality };
}
// Divide summed errors by summed requests so a high-volume day carries more
// weight than a low-volume one. No requests means unknown, not a 0% error rate.
export function totals(rows) {
  let requests = 0,
    errors = 0;
  for (const row of rows) {
    requests += row.requests;
    errors += row.errors;
  }
  return {
    requests,
    errors,
    errorRate: requests ? errors / requests : null,
    days: new Set(rows.map((row) => row.date)).size,
  };
}
export function summarize(rows, service) {
  const services = [...new Set(rows.map((r) => r.service))].sort();
  // Anchor both weeks to the last usable day across all services. Filtering a
  // service must not shift the window and conceal a recent missing day.
  const end = rows.length ? day(rows[rows.length - 1].date) : null;
  const series = service ? rows.filter((row) => row.service === service) : rows;
  const ranges =
    end === null
      ? null
      : {
          latest: [stamp(end - 6 * dayMs), stamp(end)],
          prior: [stamp(end - 13 * dayMs), stamp(end - 7 * dayMs)],
        };
  const inRange = (r, range) => r.date >= range[0] && r.date <= range[1];
  const table = services
    .map((name) => {
      const own = rows.filter((row) => row.service === name);
      const latest = totals(ranges ? own.filter((r) => inRange(r, ranges.latest)) : []);
      const prior = totals(ranges ? own.filter((r) => inRange(r, ranges.prior)) : []);
      // Show each observed rate, but only compare weeks with traffic and
      // at least one retained row on each date. This is not a region coverage check.
      const delta =
        latest.days === 7 &&
        prior.days === 7 &&
        latest.errorRate !== null &&
        prior.errorRate !== null
          ? latest.errorRate - prior.errorRate
          : null;
      return { name, latest, prior, delta };
    })
    .sort(
      (a, b) =>
        (b.delta ?? -Infinity) - (a.delta ?? -Infinity) ||
        b.latest.errors - a.latest.errors ||
        a.name.localeCompare(b.name),
    );
  const entries = service ? table.filter((x) => x.name === service) : table;
  const recent = ranges ? series.filter((r) => inRange(r, ranges.latest)) : [];
  // Keep navigation bounded even if an input has widely separated dates.
  const historyDays =
    end === null ? 0 : Math.min(366, Math.floor((end - day(rows[0].date)) / dayMs) + 1);
  const chartDays = end === null ? 0 : Math.max(30, historyDays);
  const dailyTotals = new Map();
  if (ranges && end !== null) {
    const start = stamp(end - (chartDays - 1) * dayMs);
    for (const row of series) {
      if (row.date < start || row.date > ranges.latest[1]) continue;
      const t = dailyTotals.get(row.date) ?? { requests: 0, errors: 0 };
      t.requests += row.requests;
      t.errors += row.errors;
      dailyTotals.set(row.date, t);
    }
  }
  // Emit every calendar day so the chart can show gaps explicitly. Only a
  // measured day with requests and no errors gets a genuine zero rate.
  const dailyHistory =
    end === null
      ? []
      : Array.from({ length: chartDays }, (_, i) => {
          const date = stamp(end - (chartDays - 1 - i) * dayMs),
            t = dailyTotals.get(date);
          return { date, errorRate: t?.requests ? t.errors / t.requests : null };
        });
  return {
    services,
    ranges,
    summary: totals(recent),
    table: entries,
    daily: dailyHistory.slice(-30),
    dailyHistory,
    historyDays,
    attention: entries.find((x) => x.delta !== null && x.delta > 0) ?? null,
  };
}

// Keep the public endpoint independent of local assessment files.
const { rows, quality } = clean(demo);

export default {
  fetch(request) {
    const headers = { 'Cache-Control': 'no-store' };
    if (request.method !== 'GET') {
      return Response.json(
        { error: 'GET only' },
        { status: 405, headers: { ...headers, Allow: 'GET' } },
      );
    }
    const service = new URL(request.url).searchParams.get('service');
    const result = summarize(rows, service);
    if (service && !result.services.includes(service)) {
      return Response.json({ error: 'Unknown service.' }, { status: 400, headers });
    }
    return Response.json({ ...result, source: 'Synthetic demo', quality }, { headers });
  },
};
