import { useId } from 'react';

const UNDERLINE_PATHS = [
  'M4 10 C34 6.2 65 10.8 96 8.4 C126 6.1 160 6.6 196 9.2',
  'M4 8.8 C38 11.2 67 6.1 101 8.6 C132 10.7 163 5.6 196 7.8',
  'M4 9.8 C35 7.1 69 7.5 99 10 C129 12 163 6.4 196 8.6',
];

export function HandDrawnUnderline({
  children,
  color = 'var(--color-signal)',
  variant = 0,
  className = '',
}) {
  const rawId = useId();
  const filterId = `underline-${rawId.replace(/:/g, '')}`;
  const path = UNDERLINE_PATHS[Math.abs(variant) % UNDERLINE_PATHS.length];

  return (
    <span className={`rl-hand-underline ${className}`}>
      {children}
      <svg
        className="rl-hand-underline__stroke"
        viewBox="0 0 200 18"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <filter id={filterId} x="-4%" y="-35%" width="108%" height="170%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.16 0.55"
              numOctaves="2"
              seed={11 + variant * 7}
              result="pencilNoise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="pencilNoise"
              scale="0.58"
              xChannelSelector="R"
              yChannelSelector="G"
              result="wobbledStroke"
            />
            <feColorMatrix
              in="pencilNoise"
              values="0 0 0 0 0
                      0 0 0 0 0
                      0 0 0 0 0
                      .5 .5 .5 0 -1.05"
              result="paperFlecks"
            />
            <feComposite
              in="wobbledStroke"
              in2="paperFlecks"
              operator="out"
            />
          </filter>
        </defs>
        <path
          d={path}
          fill="none"
          stroke={color}
          strokeWidth="5.35"
          strokeLinecap="round"
          filter={`url(#${filterId})`}
        />
        <path
          d={path}
          fill="none"
          stroke={color}
          strokeWidth="0.9"
          strokeLinecap="round"
          strokeDasharray="1.6 1.15"
          opacity="0.38"
          transform="translate(0 0.85)"
        />
      </svg>
    </span>
  );
}
