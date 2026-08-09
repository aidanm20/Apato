'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import StepNav from '@/components/StepNav';
import Chip from '@/components/Chip';
import RLButton from '@/components/RLButton';
import RaeSays from '@/components/RaeSays';
import Blob from '@/components/Blob';
import PrioritySummary from '@/components/PrioritySummary';
import { furthestStepIndex } from '@/lib/steps';

export default function ChatPage() {
  const { id } = useParams();
  const router = useRouter();
  const [history, setHistory] = useState([]);
  const [question, setQuestion] = useState(null);
  const [status, setStatus] = useState('draft');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [observations, setObservations] = useState([]);
  const [acknowledgement, setAcknowledgement] = useState('');
  const [profileUpdated, setProfileUpdated] = useState(false);
  const [readyForResults, setReadyForResults] = useState(false);
  const initializedRef = useRef(false);

  const handleResponse = useCallback((data) => {
    if (data.profile) {
      setProfile(data.profile);
      if (data.acknowledgement) {
        setProfileUpdated(true);
        window.setTimeout(() => setProfileUpdated(false), 1200);
      }
    }
    setObservations(data.observations ?? []);
    setAcknowledgement(data.acknowledgement ?? '');
    setReadyForResults(Boolean(data.ready_for_results));

    if (data.next_action === 'show_results' && data.auto_navigate) {
      router.push(`/compare/${id}/results`);
      return;
    }
    if (data.next_action === 'request_listing_confirmation') {
      router.push(`/compare/new?mode=compare&caseId=${id}`);
      return;
    }
    setQuestion(data.next_action === 'ask_question' ? data : data.current_question ?? null);
  }, [id, router]);

  const send = useCallback(async (payload) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/comparisons/${id}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      handleResponse(data);
      return data;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  }, [handleResponse, id]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    fetch(`/api/comparisons/${id}/chat`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setHistory(data.history ?? []);
        setStatus(data.status ?? 'draft');
        setProfile(data.profile ?? null);
        setObservations(data.observations ?? []);
        if (data.current_question) {
          setQuestion(data.current_question);
          setBusy(false);
          return;
        }
        return send({ start: true });
      })
      .catch((err) => {
        setError(err.message);
        setBusy(false);
      });
  }, [id, send]);

  async function choose(option) {
    setHistory((current) => [...current, { role: 'user', content: option.label }]);
    await send({ choiceId: option.id });
  }

  async function submitFreeText() {
    const message = input.trim();
    if (!message || busy) return;
    setInput('');
    setHistory((current) => [...current, { role: 'user', content: message }]);
    await send({ message });
  }

  const raeMessage = question?.message
    ?? acknowledgement
    ?? (readyForResults ? 'That’s enough to compare these without another question.' : busy ? 'Looking for the one thing that could change the result.' : 'Tell me what matters, and I’ll keep the profile in sync.');

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Blob position="top-right" color="signal" size={300} opacity={0.45} />
      <Blob position="bottom-left" color="coral" size={260} shape={1} opacity={0.4} />
      <div className="relative px-6 py-8 max-w-2xl mx-auto">
        <StepNav comparisonId={id} currentIndex={1} furthestIndex={furthestStepIndex(status)} />

        <div className="mt-12 text-center">
          <div className="inline-block text-left mb-5"><RaeSays>{raeMessage}</RaeSays></div>
          <h1 className="font-display font-extrabold text-3xl mb-2">Make the trade-off clear</h1>
          <p className="text-sm text-ink/60 mb-8">Say what matters in your own words. Rae only interrupts when your answer could change the choice.</p>

          {question?.options?.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 mb-6">
              {question.options.map((option) => <Chip key={option.id} label={option.label} onClick={() => choose(option)} disabled={busy} />)}
            </div>
          )}

          <div className="flex gap-2 max-w-lg mx-auto mb-3">
            <input
              className="flex-1 border-2 border-ink bg-cream-raised rounded-full px-4 py-2 text-sm focus:outline-none focus:border-signal"
              placeholder={question ? 'Answer in your own words…' : 'Tell Rae what matters…'}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitFreeText()}
              disabled={busy}
            />
            <RLButton onClick={submitFreeText} disabled={busy || !input.trim()}>Send</RLButton>
          </div>

          {busy && <p className="text-xs text-ink/55 mb-3">Updating the decision…</p>}
          {error && <p className="text-sm text-coral font-semibold mb-3">{error}</p>}

          <button type="button" onClick={() => send({ seeResults: true })} disabled={busy} className="text-sm font-semibold text-ink/60 hover:underline disabled:opacity-40">
            {readyForResults ? 'View results' : 'See results now'}
          </button>

          <PrioritySummary profile={profile} observations={observations} updated={profileUpdated} />

          {history.length > 0 && (
            <p className="text-xs text-ink/40 mt-8">{history.filter((message) => message.role === 'user').length} input(s) used in this comparison</p>
          )}
        </div>
      </div>
    </main>
  );
}
