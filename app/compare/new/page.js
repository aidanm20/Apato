'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AddPropertyForm from '@/components/AddPropertyForm';
import PropertyEditor from '@/components/PropertyEditor';
import StepNav from '@/components/StepNav';
import { furthestStepIndex } from '@/lib/steps';

export default function NewComparisonPage() {
  const router = useRouter();
  const [comparisonId, setComparisonId] = useState(null);
  const [properties, setProperties] = useState([]);
  const [initError, setInitError] = useState('');
  const createdRef = useRef(false);

  useEffect(() => {
    if (createdRef.current) return;
    createdRef.current = true;

    fetch('/api/comparisons', { method: 'POST' })
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setComparisonId(data.comparison.id);
      })
      .catch((err) => setInitError(err.message));
  }, []);

  function handleAdded(property) {
    setProperties((prev) => [...prev, property]);
  }

  async function handleSaveProperty(propertyId, fields) {
    const res = await fetch(`/api/comparisons/${comparisonId}/properties/${propertyId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    const data = await res.json();
    if (res.ok) {
      setProperties((prev) => prev.map((p) => (p.id === propertyId ? data.property : p)));
    }
  }

  async function handleDeleteProperty(propertyId) {
    await fetch(`/api/comparisons/${comparisonId}/properties/${propertyId}`, { method: 'DELETE' });
    setProperties((prev) => prev.filter((p) => p.id !== propertyId));
  }

  const canContinue =
    properties.length >= 2 && properties.every((p) => p.user_confirmed);

  if (initError) {
    return (
      <main className="min-h-screen px-6 py-10 max-w-3xl mx-auto">
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          Couldn&rsquo;t start a comparison: {initError}
        </p>
      </main>
    );
  }

  const confirmedCount = properties.filter((p) => p.user_confirmed).length;
  const needsConfirmation = properties.length > 0 && confirmedCount < properties.length;

  return (
    <main className="min-h-screen px-6 py-10 max-w-3xl mx-auto">
      {comparisonId && <StepNav comparisonId={comparisonId} currentIndex={0} furthestIndex={furthestStepIndex('draft')} />}

      <h1 className="text-2xl font-bold mb-1">Import Your Properties</h1>
      <p className="text-gray-600 mb-6">
        Add up to three properties you&rsquo;ve already found. Confirm each one is correct before continuing.
      </p>

      {properties.length === 0 && (
        <div className="border border-dashed border-gray-300 rounded-xl p-6 mb-6 text-center">
          <p className="text-sm text-gray-600">
            Paste a listing link, pick a tracked listing, or enter details manually to add your first property.
          </p>
        </div>
      )}

      <div className="space-y-4 mb-6">
        {properties.map((p, i) => (
          <PropertyEditor
            key={p.id}
            property={p}
            index={i}
            onSave={(fields) => handleSaveProperty(p.id, fields)}
            onDelete={handleDeleteProperty}
          />
        ))}
      </div>

      {comparisonId && properties.length < 3 && (
        <div className="mb-6">
          <AddPropertyForm comparisonId={comparisonId} onAdded={handleAdded} />
        </div>
      )}

      <div className="flex items-center gap-4">
        <button
          disabled={!canContinue}
          onClick={() => router.push(`/compare/${comparisonId}`)}
          className="bg-green-700 text-white px-6 py-3 rounded-lg font-medium hover:bg-green-800 disabled:opacity-40"
        >
          Continue
        </button>
        <p className="text-sm text-gray-500">
          {properties.length}/3 added
          {needsConfirmation ? ' — confirm each one to continue' : properties.length < 2 ? ' — add at least 2 to compare' : ''}
        </p>
      </div>
    </main>
  );
}
