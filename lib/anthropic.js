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
  let cleaned = text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  // Haiku occasionally wraps the object in a stray sentence despite the
  // instruction above, or a maxTokens budget that's a little too tight cuts
  // the reply off mid-object — both used to throw here and get swallowed by
  // callers' catch blocks, silently discarding every field the call was
  // asking for. Recover the outermost {...} span before parsing, and repair
  // a dangling trailing comma left by truncation, instead of giving up.
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const repaired = cleaned.replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(repaired);
    } catch {
      throw new Error(`askClaudeJSON: could not parse model response as JSON (${err.message}): ${cleaned.slice(0, 200)}`);
    }
  }
}

export async function askClaudeStructured({ system, prompt, schema, maxTokens = 1000 }) {
  const value = await askClaudeJSON({ system, prompt, maxTokens });
  return schema.parse(value);
}
