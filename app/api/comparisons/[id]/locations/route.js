import { authorizeComparison } from '@/lib/authorizeComparison';
import { retrieveLocation, suggestLocations } from '@/lib/mapboxSearch';
import { supabase } from '@/lib/supabase';

const SESSION_TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });

  const search = new URL(request.url).searchParams;
  const sessionToken = search.get('sessionToken') ?? '';
  if (!SESSION_TOKEN_PATTERN.test(sessionToken)) {
    return Response.json({ error: 'Invalid search session.' }, { status: 400 });
  }

  try {
    const mapboxId = search.get('mapboxId')?.trim();
    if (mapboxId) {
      if (mapboxId.length > 512) {
        return Response.json({ error: 'Invalid location.' }, { status: 400 });
      }
      return Response.json({ location: await retrieveLocation(mapboxId, sessionToken) });
    }

    const query = search.get('q')?.trim() ?? '';
    if (query.length < 2 || query.length > 120) {
      return Response.json({ error: 'Enter at least two characters.' }, { status: 400 });
    }
    // Rank results near this comparison's listings.
    const { data: nearby } = await supabase
      .from('comparison_properties')
      .select('lat, lng')
      .eq('comparison_id', comparisonId)
      .not('lat', 'is', null)
      .order('position')
      .limit(1);
    return Response.json({ suggestions: await suggestLocations(query, sessionToken, nearby?.[0] ?? null) });
  } catch (error) {
    const unavailable = /MAPBOX_TOKEN/.test(error.message);
    console.error('Location search failed:', error);
    return Response.json(
      { error: unavailable ? 'Location search is not configured.' : error.message },
      { status: unavailable ? 503 : 502 },
    );
  }
}
