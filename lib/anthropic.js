import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

export const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export const HAIKU_MODEL = 'claude-haiku-4-5-20251001';

export async function askClaude({ system, prompt, maxTokens = 1000, temperature, timeoutMs }) {
  // timeoutMs caps one attempt (the SDK default is 10 minutes, with retries) so
  // a stuck request can't leave a user waiting on a spinner for half an hour.
  const message = await anthropic.messages.create({
    model: HAIKU_MODEL,
    max_tokens: maxTokens,
    ...(temperature !== undefined ? { temperature } : {}),
    system,
    messages: [{ role: 'user', content: prompt }],
  }, timeoutMs ? { timeout: timeoutMs, maxRetries: 1 } : undefined);
  return message.content.find((b) => b.type === 'text')?.text ?? '';
}

// Images photographed of a listing (flyer, window sign, screenshot, etc.) —
// used by the "upload images" import path (extract-photo route) instead of the
// text-only askClaudeJSON.
export async function askClaudeVisionJSON({ system, prompt, images, maxTokens = 1000, temperature }) {
  const content = [
    ...images.map((img) => ({
      type: 'image',
      source: { type: 'base64', media_type: img.mediaType, data: img.data },
    })),
    { type: 'text', text: prompt },
  ];
  const message = await anthropic.messages.create({
    model: HAIKU_MODEL,
    max_tokens: maxTokens,
    ...(temperature !== undefined ? { temperature } : {}),
    system: `${system}\n\nRespond with ONLY valid JSON, no markdown fences, no commentary.`,
    messages: [{ role: 'user', content }],
  });
  const text = message.content.find((b) => b.type === 'text')?.text ?? '';
  return parseClaudeJSON(text);
}

function parseClaudeJSON(initialText) {
  let text = initialText;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let cleaned = text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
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
        // A maxTokens budget that's too tight cuts the reply off mid-object
        // (e.g. a dangling `"field": ` or an unterminated string/array).
        // Trim back to the last complete "key": value pair and close out the
        // open braces/brackets rather than discarding every field parsed so
        // far.
        const truncationRepaired = closeTruncatedJson(cleaned);
        if (truncationRepaired) {
          try {
            return JSON.parse(truncationRepaired);
          } catch {
            // fall through
          }
        }
        if (attempt === 1) {
          throw new Error(`could not parse model response as JSON (${err.message}): ${cleaned.slice(0, 200)}`);
        }
      }
    }
  }
  throw new Error('Claude did not return valid JSON.');
}

// Best-effort recovery for a response that was cut off mid-object: drop back
// to the last comma that closes a complete top-level "key": value pair, then
// close any still-open braces/brackets in the order they were opened.
function closeTruncatedJson(text) {
  const stack = [];
  let lastSafeCut = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{' || ch === '[') stack.push(ch);
    else if (ch === '}' || ch === ']') stack.pop();
    else if (ch === ',' && stack.length > 0) lastSafeCut = i;
  }
  if (inString || lastSafeCut === -1 || stack.length === 0) return null;
  const truncated = text.slice(0, lastSafeCut);
  const closers = [];
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    closers.push(stack[i] === '{' ? '}' : ']');
  }
  return truncated + closers.join('');
}

export async function askClaudeJSON({ system, prompt, maxTokens = 1000, temperature, timeoutMs }) {
  let text = await askClaude({
    system: `${system}\n\nRespond with ONLY valid JSON, no markdown fences, no commentary.`,
    prompt,
    maxTokens,
    temperature,
    timeoutMs,
  });
  for (let attempt = 0; attempt < 2; attempt += 1) {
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
        if (attempt === 1) {
          throw new Error(`askClaudeJSON: could not parse model response as JSON (${err.message}): ${cleaned.slice(0, 200)}`);
        }
        text = await askClaude({
          system: 'Repair JSON. Respond with ONLY valid JSON, no markdown fences or commentary.',
          prompt: `The following response was not valid JSON. Rewrite it without changing its meaning.\n\n${text}`,
          maxTokens,
        });
      }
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
