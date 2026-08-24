import { loadComparisonResults, publicResultsData } from '@/lib/comparisonResults';
import { supabase } from '@/lib/supabase';

async function activeShare(token) {
  const { data, error } = await supabase
    .from('comparison_shares')
    .select('id, comparison_id, comparisons(*)')
    .eq('token', token)
    .eq('enabled', true)
    .maybeSingle();
  return error ? null : data;
}

export async function GET(request, { params }) {
  const { token } = await params;
  const share = await activeShare(token);
  if (!share?.comparisons || share.comparisons.status !== 'generated') {
    return Response.json({ error: 'This share link is not available.' }, { status: 404 });
  }

  const [results, feedbackResult] = await Promise.all([
    loadComparisonResults(share.comparisons),
    supabase
      .from('comparison_share_feedback')
      .select('id, property_id, question_id, kind, author_name, body, created_at')
      .eq('share_id', share.id)
      .order('created_at'),
  ]);
  return Response.json({ ...publicResultsData(results), feedback: feedbackResult.data ?? [] });
}

export async function POST(request, { params }) {
  const { token } = await params;
  const share = await activeShare(token);
  if (!share?.comparisons || share.comparisons.status !== 'generated') {
    return Response.json({ error: 'This share link is not available.' }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const text = String(body.body ?? '').trim().slice(0, 1200);
  const authorName = String(body.authorName ?? '').trim().slice(0, 80) || null;
  const kind = body.questionId ? 'question_answer' : 'note';
  if (!text) return Response.json({ error: 'Write a note or answer first.' }, { status: 400 });

  let propertyId = body.propertyId || null;
  let questionId = body.questionId || null;
  if (questionId) {
    const { data: question } = await supabase
      .from('questions')
      .select('id, property_id, comparison_properties!inner(comparison_id)')
      .eq('id', questionId)
      .maybeSingle();
    if (!question || question.comparison_properties.comparison_id !== share.comparison_id) {
      return Response.json({ error: 'Question not found.' }, { status: 404 });
    }
    propertyId = question.property_id;
  } else if (propertyId) {
    const { data: property } = await supabase
      .from('comparison_properties')
      .select('id')
      .eq('id', propertyId)
      .eq('comparison_id', share.comparison_id)
      .maybeSingle();
    if (!property) return Response.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const { data, error } = await supabase
    .from('comparison_share_feedback')
    .insert({ share_id: share.id, property_id: propertyId, question_id: questionId, kind, author_name: authorName, body: text })
    .select('id, property_id, question_id, kind, author_name, body, created_at')
    .single();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ feedback: data });
}
