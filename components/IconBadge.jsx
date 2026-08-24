const COLOR = {
  cream: 'var(--color-cream)',
  zest: 'var(--color-zest)',
  iris: 'var(--color-iris)',
  coral: 'var(--color-coral)',
  signal: 'var(--color-signal)',
  ink: 'var(--color-ink)',
};

// Simple two-tone icons built from clean geometric primitives (rects,
// circles, well-known glyph shapes) rather than hand-guessed bezier curves,
// per DESIGN.md's icon-badge component. `fill: true` icons render solid.
const ICONS = {
  dollar: {
    body: (
      <path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    ),
  },
  wallet: {
    body: (
      <>
        <rect x="3" y="6.5" width="18" height="12.5" rx="2.5" />
        <path d="M3 10.5h18" />
        <path d="M14.5 13a1.5 1.5 0 0 0 0 3H21v-3h-6.5Z" />
      </>
    ),
  },
  transit: {
    body: (
      <>
        <rect x="5" y="4.5" width="14" height="12" rx="3" />
        <path d="M5 11.5h14" />
        <path d="M8 15v1.5M16 15v1.5" />
        <circle cx="8" cy="19" r="1.4" fill="var(--color-ink)" stroke="none" />
        <circle cx="16" cy="19" r="1.4" fill="var(--color-ink)" stroke="none" />
      </>
    ),
  },
  moon: {
    body: <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z" />,
  },
  laundry: {
    body: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2.5" />
        <circle cx="7" cy="5.7" r=".55" fill="var(--color-ink)" stroke="none" />
        <circle cx="9.3" cy="5.7" r=".55" fill="var(--color-ink)" stroke="none" />
        <circle cx="12" cy="14" r="4.6" />
        <circle cx="12" cy="14" r="1.9" />
      </>
    ),
  },
  heart: {
    fill: true,
    body: (
      <path d="M20.8 4.9a5.5 5.5 0 0 0-7.8 0L12 5.9l-1-1a5.5 5.5 0 1 0-7.8 7.8l1 1L12 21.4l7.8-7.7 1-1a5.5 5.5 0 0 0 0-7.8Z" />
    ),
  },
  home: {
    body: <path d="M3.5 11.5 12 4l8.5 7.5M5.5 10v9.5a1 1 0 0 0 1 1h4v-6h3v6h4a1 1 0 0 0 1-1V10" />,
  },
  match: {
    fill: true,
    body: <path d="M12 3.2l1.7 5.6 5.6 1.7-5.6 1.7L12 17.8l-1.7-5.6-5.6-1.7 5.6-1.7L12 3.2Z" />,
  },
  question: {
    body: (
      <>
        <path d="M8.5 9a3.5 3.5 0 1 1 5.3 3c-1 .7-1.8 1.3-1.8 2.5v.5" />
        <circle cx="12" cy="18.3" r=".6" fill="var(--color-ink)" stroke="none" />
      </>
    ),
  },
};

export default function IconBadge({ icon = 'home', color = 'zest', size = 34, sticker = false, className = '' }) {
  const def = ICONS[icon] ?? ICONS.home;
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${sticker ? 'border-4 border-white shadow-[0_4px_10px_rgba(21,22,27,0.24)]' : ''} ${className}`}
      style={{ width: size, height: size, background: COLOR[color] }}
    >
      <svg
        width={size * 0.56}
        height={size * 0.56}
        viewBox="0 0 24 24"
        fill={def.fill ? 'var(--color-ink)' : 'none'}
        stroke="var(--color-ink)"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {def.body}
      </svg>
    </span>
  );
}
