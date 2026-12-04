# Service health: a daily operations dashboard
A small TypeScript web app to help an operations lead prioritize investigations, not an alerting or monitoring service.

## Run the demo in one command

From a fresh clone, with Node.js 22.18 or newer:

```sh
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The dashboard starts with 30 days of labeled synthetic data. No package install, JSON download, credentials, or external data source is required.

### Optional: use the supplied assessment data locally

If you already have the supplied JSON, place it at `data/service-usage.json` before running the same `npm start` command (or restart if the server is already running). The app labels this mode **Supplied assessment data**. The file is ignored by Git, is not served as a static file, and is never used by the public demo.

## How it works
The server chooses its data at startup and serves `GET /api/usage` (optional `?service=search`) and a single dashboard. Built-in Node HTTP and a small browser script keep setup to one command. An invalid file gets a visible error instead of a silent fallback.

The daily chart opens in a rolling 30-day view. Use **Compare weeks** to see two consecutive seven-day windows side by side. The metric cards and service table always use the weekly comparison, and all chart views respect the service filter. Previous/Next moves the comparison by seven days or the 30-day view by 30 days when another complete window fits within the data. With only 30 days of source data, the 30-day view cannot move.

The two seven-day windows are anchored to the newest valid day across all services, so changing the filter cannot shift the dates. Error rate is summed errors divided by summed requests; zero requests means unknown. Per-service rate changes are comparable only when both windows contain all seven days and nonzero traffic. A change is measured in percentage points. The recommendation is a lead to investigate, not a diagnosis.

Data decisions: exact duplicates are counted once; bad dates or impossible traffic counts are rejected; unexpected capitalization is flagged rather than used to reassign traffic; conflicting rows at the same service/date/region are excluded rather than arbitrarily chosen. Unknown latency and questionable cost don't invalidate otherwise usable traffic, and don't enter these metrics.

We don’t show an overall p95 because the file only contains daily p95 values, not individual request timings. Averaging the daily values would give a misleading number.

Next improvement: show service-level coverage by day, with a clearly labeled data gap rather than suppressing a comparison without explaining which day is missing.

## Hosted demo
The hosted demo uses only independently generated sample records, with one deliberately duplicated entry and one invalid response time. It never loads private data. Vercel serves the dashboard and a small API function that reuses the local calculation and cleaning code.

The deployed endpoint `api/usage.js` is generated from the TypeScript sources. After changing the demo or calculation code, regenerate it with `node scripts/build-hosted-api.mjs` after `npm ci`. The generated file is committed, so neither reviewers nor the hosted demo need to regenerate it to run the app.

## Code map and developer checks

- `src/metrics.ts`: cleans incoming records and calculates the dashboard metrics.
- `src/server.ts`: loads the data and serves the dashboard and local API.
- `public/app.js`: renders filters, charts, and data notes.
- `test/metrics.test.ts`: checks calculation and data-handling rules.

The app and tests need no installed packages. Install the development tools only
if you want to lint, format, or regenerate the hosted API:

```sh
npm ci
npm run lint
npm run format:check
npm test
```

Run `npm run format` to apply formatting. Do not edit the generated
`api/usage.js` by hand.
