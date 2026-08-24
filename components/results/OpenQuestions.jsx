'use client';

import { useEffect, useRef, useState } from 'react';
import { QuestionRow, AddQuestion } from './QuestionsPanel';
import IconBadge from '@/components/IconBadge';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { propertyLabel } from '@/lib/propertyLabel';
import { isMoveInQuestion, questionTitle, questionTopic } from '@/lib/questionPresentation';

const QUESTIONS_PAGE_SIZE = 2;

function questionPriority(question, profile) {
  const text = String(question.question_text ?? '');
  const mustHaves = [...(profile?.must_haves ?? []), ...(profile?.avoid_conditions ?? [])].join(' ');
  if (/utilit|heat|hot water|electric|gas/i.test(text)) return 100;
  if (profile?.has_pet && /\b(?:pet|pets|dog|dogs|cat|cats)\b/i.test(text)) return 98;
  if (profile?.needs_parking && /parking/i.test(text)) return 97;
  if (/dishwasher/i.test(text) && /dishwasher/i.test(mustHaves)) return 96;
  if (/broker|realtor fee/i.test(text)) return 92;
  if (/security deposit|upfront|move-in/i.test(text)) return 88;
  return 50;
}

function money(value) {
  return `$${Math.round(value ?? 0).toLocaleString('en-US')}`;
}

