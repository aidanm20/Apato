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
import {
  generateFirstTurnMessages,
  renderObservations,
  renderPatchAcknowledgement,
} from '@/lib/ai/raeDecisionCopy';
import { applyProfilePatch } from '@/lib/profilePatch';
import {
  answersFromLegacyWizardSummary,
  profileHasDecisionInputs,
  updatesFromWizardAnswers,
} from '@/lib/wizardProfile';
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

function isLegacyWizardSummary(message) {
  if (message.role !== 'user') return false;
  const content = message.content ?? '';
  return /My max rent is/i.test(content)
    && /My commute destination is/i.test(content)
    && /(Must-haves:|Dealbreakers:)/i.test(content);
}

function isLegacyConversationStarter(message) {
  return message.role === 'user'
    && /^tell me what(?:'|’)?s the comparison[?.!]*$/i.test((message.content ?? '').trim());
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
    commute_mode: profile?.commute_mode ?? null,
    commute_lat: profile?.commute_lat ?? null,
    commute_lng: profile?.commute_lng ?? null,
    has_pet: profile?.has_pet ?? false,
    pet_details: profile?.pet_details ?? null,
    needs_parking: profile?.needs_parking ?? false,
    parking_preferences: profile?.parking_preferences ?? null,
    must_haves: profile?.must_haves ?? [],
    avoid_conditions: profile?.avoid_conditions ?? [],
    free_text_notes: profile?.free_text_notes ?? null,
    structured_requirements: profile?.structured_requirements ?? [],
    pairwise_preferences: profile?.pairwise_preferences ?? [],
    priorities: profile?.priorities ?? [],
    lifestyle_preferences: profile?.lifestyle_preferences ?? {},
    home_preferences: profile?.home_preferences ?? {},
  };
}

function isMissingStructuredProfileColumn(error) {
  return /(?:structured_requirements|pairwise_preferences).*column|column.*(?:structured_requirements|pairwise_preferences)/i
    .test(error?.message ?? '');
}

function isStaleTemplateOpening(message) {
  if (message.role !== 'assistant') return false;
  const content = String(message.content ?? '');
  return [
    'Hi, I’m Rae. Let me take a look at your listings and priorities.',
    'Hi, I’m Rae. I’ve looked through your listings and priorities.',
    'Hi, I’m Rae. I’ve reviewed',
  ].some((text) => content.startsWith(text))
    || /is part of your routine, so I’ll include what’s nearby/i.test(content)
    || /I’ve got what I need(?:—|\.).*(?:compare|conflicts with your)/i.test(content);
}

function isMissingParkingPreferencesColumn(error) {
  return /parking_preferences.*column|column.*parking_preferences/i.test(error?.message ?? '');
}

function isMissingLifestylePreferencesColumn(error) {
  return /(?:lifestyle_preferences|home_preferences).*column|column.*(?:lifestyle_preferences|home_preferences)/i.test(error?.message ?? '');
}

async function persistWizardAnswers(profile, answers) {
  const updates = updatesFromWizardAnswers(answers, profile);
  const compatibleUpdates = { ...updates };
  const locallyPreserved = {};
  let data;
  let error;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    ({ data, error } = await supabase
      .from('user_profiles')
      .update({ ...compatibleUpdates, updated_at: new Date().toISOString() })
      .eq('id', profile.id)
      .select()
      .single());
    if (!error) break;
    if (isMissingParkingPreferencesColumn(error) && 'parking_preferences' in compatibleUpdates) {
      locallyPreserved.parking_preferences = compatibleUpdates.parking_preferences;
      delete compatibleUpdates.parking_preferences;
      continue;
    }
    if (isMissingLifestylePreferencesColumn(error)) {
      if ('lifestyle_preferences' in compatibleUpdates) {
        locallyPreserved.lifestyle_preferences = compatibleUpdates.lifestyle_preferences;
        delete compatibleUpdates.lifestyle_preferences;
      }
      if ('home_preferences' in compatibleUpdates) {
        locallyPreserved.home_preferences = compatibleUpdates.home_preferences;
        delete compatibleUpdates.home_preferences;
      }
      continue;
    }
    if (isMissingStructuredProfileColumn(error) && 'structured_requirements' in compatibleUpdates) {
      locallyPreserved.structured_requirements = compatibleUpdates.structured_requirements;
      delete compatibleUpdates.structured_requirements;
      continue;
    }
    break;
  }
  if (error) throw new Error(error.message);
  return { ...data, ...locallyPreserved };
}

