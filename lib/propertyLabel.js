// A property's display title everywhere it appears outside forms — the
// user's nickname if they set one, otherwise the address, otherwise a
// positional fallback ("Property 1"). Never falls back to street-address
// parsing here; callers that need a short chart/map label still trim the
// address themselves when there's no nickname.
export function propertyLabel(property, fallback) {
  const nickname = property?.nickname?.trim();
  if (nickname) return nickname;
  return property?.address ?? fallback;
}
