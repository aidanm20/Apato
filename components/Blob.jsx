// Four puffy, cloud-like silhouettes — each a closed Catmull-Rom spline
// through 20 points whose radius is modulated by a low-frequency sine
// (3-4 big lobes) plus light per-point jitter for organic irregularity.
// This reads as a handful of fat rounded bumps fused together (paper-cutout
// cloud), rather than the smaller pebble/kidney ripple this replaces.
import { useId } from 'react';

export const LEGACY_BLOB_SHAPES = [
  'M48.2,14.9 C46.9,21.0 52.3,30.0 50.3,35.5 C48.2,41.0 41.7,46.3 35.9,48.0 C30.1,49.7 21.4,47.7 15.5,45.6 C9.6,43.5 5.2,36.2 0.5,35.4 C-4.2,34.6 -7.2,39.1 -12.6,40.8 C-18.1,42.5 -25.5,45.8 -32.0,45.4 C-38.6,45.1 -48.1,43.2 -51.7,38.7 C-55.2,34.1 -55.2,24.5 -53.3,18.1 C-51.3,11.8 -43.2,5.4 -40.2,0.6 C-37.2,-4.3 -35.7,-6.4 -35.3,-10.9 C-34.9,-15.4 -37.6,-20.5 -37.5,-26.4 C-37.4,-32.4 -37.7,-41.2 -34.8,-46.5 C-31.8,-51.7 -25.4,-56.6 -19.7,-57.9 C-14.1,-59.2 -5.9,-57.6 -0.8,-54.1 C4.4,-50.5 7.6,-40.6 11.3,-36.7 C15.1,-32.8 16.7,-31.7 21.6,-30.6 C26.5,-29.6 34.9,-32.4 40.8,-30.5 C46.7,-28.7 54.1,-24.4 57.1,-19.4 C60.0,-14.5 59.8,-6.6 58.3,-0.8 C56.8,4.9 49.5,8.9 48.2,14.9 Z',
  'M23.6,46.5 C20.6,51.9 15.2,58.1 9.6,60.9 C4.0,63.7 -4.4,65.7 -10.1,63.5 C-15.7,61.2 -21.2,53.4 -24.2,47.5 C-27.2,41.6 -27.3,33.6 -28.2,28.1 C-29.0,22.7 -26.7,18.4 -29.2,14.8 C-31.6,11.3 -38.0,10.8 -42.8,6.8 C-47.6,2.7 -55.1,-3.0 -57.9,-9.2 C-60.8,-15.4 -62.4,-24.9 -59.9,-30.6 C-57.5,-36.2 -49.4,-41.0 -43.1,-43.1 C-36.8,-45.3 -28.4,-44.5 -22.2,-43.5 C-16.0,-42.6 -10.6,-38.8 -5.9,-37.5 C-1.3,-36.2 1.0,-34.8 5.7,-35.6 C10.3,-36.5 15.3,-41.2 21.8,-42.8 C28.3,-44.3 38.5,-46.8 44.8,-44.8 C51.1,-42.7 57.2,-36.3 59.7,-30.4 C62.3,-24.5 62.9,-15.6 59.8,-9.5 C56.8,-3.3 46.5,2.4 41.6,6.6 C36.8,10.8 33.1,12.1 30.9,15.7 C28.6,19.3 29.4,23.1 28.2,28.2 C27.0,33.3 26.7,41.0 23.6,46.5 Z',
  'M-20.7,45.3 C-27.0,46.8 -37.7,48.8 -42.0,45.7 C-46.3,42.5 -47.2,32.5 -46.4,26.2 C-45.7,19.8 -38.9,12.7 -37.5,7.6 C-36.1,2.5 -37.0,0.3 -38.3,-4.4 C-39.6,-9.1 -44.2,-14.7 -45.1,-20.6 C-45.9,-26.5 -46.7,-35.8 -43.4,-39.9 C-40.1,-44.0 -31.4,-45.7 -25.4,-45.0 C-19.3,-44.3 -12.2,-37.1 -7.2,-35.8 C-2.3,-34.5 -0.4,-35.5 4.3,-37.2 C9.0,-38.9 14.9,-44.6 21.0,-45.9 C27.2,-47.2 37.4,-48.3 41.2,-44.8 C45.1,-41.3 44.4,-31.0 44.1,-24.8 C43.8,-18.7 41.0,-12.8 39.6,-8.0 C38.3,-3.2 35.5,-0.4 36.0,4.2 C36.5,8.7 41.3,13.5 42.6,19.5 C43.8,25.5 46.5,35.8 43.7,40.1 C40.8,44.5 31.5,45.4 25.6,45.3 C19.6,45.2 13.0,41.0 8.0,39.6 C3.0,38.2 0.5,35.8 -4.2,36.8 C-9.0,37.7 -14.5,43.8 -20.7,45.3 Z',
  'M40.4,34.0 C36.5,39.4 39.0,51.7 34.7,55.7 C30.3,59.7 20.7,59.6 14.4,58.2 C8.0,56.8 1.1,51.9 -3.4,47.5 C-8.0,43.2 -9.0,34.5 -12.9,31.9 C-16.9,29.3 -20.6,32.0 -26.9,32.0 C-33.2,31.9 -45.1,34.4 -50.9,31.7 C-56.6,28.9 -60.6,21.2 -61.6,15.2 C-62.6,9.3 -60.7,1.0 -56.8,-4.1 C-52.9,-9.2 -43.3,-12.5 -38.3,-15.5 C-33.3,-18.6 -29.4,-19.1 -26.7,-22.5 C-24.1,-25.9 -24.2,-29.2 -22.3,-35.8 C-20.4,-42.3 -19.8,-57.5 -15.3,-61.9 C-10.9,-66.4 -1.2,-65.0 4.5,-62.5 C10.2,-59.9 15.3,-51.7 18.9,-46.5 C22.5,-41.2 24.0,-35.4 26.1,-31.0 C28.2,-26.5 27.5,-22.8 31.7,-19.7 C35.8,-16.6 45.5,-16.6 50.8,-12.6 C56.1,-8.5 62.4,-1.4 63.5,4.6 C64.7,10.6 61.7,18.6 57.9,23.5 C54.0,28.4 44.3,28.7 40.4,34.0 Z',
];

