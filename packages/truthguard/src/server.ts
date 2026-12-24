import { confirmSource, registryVersion, sources, type SourceId } from './sources.ts';

// Optional Web API handler for the companion. No user context, URL parameter
// forwarding, or dependence on a specific server runtime.
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const scheme = query.get('scheme');
  if (query.size !== 1 || (scheme !== 'cdc' && scheme !== 'gst')) {
    return new Response(null, { status: 400 });
  }
  const ids: SourceId[] = scheme === 'gst' ? ['payout'] : ['sms-bank', 'mobile'];
  const results = await Promise.all(ids.map(async (id) =>
    await confirmSource(id).catch(() => false) ? sources[id].url : null));
  const confirmed = results.filter(Boolean);
  return Response.json({ confirmed, version: registryVersion, checkedAt: Date.now() }, {
    status: confirmed.length ? 200 : 503,
    headers: { 'cache-control': 'no-store', 'access-control-allow-origin': '*' },
  });
}
