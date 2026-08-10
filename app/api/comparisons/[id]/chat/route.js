import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { getOrCreateProfile, getProperties } from '@/lib/profile';
import { analyzeComparison } from '@/lib/decisionAnalysis';
import { chooseDecisionAction } from '@/lib/decisionOrchestrator';
import {
  applyQuestionOption,
  adaptiveResultForAction,
  recordQuestionAsked,
} from '@/lib/adaptiveQuestion';
import { interpretDecisionInput } from '@/lib/ai/interpretDecisionInput';
import { renderObservations, renderPatchAcknowledgement } from '@/lib/ai/raeDecisionCopy';
import { applyProfilePatch } from '@/lib/profilePatch';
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
  if (!content) return;
  const row = { comparison_id: comparisonId, role, content };
  if (options) row.options = options;
  await supabase.from('conversation_messages').insert(row);
}

function profileSummary(profile) {
  return {
    monthly_budget: profile?.monthly_budget ?? null,
    commute_destination: profile?.commute_destination_address ?? null,
    structured_requirements: profile?.structured_requirements ?? [],
    pairwise_preferences: profile?.pairwise_preferences ?? [],
  };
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

async function evaluateNext(comparison, properties, profile, state, { generateResults = false } = {}) {
  const analysis = analyzeComparison({ properties, profile, state });
  state = syncAnalysisToState(state, analysis);
  const action = chooseDecisionAction(analysis);
  const result = adaptiveResultForAction(action, analysis);
  const observations = renderObservations(analysis);

  if (action === 'ask_question') {
    const isRepeatedQuestion = state.current_question?.question_id === result.question_id;
    state = recordQuestionAsked(state, result);
    await saveDecisionState(comparison.id, state);
    if (!isRepeatedQuestion) await saveMessage(comparison.id, 'assistant', result.message, result.options);
    if (comparison.status === 'draft') {
      await supabase.from('comparisons').update({ status: 'conversation' }).eq('id', comparison.id);
    }
    return { result, state, observations };
  }

  if (action === 'request_listing_confirmation') {
    state = { ...state, stage: 'listing_confirmation', current_question: null };
    await saveDecisionState(comparison.id, state);
    return { result, state, observations };
  }

  state = { ...state, stage: 'results', current_question: null };
  await saveDecisionState(comparison.id, state);
  if (generateResults) await regenerateComparison(comparison.id);
  return { result, state, observations };
}

function findExactOption(question, body) {
  if (body.choiceId) return question.options.find((candidate) => candidate.id === body.choiceId);
  const normalized = body.message?.trim().toLowerCase();
  if (!normalized) return null;
  return question.options.find((candidate) => candidate.label.toLowerCase() === normalized || candidate.id === normalized);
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
    profile: profileSummary(context.profile),
    observations: renderObservations(context.state),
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
  let acknowledgement = null;

  try {
    if (body.seeResults === true) {
      state = mergeDecisionState(state, {
        force_results: true,
        skipped_fields: state.current_question?.question_id ? [state.current_question.question_id] : [],
      });
      state = { ...state, current_question: null };
      const next = await evaluateNext(comparison, properties, profile, state, { generateResults: true });
      return Response.json({
        ...next.result,
        decision_state: next.state,
        observations: next.observations,
        profile: profileSummary(profile),
        auto_navigate: true,
      });
    }

    const message = body.message?.trim();
    const question = state.current_question;
    const exactOption = question ? findExactOption(question, body) : null;

    if (body.choiceId && !exactOption) {
      return Response.json({ error: 'Unknown choice.' }, { status: 400 });
    }

    if (exactOption) {
      const answerText = message || exactOption.label;
      await saveMessage(comparisonId, 'user', answerText);
      profile = await persistProfilePatch(profile, exactOption.profile_patch);
      acknowledgement = renderPatchAcknowledgement(exactOption.profile_patch);
      state = applyQuestionOption(state, question, exactOption, answerText);
      await saveDecisionState(comparisonId, state);
    } else if (message) {
      await saveMessage(comparisonId, 'user', message);
      const interpretation = await interpretDecisionInput({ text: message, profile, question });
      if (interpretation.needs_clarification) {
        return Response.json({ error: interpretation.clarification_reason || 'That preference is still unclear.' }, { status: 422 });
      }
      const interpretedOption = interpretation.answered_choice_id && question
        ? question.options.find((candidate) => candidate.id === interpretation.answered_choice_id)
        : null;
      const combinedPatch = interpretedOption
        ? {
          operations: [
            ...(interpretedOption.profile_patch?.operations ?? []),
            ...interpretation.patch.operations,
          ].slice(0, 8),
        }
        : interpretation.patch;
      profile = await persistProfilePatch(profile, combinedPatch);
      acknowledgement = renderPatchAcknowledgement(combinedPatch);
      if (question && interpretedOption) {
        state = applyQuestionOption(state, question, interpretedOption, message);
        await saveDecisionState(comparisonId, state);
      }
    } else if (question) {
      return Response.json({
        ...question,
        decision_state: state,
        observations: renderObservations(state),
        profile: profileSummary(profile),
      });
    }

    const next = await evaluateNext(comparison, properties, profile, state);
    if (acknowledgement) await saveMessage(comparisonId, 'assistant', acknowledgement);
    return Response.json({
      ...next.result,
      decision_state: next.state,
      observations: next.observations,
      acknowledgement,
      profile: profileSummary(profile),
      ready_for_results: next.result.next_action === 'show_results',
      auto_navigate: false,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 });
  }
}
