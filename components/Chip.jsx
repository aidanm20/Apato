export default function Chip({ label, selected = false, onClick, disabled = false, size = 'sm', className = '', ...buttonProps }) {
  const sizeClasses = size === 'xs' ? 'text-xs px-3.5 py-1.5' : 'text-sm px-4 py-2';
  const stateClasses = selected
    ? 'bg-zest border-ink'
    : 'bg-cream-raised border-ink hover:bg-cream';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full border-2 font-semibold text-ink disabled:opacity-40 transition-colors ${sizeClasses} ${stateClasses} ${className}`}
      {...buttonProps}
    >
      {label}
    </button>
  );
}
