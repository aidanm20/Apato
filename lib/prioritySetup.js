export function validatePriorityAnswers(answers) {
  const maximum = Number(answers?.budget?.maximum ?? answers?.budget?.amount);
  const comfortable = Number(answers?.budget?.comfortable);
  if (!Number.isFinite(maximum) || maximum <= 0) throw new Error('Maximum monthly cost is required.');
  if (Number.isFinite(comfortable) && comfortable > maximum) {
    throw new Error('Comfortable monthly cost cannot be higher than your maximum.');
  }
}

export function resetPriorityReviewState(state) {
  const next = {
    ...state,
    stage: 'analysis',
    current_question: null,
    answered_intervention_ids: [],
    questions_asked: [],
    remaining_question_limit: 1,
    force_results: false,
  };
  delete next.results_take;
  return next;
}
