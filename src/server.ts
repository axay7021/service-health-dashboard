import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { clean, summarize } from './metrics.ts';
import { demo } from './demo.ts';
const official = new URL('../data/service-usage.json', import.meta.url);
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
]);
const port = Number(process.env.PORT ?? 3000);
// A fresh checkout runs from local synthetic data. Only a missing assessment
// file allows fallback; an existing but unreadable file must report an error.
let input: unknown = demo,
  source = 'Synthetic demo',
  loadError = false;
try {
  input = JSON.parse(readFileSync(official, 'utf8'));
  source = 'Supplied assessment data';
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'ENOENT') loadError = true;
}
let dataset: ReturnType<typeof clean> | null = null;
try {
  if (!loadError) dataset = clean(input);
} catch {
  // Leave the dataset unset so the API reports the invalid input.
}
export const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const json = (status: number, body: unknown) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(405, { error: 'GET only' });
  }
  if (url.pathname === '/api/usage') {
    if (!dataset)
      return json(503, {
        error:
          'Could not read data/service-usage.json. Check that it is a valid JSON array, then restart the app.',
      });
    const service = url.searchParams.get('service');
    const result = summarize(dataset.rows, service);
    if (service && !result.services.includes(service))
      return json(400, { error: 'Unknown service.' });
    return json(200, { ...result, source, quality: dataset.quality });
  }
  // Serve only the listed UI assets; never resolve arbitrary paths into data/.
  const file = files.get(url.pathname);
  if (!file) return json(404, { error: 'Not found' });
  try {
    const content = readFileSync(new URL('../public/' + file[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8' });
    res.end(content);
  } catch {
    return json(500, { error: 'Could not load the dashboard.' });
  }
});
if (import.meta.url === new URL('file:' + process.argv[1]).href) {
  server.listen(port, '127.0.0.1', () => console.log('Dashboard: http://127.0.0.1:' + port));
}
