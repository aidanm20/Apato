import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { extractAnswerUpdates } from '@/lib/answerExtraction';
import { regenerateComparison } from '@/lib/generatePipeline';
import { structuredAnswerConfig } from '@/lib/questionPresentation';

export async function PATCH(request, { params }) {
  const { id: comparisonId, questionId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { answerText, structuredAnswer } = await request.json();
  if (!answerText?.trim()) {
    return Response.json({ error: 'answerText is required.' }, { status: 400 });
  }

  const { data: question } = await supabase
    .from('questions')
    .select('*, comparison_properties!inner(comparison_id)')
    .eq('id', questionId)
    .single();

  if (!question || question.comparison_properties.comparison_id !== comparisonId) {
    return Response.json({ error: 'Question not found in this comparison.' }, { status: 404 });
  }

  const structuredConfig = structuredAnswerConfig(question.question_text);
  const structuredOption = structuredAnswer && structuredConfig?.field === structuredAnswer.field
    ? structuredConfig.options.find((option) => option.value === structuredAnswer.value)
    : null;
  if (structuredAnswer && !structuredOption) {
    return Response.json({ error: 'Invalid structured answer for this question.' }, { status: 400 });
  }

  await supabase.from('questions')
    .update({ status: 'answered', answer_text: answerText.trim() })
    .eq('id', questionId);

  const { data: property } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('id', question.property_id)
    .single();

  let appliedFields = [];
  if (structuredOption) {
    const field = structuredConfig.field;
    const value = structuredOption.value;
    const factState = {
      status: value === false || value === 'none' ? 'confirmed_absent' : 'confirmed_present',
      value,
      source: 'user',
      source_text: answerText.trim(),
    };
    await supabase.from('comparison_properties')
      .update({
        fact_states: { ...(property.fact_states ?? {}), [field]: factState },
        missing_fields: (property.missing_fields ?? []).filter((missingField) => missingField !== field),
        updated_at: new Date().toISOString(),
      })
      .eq('id', property.id);
    appliedFields = [field];
  } else {
    try {
      const { updates, factStates, resolvedFields } = await extractAnswerUpdates(property, question.question_text, answerText);
      if (Object.keys(updates).length > 0 || Object.keys(factStates).length > 0) {
        const missing_fields = (property.missing_fields ?? []).filter((f) => !resolvedFields.includes(f));
        await supabase.from('comparison_properties')
          .update({
            ...updates,
            fact_states: { ...(property.fact_states ?? {}), ...factStates },
            missing_fields,
            updated_at: new Date().toISOString(),
          })
          .eq('id', property.id);
        appliedFields = [...Object.keys(updates), ...Object.keys(factStates)];
      }
    } catch (err) {
      console.error('Answer extraction failed:', err.message);
    }
  }

  let regenerated = false;
  try {
    await regenerateComparison(comparisonId);
    regenerated = true;
  } catch (err) {
    console.error('Recalculation after answer failed:', err.message);
  }

  return Response.json({ appliedFields, regenerated });
}

export async function DELETE(request, { params }) {
  const { id: comparisonId, questionId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { data: question } = await supabase
    .from('questions')
    .select('id, comparison_properties!inner(comparison_id)')
    .eq('id', questionId)
    .single();

  if (!question || question.comparison_properties.comparison_id !== comparisonId) {
    return Response.json({ error: 'Question not found in this comparison.' }, { status: 404 });
  }

  const { error } = await supabase.from('questions').delete().eq('id', questionId);
  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
