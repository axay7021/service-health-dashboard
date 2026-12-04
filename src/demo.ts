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
