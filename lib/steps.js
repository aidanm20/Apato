export const STEPS = [
  { key: 'listings', label: 'Add listings', path: (id) => `/compare/${id}/listings` },
  { key: 'priorities', label: 'Set priorities', completedLabel: 'Your priorities', path: (id) => `/compare/${id}/priorities` },
  { key: 'results', label: 'See results', path: (id) => `/compare/${id}/results` },
];

const FURTHEST_BY_STATUS = {
  draft: 1,
  conversation: 1,
  profile_confirmed: 2,
  generated: 2,
};

export function furthestStepIndex(status) {
  return FURTHEST_BY_STATUS[status] ?? 0;
}
