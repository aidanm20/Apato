import { supabase } from '@/lib/supabase';
import { answersFromProfile, updatesFromWizardAnswers } from '@/lib/wizardProfile';
import { createDecisionState, mergeDecisionState, saveDecisionState, syncAnalysisToState } from '@/lib/decisionState';
import { analyzeComparison } from '@/lib/decisionAnalysis';
import { adaptiveResultForAction, applyQuestionOption, recordQuestionAsked } from '@/lib/adaptiveQuestion';
import { applyProfilePatch } from '@/lib/profilePatch';
import { regenerateComparison } from '@/lib/generatePipeline';
import { getOrCreateProfile } from '@/lib/profile';
import { resetPriorityReviewState, validatePriorityAnswers } from '@/lib/prioritySetup';

async function propertiesWithCommutes(comparisonId) {
  const { data: properties, error } = await supabase
    .from('comparison_properties')
    .select('*')
    .eq('comparison_id', comparisonId)
    .order('position');
  if (error) throw new Error(error.message);
  const ids = (properties ?? []).map((property) => property.id);
  const { data: commutes } = ids.length
    ? await supabase.from('commute_results').select('property_id, duration_minutes').in('property_id', ids)
    : { data: [] };
  const byId = Object.fromEntries((commutes ?? []).map((commute) => [commute.property_id, commute]));
  return (properties ?? []).map((property) => byId[property.id] && !property.fact_states?.commute
    ? {
        ...property,
        fact_states: {
          ...(property.fact_states ?? {}),
          commute: { status: 'confirmed_present', value: byId[property.id].duration_minutes, source: 'calculated' },
        },
      }
    : property);
}

export async function loadPrioritiesContext(comparison) {
  const [properties, profile] = await Promise.all([
    propertiesWithCommutes(comparison.id),
    getOrCreateProfile(comparison.id),
  ]);
  if (!profile) throw new Error('Could not create a priority profile for this comparison.');
  return {
    properties,
    profile,
    state: createDecisionState({ comparison, properties }),
  };
}

export async function savePriorityAnswers(comparison, profile, state, answers) {
  validatePriorityAnswers(answers);
  const updates = updatesFromWizardAnswers(answers, profile);
  const compatibleUpdates = { ...updates, confirmed: false, updated_at: new Date().toISOString() };
  const locallyPreserved = {};
  let savedProfile;
  let error;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    ({ data: savedProfile, error } = await supabase
      .from('user_profiles')
      .update(compatibleUpdates)
      .eq('id', profile.id)
      .select()
      .single());
    if (!error) break;
    const missingColumn = ['home_preferences', 'lifestyle_preferences', 'parking_preferences', 'structured_requirements', 'pairwise_preferences']
      .find((column) => new RegExp(`${column}.*(?:column|schema cache)|(?:column|schema cache).*${column}`, 'i').test(error.message ?? ''));
    if (!missingColumn || !(missingColumn in compatibleUpdates)) break;
    locallyPreserved[missingColumn] = compatibleUpdates[missingColumn];
    delete compatibleUpdates[missingColumn];
  }
  if (error) throw new Error(error.message);
  savedProfile = { ...savedProfile, ...locallyPreserved };
  const resetState = resetPriorityReviewState(state);
  await saveDecisionState(comparison.id, resetState);
  if (!['generated', 'profile_confirmed'].includes(comparison.status)) {
    await supabase.from('comparisons').update({ status: 'conversation' }).eq('id', comparison.id);
  }
  return { profile: savedProfile, state: resetState, answers: answersFromProfile(savedProfile) };
}

export async function reviewPriorities(comparison, context) {
  let state = syncAnalysisToState(context.state, analyzeComparison(context));
  const intervention = state.interventions.find((item) => (
    item.type === 'ask_user' && ['all_properties_conflict', 'unresolved_tradeoff'].includes(item.reason)
  ));
  if (!intervention || state.remaining_question_limit <= 0 || state.force_results) {
    state = { ...state, current_question: null };
    await saveDecisionState(comparison.id, state);
    return { state, intervention: null };
  }
  const focusedAnalysis = { ...analyzeComparison({ ...context, state }), interventions: [intervention] };
  const question = adaptiveResultForAction('ask_question', focusedAnalysis);
  state = recordQuestionAsked(state, question);
  await saveDecisionState(comparison.id, state);
  return { state, intervention: question };
}

export async function answerPriorityIntervention(comparison, context, choiceId) {
  const question = context.state.current_question;
  const option = question?.options?.find((item) => item.id === choiceId);
  if (!question || !option) throw new Error('That priority choice is no longer available.');
  const updates = applyProfilePatch(context.profile, option.profile_patch ?? { operations: [] });
  let profile = context.profile;
  if (Object.keys(updates).length) {
    const result = await supabase.from('user_profiles').update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', context.profile.id).select().single();
    if (result.error) throw new Error(result.error.message);
    profile = result.data;
  }
  const state = applyQuestionOption(context.state, question, option, option.label);
  await saveDecisionState(comparison.id, state);
  return { profile, state, answers: answersFromProfile(profile) };
}

export async function deferPriorityIntervention(comparison, state) {
  const questionId = state.current_question?.question_id;
  const next = mergeDecisionState(state, {
    force_results: true,
    skipped_fields: questionId ? [questionId] : [],
    answered_intervention_ids: questionId ? [questionId] : [],
  });
  const saved = { ...next, current_question: null, remaining_question_limit: 0 };
  await saveDecisionState(comparison.id, saved);
  return saved;
}

export async function runPriorityComparison(comparison, profile) {
  if (!profile?.monthly_budget) throw new Error('Maximum monthly cost is required.');
  const { error } = await supabase.from('user_profiles')
    .update({ confirmed: true, updated_at: new Date().toISOString() })
    .eq('id', profile.id);
  if (error) throw new Error(error.message);
  await regenerateComparison(comparison.id);
  return { resultsUrl: `/compare/${comparison.id}/results` };
}

export { resetPriorityReviewState, validatePriorityAnswers };
