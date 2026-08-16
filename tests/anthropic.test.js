import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  parse: vi.fn(),
  zodOutputFormat: vi.fn((schema) => ({ type: 'json_schema', schema })),
}));

vi.mock('@anthropic-ai/sdk', () => ({
  default: class Anthropic {
    messages = {
      create: mocks.create,
      parse: mocks.parse,
    };
  },
}));

vi.mock('@anthropic-ai/sdk/helpers/zod', () => ({
  zodOutputFormat: mocks.zodOutputFormat,
}));

import { askClaudeStructured, HAIKU_MODEL } from '@/lib/anthropic';

describe('askClaudeStructured', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses schema-constrained output instead of parsing free-form model text', async () => {
    const schema = z.object({ answer: z.string() }).strict();
    const parsed = { answer: 'Structured response' };
    mocks.parse.mockResolvedValue({ parsed_output: parsed });

    await expect(askClaudeStructured({
      system: 'System prompt',
      prompt: 'User prompt',
      schema,
      maxTokens: 250,
    })).resolves.toEqual(parsed);

    expect(mocks.zodOutputFormat).toHaveBeenCalledWith(schema);
    expect(mocks.parse).toHaveBeenCalledWith({
      model: HAIKU_MODEL,
      max_tokens: 250,
      system: 'System prompt',
      messages: [{ role: 'user', content: 'User prompt' }],
      output_config: {
        format: { type: 'json_schema', schema },
      },
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('fails clearly when the model returns no parsed output', async () => {
    mocks.parse.mockResolvedValue({ parsed_output: null });

    await expect(askClaudeStructured({
      system: 'System prompt',
      prompt: 'User prompt',
      schema: z.object({ answer: z.string() }),
    })).rejects.toThrow('Claude did not return structured output.');
  });

  it('falls back to validated JSON when the provider rejects a large output grammar', async () => {
    const schema = z.object({ answer: z.string() }).strict();
    mocks.parse.mockRejectedValue(Object.assign(
      new Error('The compiled grammar is too large.'),
      { status: 400 },
    ));
    mocks.create.mockResolvedValue({
      content: [{ type: 'text', text: '{"answer":"Fallback response"}' }],
    });

    await expect(askClaudeStructured({
      system: 'System prompt',
      prompt: 'User prompt',
      schema,
    })).resolves.toEqual({ answer: 'Fallback response' });
  });

  it('repairs malformed JSON once before parsing it', async () => {
    const schema = z.object({ answer: z.string() }).strict();
    mocks.parse.mockRejectedValue(Object.assign(
      new Error('The compiled grammar is too large.'),
      { status: 400 },
    ));
    mocks.create
      // Unquoted value — not just a trailing comma, so the local brace/comma
      // repair in askClaudeJSON can't fix it and this must fall through to
      // the retry-via-model path.
      .mockResolvedValueOnce({ content: [{ type: 'text', text: '{"answer": broken}' }] })
      .mockResolvedValueOnce({ content: [{ type: 'text', text: '{"answer":"repaired"}' }] });

    await expect(askClaudeStructured({
      system: 'System prompt',
      prompt: 'User prompt',
      schema,
    })).resolves.toEqual({ answer: 'repaired' });
    expect(mocks.create).toHaveBeenCalledTimes(2);
  });
});
