'use client';

import { useEffect, useRef, useState } from 'react';

const EXPRESSIONS = {
  default: {
    mouth: 'M45 78 C50 83 58 84 64 77 C66 75 69 77 67 80 C61 88 49 88 42 82 C40 80 42 77 45 78 Z',
    leftBrow: 'M30 58 C33 53 41 52 47 55 C49 56 49 58 47 59 C46 60 44 59 43 58 C38 56 34 57 32 60 C31 61 29 60 30 58 Z',
    rightBrow: 'M54 54 C58 50 65 49 70 52 C72 53 72 55 70 56 C69 57 67 56 66 55 C62 53 58 54 56 57 C55 58 53 56 54 54 Z',
    pupilShiftX: 0,
    pupilShiftY: 0,
  },
  happy: {
    mouth: 'M41 76 C48 87 61 88 70 75 C72 72 75 75 73 79 C66 92 48 93 39 81 C36 77 39 74 41 76 Z',
    leftBrow: 'M29 58 C34 52 42 52 48 56 C50 58 47 61 44 59 C39 56 34 57 31 61 Z',
    rightBrow: 'M53 55 C58 49 66 49 72 52 C74 54 71 57 68 56 C63 53 58 54 55 58 Z',
    pupilShiftX: 0,
    pupilShiftY: 0,
  },
  thinking: {
    mouth: 'M48 82 C54 80 59 80 64 82 C67 83 66 87 63 86 C58 84 54 84 49 86 C46 87 45 83 48 82 Z',
    leftBrow: 'M29 59 C33 54 41 52 48 56 C50 58 47 61 44 59 C39 56 34 57 31 62 Z',
    rightBrow: 'M53 53 C59 51 66 52 71 56 C73 58 70 60 68 59 C63 55 59 55 55 57 Z',
    pupilShiftX: 2,
    pupilShiftY: 1,
  },
  celebrate: {
    mouth: 'M42 75 C49 89 63 90 72 74 C74 71 77 74 75 78 C68 94 48 95 39 81 C37 77 40 73 42 75 Z',
    leftBrow: 'M29 58 C34 51 43 51 49 55 C51 57 48 60 45 58 C40 55 34 56 31 61 Z',
    rightBrow: 'M53 54 C58 48 67 48 73 51 C75 53 72 56 69 55 C64 52 58 53 55 57 Z',
    pupilShiftX: 0,
    pupilShiftY: -1,
  },
};

