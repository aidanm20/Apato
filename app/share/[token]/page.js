'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Blob from '@/components/Blob';
import RaeSays from '@/components/RaeSays';
import PropertyCard from '@/components/results/PropertyCard';
import PriorityFit from '@/components/results/PriorityFit';
import CostComparison from '@/components/results/CostComparison';
import VibeFit from '@/components/results/VibeFit';
import OpenQuestions from '@/components/results/OpenQuestions';
import { propertyLabel } from '@/lib/propertyLabel';

function SharedFeedback({ token, data, onAdded }) {
  const [authorName, setAuthorName] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [questionId, setQuestionId] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const questions = propertyId ? data.questionsByPropertyId?.[propertyId] ?? [] : [];
  const propertyById = Object.fromEntries(data.properties.map((property) => [property.id, property]));
  const questionById = Object.fromEntries(Object.values(data.questionsByPropertyId ?? {}).flat().map((question) => [question.id, question]));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/shared/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authorName, propertyId: propertyId || null, questionId: questionId || null, body }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not add your feedback.');
      onAdded(result.feedback);
      setBody('');
      setQuestionId('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="relative mt-4 rounded-2xl border-2 border-ink bg-cream-raised p-5">
      <h2 className="font-display text-xl font-bold">Add your thoughts</h2>
      <p className="mt-1 text-sm text-ink/60">Answer something you know or leave a note. Your feedback is saved separately and won&rsquo;t change the comparison&rsquo;s priorities or scores.</p>

      <form onSubmit={submit} className="mt-5 grid gap-3 rounded-2xl border-2 border-ink/15 bg-white p-4 sm:grid-cols-2">
        <label className="text-sm font-bold">Your name <span className="font-normal text-ink/45">Optional</span>
          <input value={authorName} maxLength={80} onChange={(event) => setAuthorName(event.target.value)} className="mt-1.5 w-full rounded-xl border-2 border-ink px-3 py-2 font-normal focus:border-signal focus:outline-none" placeholder="e.g. Mom" />
        </label>
        <label className="text-sm font-bold">Listing <span className="font-normal text-ink/45">Optional</span>
          <select value={propertyId} onChange={(event) => { setPropertyId(event.target.value); setQuestionId(''); }} className="mt-1.5 w-full rounded-xl border-2 border-ink bg-white px-3 py-2 font-normal focus:border-signal focus:outline-none">
            <option value="">Overall comparison</option>
            {data.properties.map((property) => <option key={property.id} value={property.id}>{propertyLabel(property, 'Listing')}</option>)}
          </select>
        </label>
        <label className="text-sm font-bold sm:col-span-2">Respond to an open question <span className="font-normal text-ink/45">Optional</span>
          <select value={questionId} disabled={!propertyId || !questions.length} onChange={(event) => setQuestionId(event.target.value)} className="mt-1.5 w-full rounded-xl border-2 border-ink bg-white px-3 py-2 font-normal disabled:opacity-50 focus:border-signal focus:outline-none">
            <option value="">General note</option>
            {questions.map((question) => <option key={question.id} value={question.id}>{question.question_text}</option>)}
          </select>
        </label>
        <label className="text-sm font-bold sm:col-span-2">{questionId ? 'Suggested answer' : 'Note'}
          <textarea required rows={3} maxLength={1200} value={body} onChange={(event) => setBody(event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border-2 border-ink px-3 py-2 font-normal focus:border-signal focus:outline-none" placeholder={questionId ? 'Share what you know…' : 'What should they keep in mind?'} />
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-coral sm:col-span-2">{error}</p>}
        <button type="submit" disabled={busy || !body.trim()} className="justify-self-start rounded-full border-2 border-ink bg-zest px-4 py-2 text-sm font-extrabold disabled:opacity-50 sm:col-span-2">
          {busy ? 'Saving…' : 'Add feedback'}
        </button>
      </form>

      {data.feedback?.length > 0 && (
        <div className="mt-5 space-y-2">
          <h3 className="font-display font-bold">Shared notes</h3>
          {data.feedback.map((item) => (
            <article key={item.id} className="rounded-xl border-2 border-ink/10 bg-white px-4 py-3">
              <p className="text-xs font-bold text-ink/45">
                {item.author_name || 'Guest'}
                {item.property_id ? ` · ${propertyLabel(propertyById[item.property_id], 'Listing')}` : ' · Overall'}
                {item.question_id && questionById[item.question_id] ? ' · Suggested answer' : ''}
              </p>
              {item.question_id && questionById[item.question_id] && <p className="mt-1 text-xs font-semibold text-ink/55">{questionById[item.question_id].question_text}</p>}
              <p className="mt-1 whitespace-pre-wrap text-sm">{item.body}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default function SharedResultsPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/shared/${token}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'This share link is not available.');
        if (active) setData(result);
      })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [token]);

  const rankByPropertyId = useMemo(() => Object.fromEntries((data?.insights?.ranking ?? []).map((item) => [item.propertyId, item.rank])), [data]);

  if (error) return <main className="min-h-screen px-6 py-16 text-center font-semibold text-coral">{error}</main>;
  if (!data) return <main className="min-h-screen px-6 py-16 text-center text-ink/55">Loading shared results…</main>;

  const isSingle = data.properties.length === 1;
  const topId = data.insights?.isTopTie ? null : data.insights?.ranking?.[0]?.propertyId;
  const take = data.comparison.results_take ?? data.insights?.deterministicTake;

  return (
    <main className="relative min-h-screen overflow-hidden px-6 py-10">
      <Blob top="6%" left="90%" color="iris" size={280} opacity={0.4} />
      <Blob top="88%" left="7%" color="zest" size={250} opacity={0.32} />
      <div className="relative mx-auto max-w-6xl">
        <header className="mb-8 text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink/45">Shared comparison · Read only</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold">{data.comparison.name || (isSingle ? 'Shared listing results' : 'Shared comparison results')}</h1>
          <p className="mt-2 text-sm text-ink/60">You can review the result and leave feedback, but you can&rsquo;t change priorities.</p>
        </header>

        {take && <div className="mb-6"><RaeSays wide><strong>{take.headline}</strong>{take.sentences?.length ? ` ${take.sentences.map((sentence) => sentence.text).join(' ')}` : ''}</RaeSays></div>}

        <div className={`grid items-stretch gap-5 ${data.properties.length >= 3 ? 'lg:grid-cols-3' : data.properties.length === 2 ? 'md:grid-cols-2' : 'mx-auto max-w-xl'}`}>
          {data.properties.map((property, index) => (
            <PropertyCard
              key={property.id}
              property={property}
              index={index}
              costLineItems={data.costLineItemsByPropertyId[property.id]}
              costSummary={data.costSummaryByPropertyId[property.id]}
              score={data.scoresByPropertyId[property.id]}
              commute={data.commuteByPropertyId[property.id]}
              rank={rankByPropertyId[property.id]}
              isBestFit={!isSingle && property.id === topId}
              isTopTie={Boolean(data.insights?.isTopTie && data.insights.tieGroup?.includes(property.id))}
              readOnly
            />
          ))}
        </div>

        <PriorityFit properties={data.properties} insights={data.insights} />
        <CostComparison comparisonId={null} properties={data.properties} costLineItemsByPropertyId={data.costLineItemsByPropertyId} costSummaryByPropertyId={data.costSummaryByPropertyId} insights={data.insights} readOnly />
        <VibeFit properties={data.properties} profile={data.profile} amenitiesByPropertyId={data.amenitiesByPropertyId} scoresByPropertyId={data.scoresByPropertyId} />
        <OpenQuestions properties={data.properties} profile={data.profile} questionsByPropertyId={data.questionsByPropertyId} insights={data.insights} readOnly />
        <SharedFeedback token={token} data={data} onAdded={(feedback) => setData((current) => ({ ...current, feedback: [...(current.feedback ?? []), feedback] }))} />
      </div>
    </main>
  );
}
