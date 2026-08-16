'use client';

import { useEffect, useRef, useState } from 'react';

function newSessionToken() {
  return globalThis.crypto?.randomUUID?.() ?? null;
}

export default function CommuteLocationInput({
  comparisonId,
  value,
  selectedLocation,
  onValueChange,
  onSelect,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const sessionTokenRef = useRef(null);
  const displayValue = value || selectedLocation?.address || '';
  const listboxId = `commute-suggestions-${comparisonId}`;

  useEffect(() => {
    const query = displayValue.trim();
    if (selectedLocation?.address === displayValue || query.length < 2) {
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      sessionTokenRef.current ||= newSessionToken();
      if (!sessionTokenRef.current) {
        setError('Location search is unavailable in this browser.');
        return;
      }

      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ q: query, sessionToken: sessionTokenRef.current });
        const response = await fetch(`/api/comparisons/${comparisonId}/locations?${params}`, {
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not search locations.');
        setSuggestions(data.suggestions ?? []);
        setActiveIndex(0);
        setOpen((data.suggestions ?? []).length > 0);
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setSuggestions([]);
          setOpen(false);
          setError(requestError.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [comparisonId, displayValue, selectedLocation?.address]);

  function handleChange(event) {
    const nextValue = event.target.value;
    onValueChange(nextValue);
    setSuggestions([]);
    setOpen(false);
    setError('');
    if (selectedLocation && nextValue !== selectedLocation.address) onSelect(null);
  }

  async function chooseSuggestion(suggestion) {
    const sessionToken = sessionTokenRef.current;
    if (!sessionToken) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ mapboxId: suggestion.mapboxId, sessionToken });
      const response = await fetch(`/api/comparisons/${comparisonId}/locations?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not select that location.');
      const location = {
        ...data.location,
        address: data.location.address || suggestion.description,
      };
      onValueChange(location.address);
      onSelect(location);
      setSuggestions([]);
      setOpen(false);
      sessionTokenRef.current = null;
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!open || suggestions.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      chooseSuggestion(suggestions[activeIndex]);
    }
  }

  return (
    <div className="relative w-full">
      <input
        className="w-full border-2 border-ink bg-cream-raised rounded-full px-4 py-2.5 pr-20 text-sm text-center focus:outline-none focus:border-signal"
        placeholder="e.g. Grand Central, or your office address"
        value={displayValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open ? `${listboxId}-${activeIndex}` : undefined}
        autoComplete="off"
        autoFocus
      />
      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink/45">
        {loading ? 'Searching…' : selectedLocation ? 'Selected' : 'NYC only'}
      </span>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border-2 border-ink bg-cream-raised text-left shadow-[var(--shadow-sticker)]"
        >
          {suggestions.map((suggestion, index) => (
            <button
              id={`${listboxId}-${index}`}
              key={suggestion.mapboxId}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              className={`block w-full px-4 py-3 text-left transition-colors ${
                index === activeIndex ? 'bg-signal/20' : 'hover:bg-signal/10'
              } ${index > 0 ? 'border-t border-ink/15' : ''}`}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => chooseSuggestion(suggestion)}
            >
              <span className="block text-sm font-bold text-ink">{suggestion.name}</span>
              <span className="block text-xs text-ink/60">{suggestion.description}</span>
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-2 text-sm font-semibold text-coral">{error}</p>}
      {!error && !selectedLocation && displayValue.trim().length >= 2 && !loading && suggestions.length === 0 && (
        <p className="mt-2 text-xs text-ink/50">Choose a New York City result from the suggestions.</p>
      )}
    </div>
  );
}