// Broad, asymmetrical paper-cut silhouettes with fewer, gentler turns than
// the original cloud forms.
const SHAPES = [
  'M-62 -18 C-70 -46 -43 -66 -14 -61 C6 -73 39 -63 49 -38 C69 -24 65 11 49 28 C46 56 16 68 -8 56 C-31 70 -61 50 -59 24 C-76 10 -73 -7 -62 -18 Z',
  'M-54 -44 C-31 -67 -2 -56 14 -49 C38 -59 65 -39 63 -14 C78 9 56 35 39 43 C25 67 -7 69 -26 53 C-53 58 -69 31 -61 8 C-76 -11 -70 -35 -54 -44 Z',
  'M-66 -24 C-57 -53 -27 -59 -6 -48 C14 -68 49 -57 55 -30 C76 -12 66 23 48 36 C41 62 6 68 -15 53 C-40 64 -67 43 -64 16 C-79 2 -78 -13 -66 -24 Z',
  'M-50 -54 C-23 -68 -4 -54 9 -40 C30 -54 60 -42 61 -16 C76 4 61 33 40 39 C29 64 -2 66 -20 49 C-47 57 -65 31 -58 7 C-75 -11 -68 -41 -50 -54 Z',
];

const COLOR = {
  iris: 'var(--color-iris-soft)',
  coral: 'var(--color-coral)',
  zest: 'var(--color-zest)',
  signal: 'var(--color-signal)',
};

// The doodle should feel like a cropped fragment of a much larger spontaneous
// marker drawing, not an illustration composed to fit inside the blob. Avoid
// lasso shapes, perfect loops, symmetric spirals, smooth ornamental flourishes,
// and long elegant Bézier tails.
// Each path uses five broad gestures, one incomplete oversized loop, an
// off-center crossing, and endpoints that leave the crop abruptly.
const DOODLES = [
  'M-146 34 C-86 -54 50 -98 130 -54 C174 -30 58 4 -42 32 C-98 48 -30 -8 32 8 C88 23 10 44 72 58 C112 66 66 91 146 118',
  'M142 -70 C55 -112 -78 -84 -124 -22 C-156 20 -47 18 39 -8 C96 -25 38 -43 -24 -18 C-80 4 -10 30 51 42 C104 52 43 88 -150 108',
  'M-124 112 C-96 10 -40 -108 58 -92 C134 -79 143 -22 68 6 C2 31 -61 -4 -18 -34 C34 -70 97 -20 57 41 C30 82 82 109 152 130',
];

