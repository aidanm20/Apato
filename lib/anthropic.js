import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

export const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export const HAIKU_MODEL = 'claude-haiku-4-5-20251001';

export async function askClaude({ system, prompt, maxTokens = 1000 }) {
  const message = await anthropic.messages.create({
    model: HAIKU_MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: prompt }],
  });
  return message.content.find((b) => b.type === 'text')?.text ?? '';
}

export async function askClaudeJSON({ system, prompt, maxTokens = 1000 }) {
  let text = await askClaude({
    system: `${system}\n\nRespond with ONLY valid JSON, no markdown fences, no commentary.`,
    prompt,
    maxTokens,
  });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const cleaned = text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
    try {
      return JSON.parse(cleaned);
    } catch (error) {
      if (attempt === 1) throw error;
      text = await askClaude({
        system: 'Repair JSON. Respond with ONLY valid JSON, no markdown fences or commentary.',
        prompt: `The following response was not valid JSON. Rewrite it without changing its meaning.\n\n${text}`,
        maxTokens,
      });
    }
  }

  throw new Error('Claude did not return valid JSON.');
}

export async function askClaudeStructured({ system, prompt, schema, maxTokens = 1000 }) {
  try {
    const message = await anthropic.messages.parse({
      model: HAIKU_MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: prompt }],
      output_config: {
        format: zodOutputFormat(schema),
      },
    });

    if (message.parsed_output == null) {
      throw new Error('Claude did not return structured output.');
    }

    return message.parsed_output;
  } catch (error) {
    const schemaTooComplex = error?.status === 400
      && /grammar|schema|structured output/i.test(error?.message ?? '');
    if (!schemaTooComplex) throw error;
    const value = await askClaudeJSON({ system, prompt, maxTokens });
    return schema.parse(value);
  }
}
