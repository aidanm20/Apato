import Anthropic from '@anthropic-ai/sdk';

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
  const text = await askClaude({
    system: `${system}\n\nRespond with ONLY valid JSON, no markdown fences, no commentary.`,
    prompt,
    maxTokens,
  });
  const cleaned = text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  return JSON.parse(cleaned);
}

export async function askClaudeStructured({ system, prompt, schema, maxTokens = 1000 }) {
  const value = await askClaudeJSON({ system, prompt, maxTokens });
  return schema.parse(value);
}