const DOODLE_PLACEMENTS = [
  { x: -12, y: 4 },
  { x: -24, y: -18 },
  { x: 18, y: -12 },
];

// Small deterministic hash so each blob gets stable texture and silhouette
// variation with no client/server mismatch.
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
// readable text — DESIGN.md's Blob Rule / Key Characteristics. It stays
// stationary so the result reads like a printed layer rather than motion art.
export function TexturedBlob({
  top = '10%',
  left = '10%',
  color = 'iris',
  size = 420,
  shape,
  opacity = 1,
  rotation = 0,
  visualScale = 1.16,
  textureIntensity,
  pinholeIntensity,
  dryInkIntensity,
  doodleScale = 0.5,
  doodleOpacity = 0.76,
  variant,
  doodle = 'auto',
}) {
  const rawId = useId();
  const id = rawId.replace(/:/g, '');
  const seed = variant ?? seedFrom(top, left, color, shape ?? 'auto', size);
  const shapeIndex = Number.isInteger(shape)
    ? ((shape % SHAPES.length) + SHAPES.length) % SHAPES.length
    : seed % SHAPES.length;
  const microGrainOpacity = textureIntensity ?? 0.28 + (seed % 4) * 0.02;
  const pinholeOpacity = pinholeIntensity ?? 0.86 + (seed % 3) * 0.05;
  const dryInkOpacity = dryInkIntensity ?? 0.22 + (seed % 4) * 0.02;
  const dryInkAngle = -16 + (seed % 7) * 4;
  const doodleRotation = -12 + (seed % 5) * 6;
  const doodlePlacement = DOODLE_PLACEMENTS[seed % DOODLE_PLACEMENTS.length];
  const doodleOffsetX = doodlePlacement.x - 10 + ((seed >>> 2) % 5) * 5;
  const doodleOffsetY = doodlePlacement.y - 8 + ((seed >>> 5) % 5) * 4;
  const roughFilterId = `blob-edge-${id}`;
  const microGrainFilterId = `blob-micro-grain-${id}`;
  const pinholeFilterId = `blob-pinholes-${id}`;
  const dryInkFilterId = `blob-dry-ink-${id}`;
  const doodleFilterId = `blob-doodle-${id}`;
  const clipId = `blob-clip-${id}`;
  const paperMaskId = `blob-paper-mask-${id}`;
  const showDoodle = doodle === true || (doodle === 'auto' && seed % 4 === 0);
  const doodleIndex = seed % DOODLES.length;

  return (
    <div
      className="pointer-events-none absolute -z-10"
      style={{
        top,
        left,
        width: size,
        height: size,
        transform: 'translate(-50%, -50%)',
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="-100 -100 200 200"
        width="100%"
        height="100%"
        style={{ transform: `rotate(${rotation}deg) scale(${visualScale})` }}
      >
        <defs>
          <clipPath id={clipId}>
            <path d={SHAPES[shapeIndex]} />
          </clipPath>
          <filter id={roughFilterId} x="-18%" y="-18%" width="136%" height="136%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.018"
              numOctaves="2"
              seed={(seed % 89) + 1}
              result="edgeNoise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="edgeNoise"
              scale="1.15"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <filter id={microGrainFilterId} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency={`${0.72 + (seed % 7) * 0.025}`}
              numOctaves="2"
              seed={(seed % 97) + 3}
              result="microNoise"
            />
            <feColorMatrix
              in="microNoise"
              values="0 0 0 0 1
                      0 0 0 0 .985
                      0 0 0 0 .94
                      .5 .5 .5 0 -.62"
            />
          </filter>
          <filter id={pinholeFilterId} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency={`${0.18 + (seed % 5) * 0.012}`}
              numOctaves="2"
              seed={(seed % 79) + 19}
              result="pinholeNoise"
            />
            <feColorMatrix
              in="pinholeNoise"
              values="0 0 0 0 0
                      0 0 0 0 0
                      0 0 0 0 0
                      .74 .74 .74 0 -1.5"
            />
            <feMorphology operator="dilate" radius="0.16" />
          </filter>
          <filter id={dryInkFilterId} x="-15%" y="-15%" width="130%" height="130%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.032 0.24"
              numOctaves="3"
              seed={(seed % 73) + 31}
              result="dryPigmentNoise"
            />
            <feColorMatrix
              in="dryPigmentNoise"
              values="0 0 0 0 1
                      0 0 0 0 .985
                      0 0 0 0 .94
                      .55 .55 .55 0 -.78"
            />
          </filter>
          <filter id={doodleFilterId} x="-22%" y="-26%" width="144%" height="152%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.045 0.11"
              numOctaves="2"
              seed={(seed % 83) + 7}
              result="strokeEdgeNoise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="strokeEdgeNoise"
              scale="1.38"
              xChannelSelector="R"
              yChannelSelector="G"
              result="roughLine"
            />
            <feMorphology in="roughLine" operator="dilate" radius="0.3" result="waxyLine" />
            <feMorphology in="roughLine" operator="dilate" radius="1.05" result="fringeArea" />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.34 0.62"
              numOctaves="2"
              seed={(seed % 71) + 43}
              result="dryStrokeNoise"
            />
            <feColorMatrix
              in="dryStrokeNoise"
              values="0 0 0 0 0
                      0 0 0 0 0
                      0 0 0 0 0
                      .55 .55 .55 0 -.92"
              result="dryStrokeGaps"
            />
            <feColorMatrix
              in="dryStrokeNoise"
              values="0 0 0 0 0
                      0 0 0 0 0
                      0 0 0 0 0
                      .64 .64 .64 0 -1.15"
              result="fringeSpeckles"
            />
            <feComposite in="waxyLine" in2="dryStrokeGaps" operator="out" result="dryCore" />
            <feComposite in="fringeArea" in2="fringeSpeckles" operator="in" result="crayonDust" />
            <feMerge>
              <feMergeNode in="crayonDust" />
              <feMergeNode in="dryCore" />
            </feMerge>
          </filter>
          <mask id={paperMaskId} maskUnits="userSpaceOnUse" x="-100" y="-100" width="200" height="200">
            <path d={SHAPES[shapeIndex]} fill="white" />
            <rect
              x="-100"
              y="-100"
              width="200"
              height="200"
              fill="black"
              opacity={pinholeOpacity}
              filter={`url(#${pinholeFilterId})`}
            />
          </mask>
        </defs>

        <g filter={`url(#${roughFilterId})`} opacity={opacity}>
          <g mask={`url(#${paperMaskId})`}>
            <path d={SHAPES[shapeIndex]} fill={COLOR[color] ?? color} />
            <g clipPath={`url(#${clipId})`}>
              <rect
                x="-100"
                y="-100"
                width="200"
                height="200"
                fill="#fffaf0"
                opacity={microGrainOpacity}
                filter={`url(#${microGrainFilterId})`}
              />
              <rect
                x="-125"
                y="-125"
                width="250"
                height="250"
                fill="#fffaf0"
                opacity={dryInkOpacity}
                transform={`rotate(${dryInkAngle})`}
                filter={`url(#${dryInkFilterId})`}
              />
            </g>
          </g>
        </g>
        {showDoodle && (
          <g
            opacity={doodleOpacity}
            transform={`rotate(${doodleRotation}) translate(${doodleOffsetX} ${doodleOffsetY}) scale(${doodleScale})`}
          >
            <path
              d={DOODLES[doodleIndex]}
              fill="none"
              stroke="var(--color-ink)"
              strokeWidth="4.35"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="1"
              filter={`url(#${doodleFilterId})`}
            />
            <path
              d={DOODLES[doodleIndex]}
              fill="none"
              stroke="var(--color-ink)"
              strokeWidth="1.05"
              strokeLinecap="round"
              strokeDasharray="0.55 0.9"
              opacity="0.32"
              transform="translate(0.65 -0.45)"
            />
            <path
              d={DOODLES[doodleIndex]}
              fill="none"
              stroke="var(--color-ink)"
              strokeWidth="0.48"
              strokeLinecap="round"
              strokeDasharray="2.1 0.65 0.3 0.8"
              opacity="0.2"
              transform="translate(-0.75 0.7)"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

export default TexturedBlob;
