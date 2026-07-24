export default function Chip({ label, selected = false, onClick, disabled = false, size = 'sm' }) {
  const sizeClasses = size === 'xs' ? 'text-xs px-3 py-1.5' : 'text-sm px-3 py-1.5';
  const stateClasses = selected
    ? 'bg-green-700 text-white border-green-700'
    : 'border-gray-300 hover:bg-gray-50';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full border disabled:opacity-50 ${sizeClasses} ${stateClasses}`}
    >
      {label}
    </button>
  );
}
