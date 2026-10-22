'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import RLButton from '@/components/RLButton';

const ACCEPTED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const TABS = [
  { key: 'link', label: 'Paste a Listing Link' },
  { key: 'photo', label: 'Upload Images' },
  { key: 'manual', label: 'Enter Manually' },
];

// A response that isn't JSON (the platform timing the function out, a proxy
// error page) used to throw "Unexpected token…" from res.json() — turn it
// into a readable error instead.
async function readJson(res) {
  try {
    return await res.json();
  } catch {
    if (res.status === 504) {
      return { error: 'This took too long and the server gave up. Please try again.', timedOut: true };
    }
    return { error: `The server sent back an unexpected response (HTTP ${res.status}). Please try again.` };
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // reader.result is "data:<mediaType>;base64,<data>" — split off the
      // prefix since the API wants mediaType and raw base64 separately.
      const result = String(reader.result);
      const data = result.slice(result.indexOf(',') + 1);
      resolve({ mediaType: file.type, data });
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

// Dedupe on name+size+lastModified so dragging the same file in twice (or a
// second picker pass that re-selects an already-added photo) doesn't add it
// twice.
function fileKey(file) {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

function addPhotoFiles(existing, incoming) {
  const accepted = Array.from(incoming).filter((f) => ACCEPTED_PHOTO_TYPES.includes(f.type));
  const seen = new Set(existing.map(fileKey));
  const merged = [...existing];
  for (const file of accepted) {
    const key = fileKey(file);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(file);
  }
  return merged;
}

// A big, obviously-a-drop-target area (click or drag) with thumbnail
// previews of everything queued so far, replacing the old bare <input
// type=file> which gave no visual sense of "this is where photos go" and
// silently replaced the selection instead of adding to it.
function PhotoDropzone({ files, onChange }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);

  // Object URLs are only for this preview render — revoke the previous batch
  // whenever the file list changes, and on unmount, so they don't leak.
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  function openPicker() {
    inputRef.current?.click();
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      onChange(addPhotoFiles(files, e.dataTransfer.files));
    }
  }

  function removeAt(index) {
    onChange(files.filter((_, i) => i !== index));
  }

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        onClick={openPicker}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openPicker()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center gap-2 text-center border-2 border-dashed rounded-xl px-4 py-8 cursor-pointer transition-colors ${
          dragging ? 'border-signal bg-signal/10' : 'border-ink/40 hover:border-ink hover:bg-cream'
        }`}
      >
        <span className="text-3xl" aria-hidden="true">📷</span>
        <p className="text-sm font-semibold text-ink">Click to upload or drag listing images here</p>
        <p className="text-xs text-ink/60">Screenshots, flyers, or signs · JPG, PNG, WebP</p>
        <input
          ref={inputRef}
          className="hidden"
          type="file"
          accept={ACCEPTED_PHOTO_TYPES.join(',')}
          multiple
          onChange={(e) => {
            if (e.target.files?.length) onChange(addPhotoFiles(files, e.target.files));
            e.target.value = ''; // allow re-selecting the same file later
          }}
        />
      </div>

      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((file, i) => (
            <div key={fileKey(file)} className="relative w-16 h-16 rounded-lg overflow-hidden border-2 border-ink">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previews[i]} alt={file.name} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); removeAt(i); }}
                aria-label={`Remove ${file.name}`}
                className="absolute top-0.5 right-0.5 w-4 h-4 flex items-center justify-center rounded-full bg-ink text-cream text-[10px] leading-none"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AddPropertyForm({ comparisonId, onAdded, onCollapse }) {
  const [tab, setTab] = useState('link');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [nickname, setNickname] = useState('');

  // link tab state
  const [sourceUrl, setSourceUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [linkPropertyId, setLinkPropertyId] = useState(null);
  const [needsManualPaste, setNeedsManualPaste] = useState(false);
  const [linkNotice, setLinkNotice] = useState('');

  // photo tab state
  const [photoFiles, setPhotoFiles] = useState([]);

  // manual tab state
  const [manualAddress, setManualAddress] = useState('');
  const [manualRent, setManualRent] = useState('');
  const [manualImageUrl, setManualImageUrl] = useState('');

  // The link flow creates its property row *before* scraping, so a failed
  // scrape leaves an empty row behind. Track it in a ref too so it can be
  // cleaned up on unmount, where state is no longer readable.
  const draftLinkIdRef = useRef(null);

  function rememberDraftLink(id) {
    draftLinkIdRef.current = id;
    setLinkPropertyId(id);
  }

  // Deletes the not-yet-added link row (if any). Fire-and-forget with
  // keepalive so it still goes through when the form is unmounting.
  function discardDraftLink() {
    const id = draftLinkIdRef.current;
    if (!id) return Promise.resolve();
    draftLinkIdRef.current = null;
    return fetch(`/api/comparisons/${comparisonId}/properties/${id}`, { method: 'DELETE', keepalive: true })
      .catch(() => {});
  }

  useEffect(() => () => discardDraftLink(), []); // eslint-disable-line react-hooks/exhaustive-deps

  function resetLinkTab() {
    draftLinkIdRef.current = null;
    setSourceUrl('');
    setRawText('');
    setLinkPropertyId(null);
    setNeedsManualPaste(false);
    setLinkNotice('');
    setNickname('');
  }

  function startOverWithNewLink() {
    const discarded = discardDraftLink();
    setLinkPropertyId(null);
    setNeedsManualPaste(false);
    setLinkNotice('');
    setRawText('');
    setError('');
    return discarded;
  }

  async function ensureLinkProperty() {
    if (linkPropertyId) return linkPropertyId;
    const createRes = await fetch(`/api/comparisons/${comparisonId}/properties`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'link', sourceUrl, nickname: nickname.trim() || undefined }),
    });
    const created = await readJson(createRes);
    if (!createRes.ok) throw new Error(created.error);
    rememberDraftLink(created.property.id);
    return created.property.id;
  }

  // Tries reading the link directly (Zillow only). On failure, switches to
  // paste mode and shows the server's actual reason (timeout, HTTP 429,
  // delisted, not a Zillow link…) instead of one generic message.
  async function runScrape(propertyId) {
    const scrapeRes = await fetch(`/api/comparisons/${comparisonId}/scrape`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId, sourceUrl, nickname: nickname.trim() || undefined }),
    });
    const scraped = await readJson(scrapeRes);
    if (scrapeRes.ok && scraped.scraped) {
      // Reset first so the row is no longer treated as a draft if adding it
      // makes the parent unmount this form (cleanup would delete it).
      resetLinkTab();
      onAdded(scraped.property);
      return;
    }
    setNeedsManualPaste(true);
    setLinkNotice(
      `${scraped.error || "We couldn't read this listing automatically."} You can try again, or paste the listing description below and we'll extract the details.`
    );
  }

  async function handleLinkSubmit() {
    setBusy(true);
    setError('');
    try {
      const propertyId = await ensureLinkProperty();

      if (!needsManualPaste) {
        await runScrape(propertyId);
        return;
      }

      const extractRes = await fetch(`/api/comparisons/${comparisonId}/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId, sourceUrl, rawText, nickname: nickname.trim() || undefined }),
      });
      const extracted = await readJson(extractRes);
      if (!extractRes.ok) throw new Error(extracted.error);

      resetLinkTab();
      onAdded(extracted.property);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRetryScrape() {
    setBusy(true);
    setError('');
    try {
      await runScrape(await ensureLinkProperty());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePhotoSubmit() {
    if (photoFiles.length === 0) return;
    setBusy(true);
    setError('');
    try {
      // A half-finished link attempt would otherwise sit in the DB taking up
      // one of the 3 listing slots — wait for it to go before creating a row.
      await startOverWithNewLink();
      const images = await Promise.all(photoFiles.map(fileToBase64));

      const createRes = await fetch(`/api/comparisons/${comparisonId}/properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'photo', nickname: nickname.trim() || undefined }),
      });
      const created = await readJson(createRes);
      if (!createRes.ok) throw new Error(created.error);

      const extractRes = await fetch(`/api/comparisons/${comparisonId}/extract-photo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId: created.property.id, images }),
      });
      const extracted = await readJson(extractRes);
      if (!extractRes.ok) throw new Error(extracted.error);

      onAdded(extracted.property);
      setPhotoFiles([]);
      setNickname('');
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
      await startOverWithNewLink();
      const res = await fetch(`/api/comparisons/${comparisonId}/properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'manual',
          address: manualAddress || null,
          rent: manualRent ? Number(manualRent) : null,
          image_urls: manualImageUrl.trim() ? [manualImageUrl.trim()] : [],
          nickname: nickname.trim() || undefined,
        }),
      });
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.error);
      onAdded(data.property);
      setManualAddress('');
      setManualRent('');
      setManualImageUrl('');
      setNickname('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-2 border-ink rounded-2xl bg-cream-raised p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs uppercase tracking-wide text-ink/60 font-bold">Add a listing</p>
        {onCollapse && (
          <button type="button" onClick={onCollapse} className="text-xs font-bold text-ink/55 underline decoration-2 underline-offset-4 hover:text-ink">
            Close
          </button>
        )}
      </div>
      <div className="flex gap-2 mb-4 flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`text-sm font-semibold px-3.5 py-1.5 rounded-full border-2 transition-colors ${
              tab === t.key
                ? 'bg-zest border-ink text-ink'
                : 'border-ink/30 text-ink/70 hover:bg-cream'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <input
        className={`${fieldClass()} mb-4`}
        placeholder="Set nickname (optional)"
        value={nickname}
        onChange={(e) => setNickname(e.target.value)}
      />

      {tab === 'link' && (
        <div className="space-y-3">
          <input
            className={fieldClass()}
            placeholder="Zillow listing URL"
            value={sourceUrl}
            disabled={!!linkPropertyId}
            onChange={(e) => setSourceUrl(e.target.value)}
          />
          <p className="text-xs text-ink/60">
            Zillow links are read automatically. Other sites aren&rsquo;t supported yet — paste the
            description text if we can&rsquo;t read it.
          </p>

          {needsManualPaste && (
            <>
              {linkNotice && (
                <p className="text-xs text-ink bg-zest/25 border-2 border-ink rounded-xl px-3 py-2">
                  {linkNotice}
                </p>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={handleRetryScrape}
                  disabled={busy}
                  className="text-xs font-semibold text-signal hover:underline disabled:opacity-50"
                >
                  Try reading the link again
                </button>
                <button
                  type="button"
                  onClick={startOverWithNewLink}
                  disabled={busy}
                  className="text-xs font-semibold text-ink/60 hover:underline disabled:opacity-50"
                >
                  Use a different link
                </button>
              </div>
              <textarea
                className={fieldClass()}
                rows={5}
                placeholder="Paste the listing description/details you copied from the page."
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
              />
            </>
          )}

          <RLButton onClick={handleLinkSubmit} disabled={busy || !sourceUrl.trim() || (needsManualPaste && !rawText.trim())}>
            {busy
              ? needsManualPaste ? 'Reading listing...' : 'Scraping listing (can take up to a minute)...'
              : 'Add listing'}
          </RLButton>
        </div>
      )}

      {tab === 'photo' && (
        <div className="space-y-3">
          <p className="text-xs text-ink/60">
            Upload any images that show the listing&mdash;screenshots, flyers, or advertising
            signs&mdash;and we&rsquo;ll pull the address, rent, and other details from them together.
          </p>
          <PhotoDropzone files={photoFiles} onChange={setPhotoFiles} />
          {photoFiles.length > 0 && (
            <p className="text-xs text-ink/70">{photoFiles.length} image{photoFiles.length > 1 ? 's' : ''} uploaded</p>
          )}
          <RLButton onClick={handlePhotoSubmit} disabled={busy || photoFiles.length === 0}>
            {busy ? 'Reading images...' : 'Add listing'}
          </RLButton>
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
          <input
            className={fieldClass()}
            placeholder="Image URL (optional)"
            value={manualImageUrl}
            onChange={(e) => setManualImageUrl(e.target.value)}
          />
          <p className="text-xs text-ink/60">You&rsquo;ll fill in the rest of the details after adding.</p>
          <RLButton onClick={handleManualSubmit} disabled={busy}>
            {busy ? 'Adding...' : 'Add listing'}
          </RLButton>
        </div>
      )}

      {error && (
        <p className="text-sm text-ink bg-coral/15 border-2 border-coral rounded-xl px-3 py-2 mt-3">{error}</p>
      )}
    </div>
  );
}

function fieldClass() {
  return 'w-full border-2 border-ink bg-cream-raised rounded-xl px-2.5 py-2 text-sm focus:outline-none focus:border-signal';
}
