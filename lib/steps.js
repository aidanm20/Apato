export const STEPS = [
  { key: 'properties', label: 'Properties', path: (id) => `/compare/${id}` },
  { key: 'chat', label: 'Conversation', path: (id) => `/compare/${id}/chat` },
  { key: 'profile', label: 'Profile', path: (id) => `/compare/${id}/profile` },
  { key: 'results', label: 'Results', path: (id) => `/compare/${id}/results` },
];

const FURTHEST_BY_STATUS = {
  draft: 1,
  conversation: 2,
  profile_confirmed: 3,
  generated: 3,
};

export function furthestStepIndex(status) {
  return FURTHEST_BY_STATUS[status] ?? 0;
}