// Rae, the RentWise mascot — placeholder pending a real illustration pass:
// a plain rounded square with a face. Deliberately simple so it doesn't
// pretend to be finished art.
export default function Rae({
  size = 64,
  expression = 'default',
  className = '',
  followPointer = false,
  mirrored = false,
}) {
  const face = EXPRESSIONS[expression] ?? EXPRESSIONS.default;
  const svgRef = useRef(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!followPointer) return undefined;

    const canTrack = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canTrack || reduceMotion) return undefined;

    let frameId = null;
    let pointer = null;

    const updateGaze = () => {
      frameId = null;
      const svg = svgRef.current;
      if (!svg || !pointer) return;

      const bounds = svg.getBoundingClientRect();
      const deltaX = pointer.x - (bounds.left + bounds.width / 2);
      const deltaY = pointer.y - (bounds.top + bounds.height / 2);
      const distance = Math.hypot(deltaX, deltaY);
      if (distance === 0) {
        setGaze({ x: 0, y: 0 });
        return;
      }

      const strength = Math.min(distance / 150, 1);
      const nextX = Number(((deltaX / distance) * 2.4 * strength).toFixed(2));
      const nextY = Number(((deltaY / distance) * 1.7 * strength).toFixed(2));

      setGaze((current) => (
        current.x === nextX && current.y === nextY
          ? current
          : { x: nextX, y: nextY }
      ));
    };

    const handlePointerMove = (event) => {
      pointer = { x: event.clientX, y: event.clientY };
      if (frameId === null) frameId = window.requestAnimationFrame(updateGaze);
    };

    const resetGaze = () => {
      pointer = null;
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      frameId = null;
      setGaze({ x: 0, y: 0 });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('blur', resetGaze);
    document.documentElement.addEventListener('mouseleave', resetGaze);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('blur', resetGaze);
      document.documentElement.removeEventListener('mouseleave', resetGaze);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, [followPointer]);

  // The whole mascot is flipped below, so compensate the live gaze to keep
  // the pupils following the cursor in screen space.
  const pupilShiftX = face.pupilShiftX + (mirrored ? -gaze.x : gaze.x);
  const pupilShiftY = face.pupilShiftY + gaze.y;

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 100 120"
      fill="none"
      className={className}
      style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
      role="img"
      aria-label={`Rae mascot, ${expression} expression`}
    >
      <path
        d="M20 41 C32 37 55 33 69 34 C82 47 91 67 94 94 C95 101 95 105 93 107 C74 116 37 120 12 111 C8 89 9 60 20 41 Z"
        fill="var(--color-rae-body, #CFAAF3)"
      />

      <path
        d="M12 36 C10 29 11 20 16 14 C21 8 28 7 35 7 C46 6 56 10 62 18 C66 23 68 28 68 30 C50 30 29 34 12 39 Z"
        fill="var(--color-rae-hat, #3046E8)"
      />
      <path
        d="M12 35 C29 32 49 28 68 28 L68 32 C49 33 29 37 12 41 Z"
        fill="var(--color-rae-hat-shadow, #1D31B9)"
        opacity="0.7"
      />
      <path
        d="M9 34 C27 33 48 28 66 27 C70 27 71 29 72 33 L75 39 C76 42 73 44 70 44 C50 43 30 47 11 50 C8 50 7 48 7 45 L6 39 C6 36 7 35 9 34 Z"
        fill="var(--color-rae-hat, #3046E8)"
      />
      <g fill="var(--color-rae-hat-shadow, #1D31B9)" opacity="0.82">
        <path d="M14 35 C15 35 16 35 17 35 L18 48 L15 49 Z" />
        <path d="M26 33 C27 33 28 32 29 32 L31 46 L28 47 Z" />
        <path d="M39 31 C40 31 41 30 42 30 L45 44 L42 45 Z" />
        <path d="M53 29 C54 29 55 29 56 29 L59 43 L56 43 Z" />
        <path d="M66 28 C67 28 68 28 69 29 L72 41 L69 43 Z" />
      </g>

      {/* Scale the full eye group around its center to keep every expression aligned. */}
      <g transform="translate(7.7 10.4) scale(0.86)">
        <g transform="translate(-1.5 0)">
          <g className="rl-rae-eye-open">
            <path
              d="M32 64 C32 58 35 54.5 40 54.5 C45 54.5 48 58.5 48 64 C48 70 44.5 73 39.5 73 C35 73 32 69 32 64 Z"
              fill="var(--color-rae-eye-white, #FFFFFF)"
            />
            <ellipse
              cx="41.5"
              cy="62.5"
              rx="6.2"
              ry="8.1"
              fill="var(--color-rae-face, #0B0B0D)"
              transform={`translate(${pupilShiftX} ${pupilShiftY})`}
            />
            <path
              d={face.leftBrow}
              fill="var(--color-rae-face, #0B0B0D)"
            />
            <path
              d="M47 56 C48.2 55.2 49.1 54.2 49.6 53.3 C50.2 52.4 51.6 53.1 51.1 54.1 C50.5 55.5 49.2 56.7 48 57.3 C47 57.7 46.3 56.6 47 56 Z"
              fill="var(--color-rae-face, #0B0B0D)"
            />
          </g>
          <g className="rl-rae-eye-closed" fill="var(--color-rae-face, #0B0B0D)">
            <path d="M32 63 C36 67 43 68 48 63 C49 62 50 64 49 65 C44 70 36 70 31 65 C30 64 31 62 32 63 Z" />
            <path d="M47.5 63 C49 62.4 50 61.3 50.5 60.4 C51 59.5 52.4 60.2 51.9 61.2 C51.3 62.6 50 63.8 48.5 64.3 C47.5 64.6 46.8 63.4 47.5 63 Z" />
          </g>
        </g>
        <g transform="translate(1.5 0)">
          <g className="rl-rae-eye-open">
            <path
              d="M55 60 C55 54 58 50.5 63 50.5 C68 50.5 71 54.5 71 60 C71 66 67.5 69 62.5 69 C58 69 55 65 55 60 Z"
              fill="var(--color-rae-eye-white, #FFFFFF)"
            />
            <ellipse
              cx="64"
              cy="58.5"
              rx="6.2"
              ry="8.1"
              fill="var(--color-rae-face, #0B0B0D)"
              transform={`translate(${pupilShiftX} ${pupilShiftY})`}
            />
            <path
              d={face.rightBrow}
              fill="var(--color-rae-face, #0B0B0D)"
            />
            <path
              d="M70 52 C71.2 51.2 72.1 50.2 72.6 49.3 C73.2 48.4 74.6 49.1 74.1 50.1 C73.5 51.5 72.2 52.7 71 53.3 C70 53.7 69.3 52.6 70 52 Z"
              fill="var(--color-rae-face, #0B0B0D)"
            />
          </g>
          <g className="rl-rae-eye-closed" fill="var(--color-rae-face, #0B0B0D)">
            <path d="M55 59 C59 63 66 64 71 59 C72 58 73 60 72 61 C67 66 59 66 54 61 C53 60 54 58 55 59 Z" />
            <path d="M70.5 59 C72 58.4 73 57.3 73.5 56.4 C74 55.5 75.4 56.2 74.9 57.2 C74.3 58.6 73 59.8 71.5 60.3 C70.5 60.6 69.8 59.4 70.5 59 Z" />
          </g>
        </g>
      </g>

      <path
        d={face.mouth}
        fill="var(--color-rae-face, #0B0B0D)"
        transform="translate(0 2)"
      />
    </svg>
  );
}
