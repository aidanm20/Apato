import IconBadge from '@/components/IconBadge';
import { evaluateMustHaves } from '@/lib/mustHaves';

function compactMessage(message) {
  const unconfirmed = String(message).match(/^(.*?) is not confirmed$/i);
  if (unconfirmed) return { label: unconfirmed[1], detail: 'Not confirmed' };
  const known = {
    'Some recurring housing costs still need confirmation': ['Recurring costs', 'Need confirmation'],
    'Many details still unconfirmed': ['Listing details', 'Many unconfirmed'],
    'Pet policy not specified': ['Pet policy', 'Not specified'],
    'Pet restrictions still need confirmation': ['Pet restrictions', 'Need confirmation'],
    'Parking availability not specified': ['Parking', 'Not specified'],
    'No on-site parking (may need off-site)': ['Parking', 'Off-site may be needed'],
  }[message];
  return known ? { label: known[0], detail: known[1] } : { label: message, detail: null };
}

function RequirementRow({ message, tone }) {
  const item = compactMessage(message);
  const isFail = tone === 'fail';
  return (
    <div className="rounded-xl border border-ink/15 bg-cream px-3 py-2.5 flex items-center gap-2.5">
      <span
        className={`shrink-0 w-6 h-6 rounded-full border border-ink flex items-center justify-center text-xs font-extrabold ${
          isFail ? 'bg-coral text-white' : 'bg-zest text-ink'
        }`}
        aria-hidden="true"
      >
        {isFail ? '×' : '!'}
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-bold text-ink">{item.label}</span>
        {item.detail && <span className="block text-[11px] text-ink/55">{item.detail}</span>}
      </span>
    </div>
  );
}

export default function MustHaves({ property, profile }) {
  const { status, fails, warnings } = evaluateMustHaves(property, profile);

  return (
    <div>
      <div className="flex items-center gap-2.5 mb-3">
        <IconBadge icon="home" color={status === 'fail' ? 'coral' : status === 'warning' ? 'zest' : 'signal'} size={28} />
        <p className="font-display font-bold text-ink">Must-haves</p>
        <span className="ml-auto text-[10px] uppercase tracking-wide font-bold text-ink/45">
          {status === 'ok' ? 'All clear' : status === 'fail' ? `${fails.length} conflict${fails.length === 1 ? '' : 's'}` : `${warnings.length} to check`}
        </span>
      </div>

      {fails.length === 0 && warnings.length === 0 ? (
        <div className="rounded-xl border border-moss/25 bg-moss/10 px-3 py-2.5 flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-moss text-white border border-ink flex items-center justify-center text-xs font-bold" aria-hidden="true">✓</span>
          <p className="text-xs font-semibold text-ink">No confirmed conflicts</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {fails.map((message) => <RequirementRow key={message} message={message} tone="fail" />)}
          {warnings.map((message) => <RequirementRow key={message} message={message} tone="warning" />)}
        </div>
      )}
    </div>
  );
}
