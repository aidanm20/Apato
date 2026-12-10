import { safeHttpUrl } from '@/lib/safeUrl';

export function originalListingUrl(property) {
  return property?.source === 'link' && property?.source_url ? safeHttpUrl(property.source_url) : null;
}

export default function ListingTitleLink({ property, children, className = '' }) {
  const href = originalListingUrl(property);
  if (!href) return children;
  return (
    <a href={href} target="_blank" rel="noreferrer" title="Open original listing" className={`hover:text-signal hover:underline ${className}`}>
      {children} <span aria-hidden="true">↗</span>
    </a>
  );
}
