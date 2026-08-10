const SHAPES = [
  'M43.6,-58.6C55.6,-49.6,63.3,-34.8,66.8,-19.1C70.3,-3.5,69.6,13,62.9,26.4C56.2,39.8,43.5,50.1,29.3,57.2C15.1,64.4,-0.6,68.4,-16.2,66.1C-31.8,63.8,-47.3,55.2,-57.4,42C-67.6,28.9,-72.3,11.2,-70.4,-5.6C-68.5,-22.4,-60,-38.3,-47.3,-47.6C-34.7,-56.9,-17.3,-59.7,-0.4,-59.2C16.6,-58.7,33.2,-56.9,43.6,-58.6Z',
  'M39.9,-53.9C51.4,-45.9,59.7,-32.8,63.6,-18.3C67.6,-3.9,67.2,12,61.4,25.6C55.6,39.2,44.4,50.5,31,57.6C17.6,64.7,2,67.7,-13.9,65.9C-29.7,64.1,-45.7,57.6,-56.1,45.7C-66.6,33.9,-71.5,16.9,-70.7,0.5C-69.9,-15.9,-63.5,-31.8,-52.5,-40.1C-41.5,-48.5,-25.9,-49.3,-11.1,-52.1C3.7,-54.9,29,-59.6,39.9,-53.9Z',
];

const COLOR = {
  iris: 'var(--color-iris-soft)',
  coral: 'var(--color-coral)',
  zest: 'var(--color-zest)',
  signal: 'var(--color-signal)',
};

const DRIFT_VARIANTS = ['rl-blob-drift-a', 'rl-blob-drift-b', 'rl-blob-drift-c'];

// Small deterministic hash so each blob gets a stable-but-distinct drift
// timing (duration/delay/path) from its own props, with no client/server
// mismatch and no two neighboring blobs animating in lockstep.
function seedFrom(...parts) {
  const str = parts.join('|');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

// Ambient ornament, freely placed anywhere on the page via `top`/`left`
// (percentages of the relative ancestor, letting values run slightly
// negative or past 100% for an off-screen bleed at the edges). Fixed behind
// content (z-index handled by caller stacking context), never intersects
// readable text — DESIGN.md's Blob Rule / Key Characteristics. Drifts on a
// slow, looping path by default; pass `animate={false}` to opt out.
export default function Blob({
  top = '10%',
  left = '10%',
  color = 'iris',
  size = 420,
  shape = 0,
  opacity = 1,
  animate = true,
}) {
  const seed = seedFrom(top, left, color, shape, size);
  const variant = DRIFT_VARIANTS[seed % DRIFT_VARIANTS.length];
  const duration = 18 + (seed % 10) * 1.4; // ~18s-31.6s, slow and ambient
  const delay = -((seed >> 3) % 12); // negative delay: starts mid-cycle, staggers instances

  return (
    <div
      className={`pointer-events-none absolute -z-10 ${animate ? 'rl-blob-float' : ''}`}
      style={{
        top,
        left,
        width: size,
        height: size,
        opacity,
        transform: 'translate(-50%, -50%)',
        animationName: animate ? variant : undefined,
        animationDuration: animate ? `${duration}s` : undefined,
        animationDelay: animate ? `${delay}s` : undefined,
      }}
      aria-hidden="true"
    >
      <svg viewBox="-100 -100 200 200" width="100%" height="100%">
        <path d={SHAPES[shape % SHAPES.length]} fill={COLOR[color]} />
      </svg>
    </div>
  );
}
