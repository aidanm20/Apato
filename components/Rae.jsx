const EXPRESSIONS = {
  default: { mouth: 'M40 66 Q50 72 60 66' },
  happy: { mouth: 'M38 64 Q50 78 62 64' },
  thinking: { mouth: 'M42 68 Q50 66 58 68' },
  celebrate: { mouth: 'M37 62 Q50 80 63 62' },
};

// Rae, the RentLens mascot — placeholder pending a real illustration pass:
// a plain rounded square with a face. Deliberately simple so it doesn't
// pretend to be finished art.
export default function Rae({ size = 64, expression = 'default', className = '' }) {
  const face = EXPRESSIONS[expression] ?? EXPRESSIONS.default;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect x="10" y="10" width="80" height="80" rx="18" fill="var(--color-iris)" stroke="var(--color-ink)" strokeWidth="3.5" />
      <circle cx="38" cy="46" r="4" fill="var(--color-ink)" />
      <circle cx="62" cy="46" r="4" fill="var(--color-ink)" />
      <path d={face.mouth} stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}
