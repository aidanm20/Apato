'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AddPropertyForm from '@/components/AddPropertyForm';
import PropertyEditor from '@/components/PropertyEditor';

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
    return <main className="p-8 text-red-600">Couldn&rsquo;t start a comparison: {initError}</main>;
  }

  return (
    <main className="min-h-screen px-6 py-10 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-1">Import Your Properties</h1>
      <p className="text-gray-600 mb-6">
        Add up to three properties you&rsquo;ve already found. Confirm each one is correct before continuing.
      </p>

      <div className="space-y-4 mb-6">
        {properties.map((p) => (
          <PropertyEditor
            key={p.id}
            property={p}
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

      <button
        disabled={!canContinue}
        onClick={() => router.push(`/compare/${comparisonId}`)}
        className="bg-black text-white px-6 py-3 rounded-lg font-medium hover:bg-gray-800 disabled:opacity-40"
      >
        Continue ({properties.length}/3 added
        {properties.length > 0 && !properties.every((p) => p.user_confirmed) ? ', confirm all to continue' : ''})
      </button>
    </main>
  );
}
