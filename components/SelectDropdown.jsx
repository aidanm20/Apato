'use client';

import { useRef, useState } from 'react';

export default function SelectDropdown({ label, value, onChange, options, className = '', disabled = false, onClick }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const buttonRef = useRef(null);

  const selectedOption = options.find((opt) => opt.value === value);

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!open || options.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + options.length) % options.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const activeOption = options.find((_, i) => i === activeIndex);
      if (!disabled && activeOption && !activeOption.disabled) {
        onChange(activeOption.value);
        setOpen(false);
      }
    }
  }

  return (
    <div className={`relative ${className}`}>
      {label && <label className="block text-xs uppercase tracking-wide text-ink/55 font-bold mb-1">{label}</label>}
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={(e) => {
          onClick?.(e);
          if (!disabled) setOpen(!open);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        className={`w-full border-2 rounded-full px-4 py-2 text-sm font-semibold text-left transition-colors focus:outline-none ${
          disabled
            ? 'border-ink/30 bg-cream/50 text-ink/50 cursor-not-allowed'
            : 'border-ink bg-cream-raised focus:border-signal hover:border-ink/80'
        }`}
      >
        <span className="flex items-center justify-between">
          <span>{selectedOption?.label || value || 'Select...'}</span>
          <span className={`text-xs transition-transform ${open ? 'rotate-180' : ''}`}>▼</span>
        </span>
      </button>

      {open && !disabled && (
        <div className="absolute z-30 top-full mt-2 w-full overflow-hidden rounded-2xl border-2 border-ink bg-cream-raised text-left shadow-[var(--shadow-sticker)]">
          {options.map((option, index) => {
            if (option.disabled) {
              return (
                <div
                  key={option.value}
                  className="block w-full px-4 py-3 text-left text-sm text-ink/40 border-t border-ink/15"
                >
                  <span className="font-bold">{option.label}</span>
                </div>
              );
            }
            return (
              <button
                key={option.value}
                type="button"
                className={`block w-full px-4 py-3 text-left transition-colors text-sm ${
                  selectedOption?.value === option.value ? 'bg-signal/20' : 'hover:bg-signal/10'
                } ${index > 0 ? 'border-t border-ink/15' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                <span className="font-bold text-ink">{option.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
