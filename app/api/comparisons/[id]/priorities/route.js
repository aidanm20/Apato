import { authorizeComparison } from '@/lib/authorizeComparison';
import {
  answerPriorityIntervention,
  deferPriorityIntervention,
  loadPrioritiesContext,
  reviewPriorities,
  runPriorityComparison,
  savePriorityAnswers,
} from '@/lib/prioritiesService';
import { answersFromProfile, profileHasDecisionInputs } from '@/lib/wizardProfile';

function completed(comparison, profile) {
  return Boolean(profile?.confirmed || ['profile_confirmed', 'generated'].includes(comparison.status));
}

export async function GET(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });
  try {
    const context = await loadPrioritiesContext(comparison);
    return Response.json({
      answers: answersFromProfile(context.profile),
      profile: context.profile,
      status: comparison.status,
      completed: completed(comparison, context.profile),
      started: profileHasDecisionInputs(context.profile),
      current_intervention: context.state.current_question,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });
  try {
    const body = await request.json();
    const context = await loadPrioritiesContext(comparison);
    const saved = await savePriorityAnswers(comparison, context.profile, context.state, body.answers ?? {});
    return Response.json({ ...saved, completed: false });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}

export async function POST(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });
  try {
    const body = await request.json();
    const context = await loadPrioritiesContext(comparison);
    if (body.action === 'review') {
      return Response.json(await reviewPriorities(comparison, context));
    }
    if (body.action === 'answer_intervention') {
      return Response.json(await answerPriorityIntervention(comparison, context, body.choiceId));
    }
    if (body.action === 'decide_later') {
      return Response.json({ state: await deferPriorityIntervention(comparison, context.state) });
    }
    if (body.action === 'run') {
      return Response.json(await runPriorityComparison(comparison, context.profile));
    }
    return Response.json({ error: 'Unknown priorities action.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}
