// GET /api/live?league=uslc : fresh stats for one league. The app calls this each time it opens.
import { buildLeague, LEAGUES } from '../lib/pro.mjs';

const get = async url => {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`Source answered ${res.status}`);
  return res.json();
};
export async function GET(req) {
  const k = new URL(req.url, 'http://x').searchParams.get('league');
  if (!Object.hasOwn(LEAGUES, k ?? '')) return Response.json({ error: 'Unknown league' }, { status: 400 });
  try {
    // Shared for 10 minutes so many visits do not overload the free source.
    return Response.json(await buildLeague(k, get), { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=600' } });
  } catch (e) {
    console.error(k, e);
    return Response.json({ error: 'The stats source is not answering right now' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
