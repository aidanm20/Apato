import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { propertyId, questionText } = await request.json();
  if (!propertyId || !questionText?.trim()) {
    return Response.json({ error: 'propertyId and questionText are required.' }, { status: 400 });
  }

  const { data: property } = await supabase
    .from('comparison_properties')
    .select('id')
    .eq('id', propertyId)
    .eq('comparison_id', comparisonId)
    .maybeSingle();
  if (!property) {
    return Response.json({ error: 'Property not found in this comparison.' }, { status: 404 });
  }

  const { data, error } = await supabase
    .from('questions')
    .insert({ property_id: propertyId, question_text: questionText.trim(), created_by: 'user', status: 'open' })
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ question: data });
}
