'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import ProfileEditor from '@/components/ProfileEditor';

export default function ProfilePage() {
  const { id } = useParams();
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    fetch(`/api/comparisons/${id}/profile`)
      .then((r) => r.json())
      .then((data) => {
        setProfile(data.profile);
        setConfirmed(!!data.profile?.confirmed);
        setLoading(false);
      });
  }, [id]);

  async function handleSave(payload) {
    const res = await fetch(`/api/comparisons/${id}/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      setProfile(data.profile);
      if (payload.confirmed) setConfirmed(true);
    }
  }

  if (loading) {
    return <main className="p-8">Loading...</main>;
  }

  return (
    <main className="min-h-screen px-6 py-10 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-1">What We Understand</h1>
      <p className="text-gray-600 mb-6">
        Review what the conversation told us. Fix anything that&rsquo;s off, or keep talking to
        the AI if something&rsquo;s missing.
      </p>

      <ProfileEditor
        profile={profile}
        onSave={handleSave}
        onKeepTalking={() => router.push(`/compare/${id}/chat`)}
      />

      {confirmed && (
        <div className="mt-6 border rounded-xl p-4 bg-green-50">
          <p className="text-sm text-green-800 mb-2">Profile confirmed. Next: generating your comparison.</p>
          <button
            onClick={() => router.push(`/compare/${id}`)}
            className="bg-black text-white text-sm px-4 py-2 rounded-lg hover:bg-gray-800"
          >
            Back to Comparison
          </button>
        </div>
      )}
    </main>
  );
}
