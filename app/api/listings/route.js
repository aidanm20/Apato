import { supabase } from '@/lib/supabase';

// Read-only list of the tracked listings pool, for the "pick from tracked
// properties" import method (Section 5.2).
export async function GET() {
  const { data, error } = await supabase
    .from('listings')
    .select('id, address_full, main_photo_url, units(price, price_is_estimate, beds, baths)')
    .eq('status', 'active')
    .limit(50);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ listings: data ?? [] });
}
