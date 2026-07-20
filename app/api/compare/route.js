import Anthropic from '@anthropic-ai/sdk';
import { supabase } from '@/lib/supabase';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function POST(request) {
  const { listingIds } = await request.json();

  // Pull the listings + their units from Supabase
  const { data: listings, error } = await supabase
    .from('listings')
    .select('id, address_full, broker_name, units(price, beds, baths)')
    .in('id', listingIds);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  // Turn the DB rows into plain text Claude can read
  const listingText = listings
    .map((l, i) => {
      const unitLines = l.units
        .map((u) => `${u.beds} bed / ${u.baths ?? '?'} bath — $${u.price}`)
        .join('; ');
      return `Listing ${i + 1}: ${l.address_full}\nBroker: ${l.broker_name ?? 'unknown'}\nUnits: ${unitLines}`;
    })
    .join('\n\n');

  const message = await anthropic.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 500,
    messages: [
      {
        role: 'user',
        content: `Here are some NYC apartment listings:\n\n${listingText}\n\nCompare these listings for someone apartment hunting. Recommend which one seems like the best value and briefly say why. Keep it under 150 words.`,
      },
    ],
  });

  const summary = message.content.find((b) => b.type === 'text')?.text ?? '';
  return Response.json({ summary });
}