import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { getOrCreateProfile, getProperties } from '@/lib/profile';
import { analyzeComparison } from '@/lib/decisionAnalysis';
import { chooseDecisionAction } from '@/lib/decisionOrchestrator';
import {
  applyProfilePatch,
  applyQuestionOption,
  adaptiveResultForAction,
  interpretFreeTextAnswer,
  recordQuestionAsked,
} from '@/lib/adaptiveQuestion';
import {
  createDecisionState,
  mergeDecisionState,
  saveDecisionState,
  syncAnalysisToState,
} from '@/lib/decisionState';
import { regenerateComparison } from '@/lib/generatePipeline';

async function getHistory(comparisonId) {
  const { data } = await supabase
    .from('conversation_messages')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('created_at');
  return data ?? [];
}

async function loadContext(comparison) {
  const [properties, profile] = await Promise.all([
    getProperties(comparison.id),
    getOrCreateProfile(comparison.id),
  ]);

  const propertyIds = properties.map((property) => property.id);
  const { data: commutes } = propertyIds.length
    ? await supabase.from('commute_results').select('property_id, duration_minutes').in('property_id', propertyIds)
    : { data: [] };
  const commuteByPropertyId = Object.fromEntries((commutes ?? []).map((commute) => [commute.property_id, commute]));
  const propertiesWithFacts = properties.map((property) => {
    if (property.fact_states?.commute || !commuteByPropertyId[property.id]) return property;
    return {
      ...property,
      fact_states: {
        ...(property.fact_states ?? {}),
        commute: {
          status: 'confirmed_present',
          value: commuteByPropertyId[property.id].duration_minutes,
          source: 'calculated',
        },
      },
    };
  });

  return {
    properties: propertiesWithFacts,
    profile,
    state: createDecisionState({ comparison, properties: propertiesWithFacts }),
  };
}

async function saveMessage(comparisonId, role, content, options = null) {
  const row = { comparison_id: comparisonId, role, content };
  if (options) row.options = options;
  await supabase.from('conversation_messages').insert(row);
}

async function persistProfilePatch(profile, patch) {
  const updates = applyProfilePatch(profile, patch);
  if (Object.keys(updates).length === 0) return profile;
  const { data, error } = await supabase
    .from('user_profiles')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', profile.id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

async function evaluateNext(comparison, properties, profile, state) {
  const analysis = analyzeComparison({ properties, profile, state });
  state = syncAnalysisToState(state, analysis);
  const action = chooseDecisionAction(analysis);
  const result = adaptiveResultForAction(action, analysis);

  if (action === 'ask_question') {
    state = recordQuestionAsked(state, result);
    await saveDecisionState(comparison.id, state);
    await saveMessage(comparison.id, 'assistant', result.message, result.options);
    if (comparison.status === 'draft') {
      await supabase.from('comparisons').update({ status: 'conversation' }).eq('id', comparison.id);
    }
    return { result, state };
  }

  if (action === 'request_listing_confirmation') {
    state = { ...state, stage: 'listing_confirmation', current_question: null };
    await saveDecisionState(comparison.id, state);
    return { result, state };
  }

  state = { ...state, stage: 'results', current_question: null };
  await saveDecisionState(comparison.id, state);
  await regenerateComparison(comparison.id);
  return { result, state };
}

export async function GET(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });

  const [history, context] = await Promise.all([getHistory(comparisonId), loadContext(comparison)]);
  return Response.json({
    history,
    status: comparison.status,
    current_question: context.state.current_question,
    decision_state: context.state,
  });
}

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });

  if ((comparison.mode ?? 'comparison') !== 'comparison') {
    return Response.json({ error: 'The adaptive vertical slice currently supports comparison mode only.' }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  let { properties, profile, state } = await loadContext(comparison);

  try {
    if (body.seeResults === true) {
      state = mergeDecisionState(state, {
        force_results: true,
        skipped_fields: state.current_question ? [state.current_question.question_id] : [],
      });
      state = { ...state, current_question: null };
      const next = await evaluateNext(comparison, properties, profile, state);
      return Response.json({ ...next.result, decision_state: next.state });
    }

    if (state.current_question && (body.choiceId || body.message?.trim())) {
      const question = state.current_question;
      const option = body.choiceId
        ? question.options.find((candidate) => candidate.id === body.choiceId)
        : await interpretFreeTextAnswer(question, body.message.trim());
      if (!option) return Response.json({ error: 'Unknown choice.' }, { status: 400 });

      const answerText = body.message?.trim() || option.label;
      await saveMessage(comparisonId, 'user', answerText);
      profile = await persistProfilePatch(profile, option.profile_patch);
      state = applyQuestionOption(state, question, option, answerText);
      await saveDecisionState(comparisonId, state);
    } else if (state.current_question) {
      return Response.json({ ...state.current_question, decision_state: state });
    }

    const next = await evaluateNext(comparison, properties, profile, state);
    return Response.json({ ...next.result, decision_state: next.state });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 });
  }
}
