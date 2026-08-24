import IconBadge from '@/components/IconBadge';
import { propertyLabel } from '@/lib/propertyLabel';

export default function SharedFeedback({ feedback = [], properties = [], questionsByPropertyId = {} }) {
  if (!feedback.length) return null;
  const propertyById = Object.fromEntries(properties.map((property) => [property.id, property]));
  const questionById = Object.fromEntries(Object.values(questionsByPropertyId).flat().map((question) => [question.id, question]));

  return (
    <section className="relative mt-4 rounded-2xl border-2 border-ink bg-cream-raised p-5">
      <IconBadge icon="heart" color="signal" size={58} sticker className="absolute -top-4 left-5 -rotate-3" />
      <div className="mb-1 flex min-h-8 items-center pl-16"><h2 className="font-display text-xl font-bold">Feedback from your people</h2></div>
      <p className="mb-4 text-sm text-ink/60">Suggestions from the shared link. Nothing here changes your facts, priorities, or score automatically.</p>
      <div className="space-y-2">
        {feedback.map((item) => (
          <article key={item.id} className="rounded-xl border-2 border-ink/10 bg-white px-4 py-3">
            <p className="text-xs font-bold text-ink/45">
              {item.author_name || 'Guest'}
              {item.property_id ? ` · ${propertyLabel(propertyById[item.property_id], 'Listing')}` : ' · Overall'}
              {item.question_id ? ' · Suggested answer' : ''}
            </p>
            {item.question_id && questionById[item.question_id] && <p className="mt-1 text-xs font-semibold text-ink/55">{questionById[item.question_id].question_text}</p>}
            <p className="mt-1 whitespace-pre-wrap text-sm">{item.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