export default function OpenQuestions({
  comparisonId,
  properties,
  profile,
  questionsByPropertyId,
  insights,
  onQuestionsChanged,
  onEditUtilities,
  onPreviewTradeoff,
  previewing,
  readOnly = false,
}) {
  const isSingle = properties.length === 1;
  const [visibleCountByPropertyId, setVisibleCountByPropertyId] = useState({});
  const [otherOpen, setOtherOpen] = useState(false);
  const [answerPrompt, setAnswerPrompt] = useState('');
  const [highlightQuestionId, setHighlightQuestionId] = useState(null);
  const highlightTimerRef = useRef(null);
  const confirmationCards = insights?.confirmationCards
    ?? [...(insights?.keyUncertainties ?? []), ...(insights?.flipDrivers ?? [])]
      .sort((left, right) => (right.potentialImpact ?? 0) - (left.potentialImpact ?? 0))
      .slice(0, 2);

  useEffect(() => () => window.clearTimeout(highlightTimerRef.current), []);

  function promptsForItem(item) {
    if (Array.isArray(item.source)) {
      return item.source.flatMap((source) => [source.preference_label, source.label]).filter(Boolean);
    }
    return [item.source?.preference_label, item.label, item.title].filter(Boolean);
  }

  function questionMatchesItem(question, item) {
    if (item.id === 'dimension:movein_affordability') return isMoveInQuestion(question.question_text);
    return promptsForItem(item).some((prompt) => matchesAnswerPrompt(question, prompt));
  }

  function openAnswerQuestions(item) {
    setAnswerPrompt(item.label ?? item.title);
    setOtherOpen(true);
    const candidateProperties = item.propertyId
      ? properties.filter((property) => property.id === item.propertyId)
      : properties;
    let target = null;
    for (const property of candidateProperties) {
      const questions = questionsForProperty(property.id, '');
      const question = questions.find((candidate) => questionMatchesItem(candidate, item));
      if (question) {
        target = { propertyId: property.id, questionId: question.id };
        break;
      }
    }
    if (target) {
      setVisibleCountByPropertyId((current) => ({
        ...current,
        [target.propertyId]: Math.max(current[target.propertyId] ?? QUESTIONS_PAGE_SIZE, questionsByPropertyId?.[target.propertyId]?.length ?? QUESTIONS_PAGE_SIZE),
      }));
      setHighlightQuestionId(target.questionId);
    }
    window.clearTimeout(highlightTimerRef.current);
    window.setTimeout(() => {
      const targetElement = target ? document.getElementById(`confirmation-question-${target.questionId}`) : null;
      (targetElement ?? document.getElementById('other-things-confirming'))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 0);
    highlightTimerRef.current = window.setTimeout(() => setHighlightQuestionId(null), 2200);
  }

  function matchesAnswerPrompt(question, prompt = answerPrompt) {
    if (!prompt) return false;
    const text = String(question.question_text ?? '').toLowerCase();
    const normalizedPrompt = String(prompt).toLowerCase();
    if (/move-in cost/.test(normalizedPrompt)) return isMoveInQuestion(text);
    if (/air conditioning|\ba\/?c\b/.test(normalizedPrompt)) return /air conditioning|\ba\/?c\b/.test(text);
    if (/in-unit laundry/.test(normalizedPrompt)) return /laundry/.test(text);
    const terms = normalizedPrompt.split(/[,/]/).map((term) => term.trim()).filter((term) => term.length >= 4);
    return terms.some((term) => {
      const words = term.split(/\s+/).filter((word) => word.length >= 4);
      return text.includes(term)
        || (words.length > 0 && words.every((word) => text.includes(word)))
        || (term.includes('secure entry') && /doorman|secure|controlled entry/.test(text));
    });
  }

  function questionsForProperty(propertyId, prompt = answerPrompt) {
    const canonicalByTopic = new Map();
    const openQuestions = (questionsByPropertyId?.[propertyId] ?? [])
      .filter((question) => question.status !== 'answered')
      .filter((question) => questionTopic(question.question_text).key !== 'utilities')
      .sort((left, right) => String(left.question_text).length - String(right.question_text).length);
    for (const question of openQuestions) {
      const topic = questionTopic(question.question_text).key;
      const key = topic === 'listing_detail'
        ? String(question.question_text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
        : topic;
      if (!canonicalByTopic.has(key)) canonicalByTopic.set(key, question);
    }
    return [...canonicalByTopic.values()]
      .sort((left, right) => Number(matchesAnswerPrompt(right, prompt)) - Number(matchesAnswerPrompt(left, prompt)) || questionPriority(right, profile) - questionPriority(left, profile));
  }

  function showMore(propertyId) {
    setVisibleCountByPropertyId((prev) => ({
      ...prev,
      [propertyId]: (prev[propertyId] ?? QUESTIONS_PAGE_SIZE) + QUESTIONS_PAGE_SIZE,
    }));
  }

  return (
    <section className="relative mt-4 bg-cream-raised border-2 border-ink rounded-2xl px-5 pb-5 pt-5">
      <IconBadge icon="question" color="zest" size={64} sticker className="absolute -top-5 left-5 -rotate-3" />
      <div className="flex items-center min-h-9 pl-[4.5rem] mb-1">
        <h2 className="font-display font-bold text-xl">{isSingle ? 'What could change this evaluation?' : 'What could change the answer?'}</h2>
      </div>
      <p className="text-sm text-ink/60 mb-5">The open facts and trade-offs most likely to change the decision.</p>

      {confirmationCards.length > 0 && (
        <div className="mb-5 grid gap-3 md:grid-cols-2">
          {confirmationCards.map((item) => (
            <article key={item.id} className="rounded-2xl border-2 border-ink bg-white p-4">
              <h3 className="flex items-center gap-2 font-display font-bold">
                {item.propertyId && (() => {
                  const propertyIndex = properties.findIndex((property) => property.id === item.propertyId);
                  return propertyIndex >= 0 ? (
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-ink text-[10px] font-bold text-white" style={{ backgroundColor: PROPERTY_COLOR[propertyIndex % PROPERTY_COLOR.length] }}>
                      {String.fromCharCode(65 + propertyIndex)}
                    </span>
                  ) : null;
                })()}
                <span>{item.propertyId && item.kind?.startsWith('requirement') ? item.label : item.title}</span>
              </h3>
              <p className="mt-1 text-sm text-ink/65">{item.body}</p>
              {!readOnly && item.type === 'utilities' && (
                <button type="button" onClick={() => onEditUtilities?.(item.propertyId)} className="mt-3 text-sm font-bold underline decoration-2 underline-offset-4">
                  Add what you found
                </button>
              )}
              {!readOnly && item.type === 'tradeoff' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={previewing} onClick={() => onPreviewTradeoff?.('monthly_rent')} className="rounded-full border-2 border-ink bg-cream-raised px-3 py-2 text-xs font-bold hover:bg-zest disabled:opacity-50">
                    Save {money(item.tradeoff.monthlyDifference)}/mo with {item.tradeoff.cheaperLabel}
                  </button>
                  <button type="button" disabled={previewing} onClick={() => onPreviewTradeoff?.('commute')} className="rounded-full border-2 border-ink bg-cream-raised px-3 py-2 text-xs font-bold hover:bg-iris-soft disabled:opacity-50">
                    Save {Math.round(item.tradeoff.commuteDifference)} min each way with {item.tradeoff.commuteLabel}
                  </button>
                </div>
              )}
              {!readOnly && !item.type && (item.kind?.startsWith('requirement') || item.id === 'dimension:movein_affordability') && (
                <button type="button" onClick={() => openAnswerQuestions(item)} className="mt-3 text-sm font-bold underline decoration-2 underline-offset-4">
                  Add what you found
                </button>
              )}
            </article>
          ))}
        </div>
      )}

      <details id="other-things-confirming" open={otherOpen} onToggle={(event) => setOtherOpen(event.currentTarget.open)} className="group scroll-mt-6 rounded-2xl border-2 border-ink/20 bg-white px-4 py-3 open:pb-4">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-3 font-display font-bold [&::-webkit-details-marker]:hidden">
          Other things worth confirming
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-ink/25 text-sm font-sans text-ink/50 group-open:rotate-45 transition-transform">+</span>
        </summary>
        <div className="mt-3 space-y-6 pt-2">
          {answerPrompt && <p className="text-sm font-semibold text-ink/65">Choose a listing below and add what you found.</p>}
          {properties.map((property, index) => {
            const questions = questionsForProperty(property.id);
            const visibleCount = visibleCountByPropertyId[property.id] ?? QUESTIONS_PAGE_SIZE;
            const visibleQuestions = questions.slice(0, visibleCount);
            const remaining = questions.length - visibleQuestions.length;
            return (
              <div key={property.id} className="bg-white px-1 py-1">
                <p className="mb-1.5 flex min-w-0 items-center gap-2">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-ink text-[10px] font-bold text-white" style={{ backgroundColor: PROPERTY_COLOR[index % PROPERTY_COLOR.length] }}>
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span className="truncate font-display font-bold text-sm">{propertyLabel(property, `Property ${index + 1}`)}</span>
                </p>
                {questions.length === 0 && <p className="text-sm text-ink/55 pl-8">Nothing important is waiting on an answer.</p>}
                {visibleQuestions.map((question) => (
                  <div
                    key={question.id}
                    id={`confirmation-question-${question.id}`}
                    className={`scroll-mt-24 rounded-xl transition-all duration-300 ${highlightQuestionId === question.id ? 'animate-pulse ring-4 ring-zest bg-zest/15' : ''}`}
                  >
                    {readOnly ? (
                      <div className="my-1.5 rounded-xl bg-ink/[0.035] px-3 py-2.5">
                        <p className="font-display text-sm font-extrabold uppercase tracking-wide">{questionTitle(question.question_text)}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-ink/55">{question.question_text}</p>
                      </div>
                    ) : (
                      <QuestionRow comparisonId={comparisonId} question={question} title={questionTitle(question.question_text)} onAnswered={onQuestionsChanged} onDeleted={onQuestionsChanged} />
                    )}
                  </div>
                ))}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {remaining > 0 && (
                    <button
                      type="button"
                      onClick={() => showMore(property.id)}
                      className="px-1 py-1.5 text-xs font-bold text-ink/65 underline decoration-2 underline-offset-4 hover:text-ink"
                    >
                      Show {Math.min(remaining, QUESTIONS_PAGE_SIZE)} more question{remaining === 1 ? '' : 's'}
                    </button>
                  )}
                  {!readOnly && <AddQuestion comparisonId={comparisonId} propertyId={property.id} onAdded={onQuestionsChanged} />}
                </div>
              </div>
            );
          })}
        </div>
      </details>
    </section>
  );
}
