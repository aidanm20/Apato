'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import RLButton from '@/components/RLButton';

const ACCEPTED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const TABS = [
  { key: 'paste', label: 'Enter Details' },
  { key: 'photo', label: 'Upload Images' },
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
        <p className="text-sm font-semibold text-ink">Click to upload or drag screenshots here</p>
        <p className="text-xs text-ink/60">Images with listing details on them · JPG, PNG, WebP</p>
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
  const [tab, setTab] = useState('paste');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [nickname, setNickname] = useState('');

  // paste tab state
  const [sourceUrl, setSourceUrl] = useState('');
  const [rawText, setRawText] = useState('');

  // photo tab state
  const [photoFiles, setPhotoFiles] = useState([]);


  async function handlePasteSubmit() {
    setBusy(true);
    setError('');
    let createdId = null;
    try {
      const url = sourceUrl.trim();
      const createRes = await fetch(`/api/comparisons/${comparisonId}/properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'link', sourceUrl: url || undefined, rawText, nickname: nickname.trim() || undefined }),
      });
      const created = await readJson(createRes);
      if (!createRes.ok) throw new Error(created.error);
      createdId = created.property.id;

      const extractRes = await fetch(`/api/comparisons/${comparisonId}/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId: createdId, sourceUrl: url || undefined, rawText, nickname: nickname.trim() || undefined }),
      });
      const extracted = await readJson(extractRes);
      if (!extractRes.ok) throw new Error(extracted.error);

      onAdded(extracted.property);
      setRawText('');
      setSourceUrl('');
      setNickname('');
    } catch (err) {
      // Don't leave an empty row behind taking up one of the listing slots.
      if (createdId) {
        fetch(`/api/comparisons/${comparisonId}/properties/${createdId}`, { method: 'DELETE' }).catch(() => {});
      }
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

      {tab === 'paste' && (
        <div className="space-y-3">
          <textarea
            className={fieldClass()}
            rows={7}
            placeholder="Paste the whole listing page here (Ctrl+A, Ctrl+C on the listing, then paste)."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />
          <input
            className={fieldClass()}
            placeholder="Listing link (optional, for your reference)"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
          />
          <p className="text-xs text-ink/60">
            Open the listing, press Ctrl+A then Ctrl+C (Cmd+A, Cmd+C on Mac), and paste it here. Extra
            page content is fine&mdash;we&rsquo;ll find the listing and pull out the rent, fees, and other details.
          </p>
          <RLButton onClick={handlePasteSubmit} disabled={busy || !rawText.trim()}>
            {busy ? 'Reading details...' : 'Add listing'}
          </RLButton>
        </div>
      )}

      {tab === 'photo' && (
        <div className="space-y-3">
          <p className="text-xs text-ink/60">
            Upload screenshots, flyers, or signs that have the listing&rsquo;s details written on them,
            and we&rsquo;ll read the address, rent, and other details from the text. We only read these
            images; we don&rsquo;t save them. You can add photos of the apartment itself on the next screen.
          </p>
          <PhotoDropzone files={photoFiles} onChange={setPhotoFiles} />
          {photoFiles.length > 0 && (
            <p className="text-xs text-ink/70">{photoFiles.length} image{photoFiles.length > 1 ? 's' : ''} ready to read</p>
          )}
          <RLButton onClick={handlePhotoSubmit} disabled={busy || photoFiles.length === 0}>
            {busy ? 'Reading images...' : 'Add listing'}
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
