'use client';

import { useEffect, useState } from 'react';

const TABS = [
  { key: 'link', label: 'Paste a Listing Link' },
  { key: 'tracked_listing', label: 'Pick a Tracked Listing' },
  { key: 'manual', label: 'Enter Manually' },
];

export default function AddPropertyForm({ comparisonId, onAdded }) {
  const [tab, setTab] = useState('link');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // link tab state
  const [sourceUrl, setSourceUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [linkPropertyId, setLinkPropertyId] = useState(null);
  const [needsManualPaste, setNeedsManualPaste] = useState(false);
  const [linkNotice, setLinkNotice] = useState('');

  // tracked tab state
  const [trackedListings, setTrackedListings] = useState([]);
  const [selectedTrackedId, setSelectedTrackedId] = useState('');

  // manual tab state
  const [manualAddress, setManualAddress] = useState('');
  const [manualRent, setManualRent] = useState('');

  useEffect(() => {
    if (tab === 'tracked_listing' && trackedListings.length === 0) {
      fetch('/api/listings')
        .then((r) => r.json())
        .then((data) => setTrackedListings(data.listings ?? []))
        .catch(() => {});
    }
  }, [tab, trackedListings.length]);

  function resetLinkTab() {
    setSourceUrl('');
    setRawText('');
    setLinkPropertyId(null);
    setNeedsManualPaste(false);
    setLinkNotice('');
  }

  async function handleLinkSubmit() {
    setBusy(true);
    setError('');
    try {
      let propertyId = linkPropertyId;
      if (!propertyId) {
        const createRes = await fetch(`/api/comparisons/${comparisonId}/properties`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: 'link', sourceUrl }),
        });
        const created = await createRes.json();
        if (!createRes.ok) throw new Error(created.error);
        propertyId = created.property.id;
        setLinkPropertyId(propertyId);
      }

      if (!needsManualPaste) {
        // First attempt: try scraping directly (Zillow links only).
        const scrapeRes = await fetch(`/api/comparisons/${comparisonId}/scrape`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ propertyId, sourceUrl }),
        });
        const scraped = await scrapeRes.json();
        if (scrapeRes.ok && scraped.scraped) {
          onAdded(scraped.property);
          resetLinkTab();
          return;
        }
        // Not scrapable (non-Zillow link, or the scrape failed) — fall back
        // to asking for pasted text instead of leaving the user stuck.
        setNeedsManualPaste(true);
        setLinkNotice(
          scraped.fallbackToManualPaste
            ? "We couldn't read this automatically — paste the listing description below and we'll extract the details."
            : scraped.error
        );
        return;
      }

      const extractRes = await fetch(`/api/comparisons/${comparisonId}/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId, sourceUrl, rawText }),
      });
      const extracted = await extractRes.json();
      if (!extractRes.ok) throw new Error(extracted.error);

      onAdded(extracted.property);
      resetLinkTab();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTrackedSubmit() {
    if (!selectedTrackedId) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/comparisons/${comparisonId}/properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'tracked_listing', trackedListingId: selectedTrackedId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onAdded(data.property);
      setSelectedTrackedId('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSubmit() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/comparisons/${comparisonId}/properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'manual',
          address: manualAddress || null,
          rent: manualRent ? Number(manualRent) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onAdded(data.property);
      setManualAddress('');
      setManualRent('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border border-gray-300 rounded-xl bg-white p-5">
      <p className="text-xs uppercase tracking-wide text-gray-500 font-medium mb-3">Add a property</p>
      <div className="flex gap-2 mb-4 flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`text-sm px-3 py-1.5 rounded-full border transition-colors ${
              tab === t.key
                ? 'bg-green-700 text-white border-green-700'
                : 'border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'link' && (
        <div className="space-y-3">
          <input
            className={fieldClass()}
            placeholder="Zillow listing URL"
            value={sourceUrl}
            disabled={!!linkPropertyId}
            onChange={(e) => setSourceUrl(e.target.value)}
          />
          <p className="text-xs text-gray-500">
            Zillow links are read automatically. Other sites aren&rsquo;t supported yet — paste the
            description text if we can&rsquo;t read it.
          </p>

          {needsManualPaste && (
            <>
              {linkNotice && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {linkNotice}
                </p>
              )}
              <textarea
                className={fieldClass()}
                rows={5}
                placeholder="Paste the listing description/details you copied from the page."
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
              />
            </>
          )}

          <button
            onClick={handleLinkSubmit}
            disabled={busy || !sourceUrl.trim() || (needsManualPaste && !rawText.trim())}
            className={primaryButtonClass()}
          >
            {busy
              ? needsManualPaste ? 'Reading listing...' : 'Scraping listing (can take up to a minute)...'
              : 'Add Property'}
          </button>
        </div>
      )}

      {tab === 'tracked_listing' && (
        <div className="space-y-3">
          <select
            className={fieldClass()}
            value={selectedTrackedId}
            onChange={(e) => setSelectedTrackedId(e.target.value)}
          >
            <option value="">Select a tracked listing…</option>
            {trackedListings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.address_full} {l.units?.[0] ? `— $${l.units[0].price}` : ''}
              </option>
            ))}
          </select>
          {trackedListings.length === 0 && (
            <p className="text-xs text-gray-500">No tracked listings yet — nothing here to pick from.</p>
          )}
          <button
            onClick={handleTrackedSubmit}
            disabled={busy || !selectedTrackedId}
            className={primaryButtonClass()}
          >
            {busy ? 'Adding...' : 'Add Property'}
          </button>
        </div>
      )}

      {tab === 'manual' && (
        <div className="space-y-3">
          <input
            className={fieldClass()}
            placeholder="Address"
            value={manualAddress}
            onChange={(e) => setManualAddress(e.target.value)}
          />
          <input
            className={fieldClass()}
            type="number"
            placeholder="Rent ($/mo)"
            value={manualRent}
            onChange={(e) => setManualRent(e.target.value)}
          />
          <p className="text-xs text-gray-500">You&rsquo;ll fill in the rest of the details after adding.</p>
          <button
            onClick={handleManualSubmit}
            disabled={busy}
            className={primaryButtonClass()}
          >
            {busy ? 'Adding...' : 'Add Property'}
          </button>
        </div>
      )}

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-3">{error}</p>
      )}
    </div>
  );
}

function fieldClass() {
  return 'w-full border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700/40 focus:border-green-700';
}

function primaryButtonClass() {
  return 'bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-green-800 disabled:opacity-50';
}
