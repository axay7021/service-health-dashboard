# Service health: a daily operations dashboard
A small TypeScript web app to help an operations lead prioritize investigations, not an alerting or monitoring service.

## Run
Node.js 22.18+ required. No packages to install.

```sh
npm start
```

Open http://127.0.0.1:3000. A clean checkout uses a clearly labeled synthetic demo. To review the supplied assessment data, download the JSON from your candidate dashboard, save it as `data/service-usage.json`, and restart. The supplied data is ignored by Git. Use `npm test` for the checks.

## How it works
The server reads one JSON file at startup and serves `GET /api/usage` (optional `?service=search`) and a single dashboard. Built-in Node HTTP and a small browser script keep setup to one command. An invalid file gets a visible error instead of a silent fallback.

The daily chart opens in a rolling 30-day view. Use **Compare weeks** to see two consecutive seven-day windows side by side. The metric cards and service table always use the weekly comparison, and all chart views respect the service filter. Previous/Next moves the comparison by seven days or the 30-day view by 30 days when another complete window fits within the data. With only 30 days of source data, the 30-day view cannot move.

The two seven-day windows are anchored to the newest valid day across all services, so changing the filter cannot shift the dates. Error rate is summed errors divided by summed requests; zero requests means unknown. Per-service rate changes are comparable only when both windows contain all seven days and nonzero traffic. A change is measured in percentage points. The recommendation is a lead to investigate, not a diagnosis.

Data decisions: exact duplicates are counted once; bad dates or impossible traffic counts are rejected; unexpected capitalization is flagged rather than used to reassign traffic; conflicting rows at the same service/date/region are excluded rather than arbitrarily chosen. Unknown latency and questionable cost don't invalidate otherwise usable traffic, and don't enter these metrics. Daily p95s are never averaged into an overall p95.

Next improvement: show service-level coverage by day, with a clearly labeled data gap rather than suppressing a comparison without explaining which day is missing.

## Hosted demo
The hosted demo uses only independently generated sample records, with one deliberately duplicated entry and one invalid response time. It never loads private data. Vercel serves the dashboard and a small API function that reuses the local calculation and cleaning code.

The deployed endpoint `api/usage.js` is generated from the TypeScript sources. After changing the demo or calculation code, regenerate it with `node scripts/build-hosted-api.mjs` before deploying.

## Code map and developer checks

- `src/metrics.ts`: cleans incoming records and calculates the dashboard metrics.
- `src/server.ts`: loads the data and serves the dashboard and local API.
- `public/app.js`: renders filters, charts, and data notes.
- `test/metrics.test.ts`: checks calculation and data-handling rules.

The app and tests need no installed packages. Install the development tools only
if you want to lint or format the source:

```sh
npm ci
npm run lint
npm run format:check
npm test
```

Run `npm run format` to apply formatting. Do not edit the generated
`api/usage.js` by hand.
