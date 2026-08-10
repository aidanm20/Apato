'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import ProfileEditor from '@/components/ProfileEditor';
import StepNav from '@/components/StepNav';
import RaeSays from '@/components/RaeSays';
import Blob from '@/components/Blob';
import { furthestStepIndex } from '@/lib/steps';

export default function ProfilePage() {
  const { id } = useParams();
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState('conversation');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/comparisons/${id}/profile`)
      .then((r) => r.json())
      .then((data) => {
        setProfile(data.profile);
        setStatus(data.status ?? 'conversation');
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
      if (payload.confirmed) router.push(`/compare/${id}/results`);
    }
  }

  if (loading) {
    return <main className="min-h-screen px-6 py-10 max-w-2xl mx-auto text-sm text-ink/60">Loading...</main>;
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob top="8%" left="86%" color="iris" size={300} opacity={0.5} />
      <Blob top="90%" left="10%" color="zest" size={260} shape={1} opacity={0.38} />
      <Blob top="20%" left="6%" color="coral" size={200} shape={2} opacity={0.28} />
      <Blob top="65%" left="80%" color="signal" size={180} shape={3} opacity={0.22} />
      <div className="relative px-6 py-10 max-w-2xl mx-auto">
        <StepNav comparisonId={id} currentIndex={2} furthestIndex={furthestStepIndex(status)} />

        <div className="mb-6">
          <RaeSays>Got it — here&rsquo;s your vibe.</RaeSays>
        </div>

        <h1 className="font-display font-extrabold text-3xl mb-1">
          Your <span className="rl-underline">Priority Profile</span>
        </h1>
        <p className="text-ink/70 mb-6">
          Review what the conversation told us. Fix anything that&rsquo;s off, or keep talking to
          Rae if something&rsquo;s missing.
        </p>

        <ProfileEditor
          profile={profile}
          onSave={handleSave}
          onKeepTalking={() => router.push(`/compare/${id}/chat`)}
        />
      </div>
    </main>
  );
}
