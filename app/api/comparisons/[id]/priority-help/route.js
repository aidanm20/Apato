import { authorizeComparison } from '@/lib/authorizeComparison';
import { loadPrioritiesContext } from '@/lib/prioritiesService';
import { updatesFromWizardAnswers } from '@/lib/wizardProfile';
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';
import { generatePriorityHelp } from '@/lib/ai/priorityHelp';

export async function POST(request, { params }) {
  const { id } = await params;
  const comparison = await authorizeComparison(id);
  if (!comparison) return Response.json({ error: 'Not found' }, { status: 404 });
  try {
    const body = await request.json();
    const context = await loadPrioritiesContext(comparison);
    const draftProfile = { ...context.profile, ...updatesFromWizardAnswers(body.draft ?? {}, context.profile) };
    const listings = context.properties.map((property, index) => {
      const costs = summarizeCosts(computeAllCostLineItems(property, draftProfile), draftProfile);
      return {
        label: String.fromCharCode(65 + index),
        address: property.address,
        listed_rent: property.rent,
        sqft: property.sqft,
        monthly_known_range: [costs.monthlyMin, costs.monthlyMax],
        total_monthly_known_range: costs.hasCostShare ? [costs.totalMonthlyMin, costs.totalMonthlyMax] : null,
        cost_share: costs.hasCostShare ? { percent: costs.sharePercent, people: costs.totalPeople } : null,
        move_in_known_range: [costs.moveInMin, costs.moveInMax],
      };
    });
    const result = await generatePriorityHelp({
      section: body.section,
      draft: body.draft ?? {},
      thread: body.thread ?? [],
      grounding: { listings },
    });
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}
