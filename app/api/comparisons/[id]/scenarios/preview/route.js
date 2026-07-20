import { authorizeComparison } from '@/lib/authorizeComparison';
import { previewScenario } from '@/lib/scenarioPreview';

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { overrides } = await request.json();
  try {
    const result = await previewScenario(comparisonId, overrides ?? {});
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
