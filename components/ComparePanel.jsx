'use client';

import { useState } from 'react';
import '../styles/ComparePanel.css'

export default function ComparePanel({ listings }) {
  const [summary, setSummary] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleCompare() {
    setLoading(true);
    setSummary('');
    const res = await fetch('/api/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listingIds: listings.map((l) => l.id) }),
    });
    const data = await res.json();
    setSummary(data.summary ?? data.error ?? 'Something went wrong.');
    setLoading(false);
  }

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {listings.map((l) => (
          <div key={l.id} className="border rounded-lg p-4">
            <p className="font-semibold">{l.address_full}</p>
            <p className="text-sm text-gray-500">{l.broker_name ?? 'Unknown broker'}</p>
            <ul className="mt-2 text-sm">
              {l.units.map((u, i) => (
                <li key={i}>
                  {u.beds} bed / {u.baths ?? '?'} bath — ${u.price}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <button
        onClick={handleCompare}
        disabled={loading}
        className="bg-black text-white px-4 py-2 rounded-lg"
      >
        {loading ? 'Thinking...' : 'Compare with AI'}
      </button>

      {summary && (
        <div className="mt-6 p-4 bg-gray-100 text-gray-700 rounded-lg whitespace-pre-wrap">
          {summary}
        </div>
      )}
    </div>
  );
}