async function persistProfilePatch(profile, patch) {
  const updates = applyProfilePatch(profile, patch);
  if (Object.keys(updates).length === 0) return profile;
  let { data, error } = await supabase
    .from('user_profiles')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', profile.id)
    .select()
    .single();
  if (error && isMissingStructuredProfileColumn(error)) {
    const { structured_requirements, pairwise_preferences, ...legacyUpdates } = updates;
    if (Object.keys(legacyUpdates).length > 0) {
      ({ data, error } = await supabase
        .from('user_profiles')
        .update({ ...legacyUpdates, updated_at: new Date().toISOString() })
        .eq('id', profile.id)
        .select()
        .single());
    } else {
      data = profile;
      error = null;
    }
    if (!error) {
      data = {
        ...data,
        ...(structured_requirements ? { structured_requirements } : {}),
        ...(pairwise_preferences ? { pairwise_preferences } : {}),
      };
    }
  }
  if (error) throw new Error(error.message);
  return data;
}

async function evaluateNext(comparison, properties, profile, state, { generateResults = false, firstTurn = false } = {}) {
  const analysis = analyzeComparison({ properties, profile, state });
  state = syncAnalysisToState(state, analysis);
  const action = chooseDecisionAction(analysis);
  const result = adaptiveResultForAction(action, analysis);
  const observations = renderObservations(analysis);
  const openingMessages = firstTurn
    ? await generateFirstTurnMessages({
      result,
      observations,
      properties,
      profile,
      analysis,
    })
    : null;
  const responseResult = firstTurn
    ? {
      ...result,
      message: openingMessages.at(-1),
      opening_messages: openingMessages,
    }
    : result;

  if (action === 'ask_question') {
    const isRepeatedQuestion = state.current_question?.question_id === result.question_id;
    state = recordQuestionAsked(state, result);
    await saveDecisionState(comparison.id, state);
    if (!isRepeatedQuestion || firstTurn) {
      for (const [index, message] of (openingMessages ?? [responseResult.message]).entries()) {
        const isLast = index === (openingMessages ?? [responseResult.message]).length - 1;
        await saveMessage(comparison.id, 'assistant', message, isLast ? responseResult.options : null);
      }
    }
    if (comparison.status === 'draft') {
      await supabase.from('comparisons').update({ status: 'conversation' }).eq('id', comparison.id);
    }
    return { result: responseResult, state, observations };
  }

  if (action === 'request_listing_confirmation') {
    state = { ...state, stage: 'listing_confirmation', current_question: null };
    await saveDecisionState(comparison.id, state);
    return { result: responseResult, state, observations };
  }

  state = { ...state, stage: 'results', current_question: null };
  await saveDecisionState(comparison.id, state);
  if (firstTurn) {
    for (const message of openingMessages) {
      await saveMessage(comparison.id, 'assistant', message);
    }
  }
  if (generateResults) await regenerateComparison(comparison.id);
  return { result: responseResult, state, observations };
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
  const legacyWizardMessage = history.find(isLegacyWizardSummary);
  const shouldMigrateLegacyProfile = !profileHasDecisionInputs(context.profile) && legacyWizardMessage;
  const baseVisibleHistory = history.filter((message) => (
    !isLegacyWizardSummary(message)
    && !(legacyWizardMessage && isLegacyConversationStarter(message))
  ));
  const canRefreshOpening = !baseVisibleHistory.some((message) => message.role === 'user');
  const latestFreshGreetingIndex = canRefreshOpening
    ? baseVisibleHistory.findLastIndex((message) => (
      message.role === 'assistant'
      && /^Hi, I(?:’|')m Rae\./.test(String(message.content ?? ''))
      && !isStaleTemplateOpening(message)
    ))
    : -1;
  const visibleHistory = !canRefreshOpening
    ? baseVisibleHistory
    : latestFreshGreetingIndex >= 0
      ? baseVisibleHistory.slice(latestFreshGreetingIndex)
      : baseVisibleHistory.some(isStaleTemplateOpening)
        ? []
        : baseVisibleHistory;
  return Response.json({
    history: visibleHistory,
    status: comparison.status,
    current_question: context.state.current_question,
    decision_state: context.state,
    profile: profileSummary(context.profile),
    observations: renderObservations(context.state),
    bootstrap_profile_answers: shouldMigrateLegacyProfile
      ? answersFromLegacyWizardSummary(legacyWizardMessage.content)
      : null,
  });
}

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  let { properties, profile, state } = await loadContext(comparison);
  let acknowledgement = null;

  try {
    if (body.profileAnswers) {
      profile = await persistWizardAnswers(profile, body.profileAnswers);
      const budgetAnswer = body.profileAnswers.budget;
      const budgetContext = budgetAnswer && typeof budgetAnswer === 'object'
        ? String(budgetAnswer.context ?? '').trim()
        : '';
      if (budgetContext) {
        try {
          const interpretation = await interpretDecisionInput({
            text: `My total monthly housing cost ceiling is $${Number(budgetAnswer.amount).toLocaleString('en-US')}. Additional budget context: ${budgetContext}`,
            profile,
          });
          if (!interpretation.needs_clarification) {
            profile = await persistProfilePatch(profile, interpretation.patch);
          }
        } catch (error) {
          console.error('Could not structure optional budget context:', error);
        }
      }
    }

    if (body.savePriorities === true) {
      await regenerateComparison(comparisonId);
      return Response.json({
        next_action: 'show_results',
        auto_navigate: true,
        ready_for_results: true,
        profile: profileSummary(profile),
      });
    }

    if (body.initialize === true) {
      const next = await evaluateNext(comparison, properties, profile, state, { firstTurn: true });
      return Response.json({
        ...next.result,
        decision_state: next.state,
        observations: next.observations,
        profile: profileSummary(profile),
        ready_for_results: next.result.next_action === 'show_results',
        auto_navigate: false,
      });
    }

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
    let userMessageToSave = null;

    if (body.choiceId && !exactOption) {
      return Response.json({ error: 'Unknown choice.' }, { status: 400 });
    }

    if (exactOption) {
      const answerText = message || exactOption.label;
      profile = await persistProfilePatch(profile, exactOption.profile_patch);
      acknowledgement = renderPatchAcknowledgement(exactOption.profile_patch);
      state = applyQuestionOption(state, question, exactOption, answerText);
      await saveDecisionState(comparisonId, state);
      userMessageToSave = answerText;
    } else if (message) {
      const interpretation = await interpretDecisionInput({ text: message, profile, question, properties, state });
      const isConversationOnly = interpretation.needs_clarification
        || (!interpretation.answered_choice_id && interpretation.patch.operations.length === 0);
      if (isConversationOnly) {
        await saveMessage(comparisonId, 'user', message);
        await saveMessage(comparisonId, 'assistant', interpretation.reply, question?.options ?? null);
        const conversationalResult = question
          ? { ...question, message: interpretation.reply }
          : {
            question_id: null,
            message: interpretation.reply,
            options: [],
            readiness: state.readiness,
            next_action: 'show_results',
            done: true,
          };
        return Response.json({
          ...conversationalResult,
          decision_state: state,
          observations: renderObservations(state),
          profile: profileSummary(profile),
          ready_for_results: !question,
          auto_navigate: false,
        });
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
      acknowledgement = interpretation.reply || renderPatchAcknowledgement(combinedPatch);
      if (question && interpretedOption) {
        state = applyQuestionOption(state, question, interpretedOption, message);
        await saveDecisionState(comparisonId, state);
      }
      userMessageToSave = message;
    } else if (question) {
      return Response.json({
        ...question,
        decision_state: state,
        observations: renderObservations(state),
        profile: profileSummary(profile),
      });
    }

    if (userMessageToSave) await saveMessage(comparisonId, 'user', userMessageToSave);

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
    console.error('Failed to process conversation input:', error);
    return Response.json(
      { error: 'Rae could not process that response. Please try again.' },
      { status: 502 },
    );
  }
}
