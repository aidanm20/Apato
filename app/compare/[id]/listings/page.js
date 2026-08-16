import { notFound, redirect } from 'next/navigation';
import { authorizeComparison } from '@/lib/authorizeComparison';

export default async function ListingsStepPage({ params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) notFound();

  const mode = comparison.mode === 'single_listing_fit' ? 'single' : 'compare';
  redirect(`/compare/new?mode=${mode}&caseId=${id}`);
}
