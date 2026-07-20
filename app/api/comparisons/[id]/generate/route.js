import { authorizeComparison } from '@/lib/authorizeComparison';
import { regenerateComparison } from '@/lib/generatePipeline';

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  try {
    const result = await regenerateComparison(comparisonId);
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: err.message }, { status: 400 });
  }
}
