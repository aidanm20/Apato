import { authorizeComparison } from '@/lib/authorizeComparison';
import { loadComparisonResults } from '@/lib/comparisonResults';

export async function GET(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });
  return Response.json(await loadComparisonResults(comparison));
}
