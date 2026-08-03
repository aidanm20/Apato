import Link from 'next/link';

const VARIANT = {
  primary:
    'bg-zest text-ink border-ink shadow-[var(--shadow-sticker)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[var(--shadow-sticker-sm)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none',
  secondary:
    'bg-cream-raised text-ink border-ink hover:bg-cream',
};

const SIZE = {
  md: 'px-6 py-3 text-sm',
  lg: 'px-7 py-3.5 text-base',
};

// Pill CTA per DESIGN.md Buttons: full radius, 2px ink border always, sticker
// shadow on primary only, compresses on press.
export default function RLButton({
  href,
  onClick,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled = false,
  className = '',
  children,
}) {
  const classes = `inline-flex items-center justify-center gap-2 rounded-full border-2 font-bold transition-all duration-150 disabled:opacity-40 disabled:pointer-events-none ${VARIANT[variant]} ${SIZE[size]} ${className}`;

  if (href && !disabled) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} onClick={onClick} disabled={disabled} className={classes}>
      {children}
    </button>
  );
}
