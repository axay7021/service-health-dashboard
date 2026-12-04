import { demo } from './demo.ts';
import { clean, summarize } from './metrics.ts';

// Keep the public endpoint independent of local assessment files.
const { rows, quality } = clean(demo);

export default {
  fetch(request: Request): Response {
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
