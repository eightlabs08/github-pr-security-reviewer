import { triageDiff } from '../../src/analysis/haiku-triage';
import { TRIAGE_MODEL } from '../../src/config/constants';
import type { ProcessedDiff } from '../../src/types/diff.types';

jest.mock('../../src/utils/sleep', () => ({ sleep: jest.fn().mockResolvedValue(undefined) }));

function makeProcessedDiff(xmlWrapped = '<diff>patch</diff>'): ProcessedDiff {
  return { files: [], xmlWrapped, truncated: false, totalFiles: 1, includedFiles: 1 };
}

function makeAnthropicClient(responseText: string): { messages: { create: jest.Mock } } {
  return {
    messages: {
      create: jest.fn().mockResolvedValue({
        content: [{ type: 'text', text: responseText }],
      }),
    },
  };
}

describe('triageDiff()', () => {
  it('returns TriageResult with securityRelevant=true', async () => {
    const client = makeAnthropicClient(
      JSON.stringify({ securityRelevant: true, confidence: 'high', reason: 'auth changes' }),
    );
    const result = await triageDiff(makeProcessedDiff(), client as never);
    expect(result.securityRelevant).toBe(true);
    expect(result.confidence).toBe('high');
    expect(result.reason).toBe('auth changes');
  });

  it('returns TriageResult with securityRelevant=false', async () => {
    const client = makeAnthropicClient(
      JSON.stringify({ securityRelevant: false, confidence: 'high', reason: 'docs only' }),
    );
    const result = await triageDiff(makeProcessedDiff(), client as never);
    expect(result.securityRelevant).toBe(false);
  });

  it('uses TRIAGE_MODEL constant (not inline string)', async () => {
    const client = makeAnthropicClient(
      JSON.stringify({ securityRelevant: false, confidence: 'high', reason: '' }),
    );
    await triageDiff(makeProcessedDiff(), client as never);
    expect(client.messages.create).toHaveBeenCalledWith(
      expect.objectContaining({ model: TRIAGE_MODEL }),
    );
  });

  it('passes system prompt with cache_control ephemeral', async () => {
    const client = makeAnthropicClient(
      JSON.stringify({ securityRelevant: false, confidence: 'high', reason: '' }),
    );
    await triageDiff(makeProcessedDiff(), client as never);
    const call = client.messages.create.mock.calls[0][0] as {
      system: Array<Record<string, unknown>>;
    };
    expect(call.system[0]['cache_control']).toEqual({ type: 'ephemeral' });
  });

  it('throws TRIAGE_PARSE_FAILED on invalid JSON response', async () => {
    const client = makeAnthropicClient('not json at all');
    await expect(triageDiff(makeProcessedDiff(), client as never)).rejects.toMatchObject({
      code: 'TRIAGE_PARSE_FAILED',
    });
  });

  it('retries on 429 and succeeds', async () => {
    const err429 = Object.assign(new Error('Rate limit'), { status: 429 });
    const successResponse = {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ securityRelevant: true, confidence: 'high', reason: '' }),
        },
      ],
    };
    const createMock = jest
      .fn()
      .mockRejectedValueOnce(err429)
      .mockResolvedValueOnce(successResponse);
    const client = { messages: { create: createMock } };
    const result = await triageDiff(makeProcessedDiff(), client as never);
    expect(result.securityRelevant).toBe(true);
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('throws TRIAGE_API_ERROR when retry exhausted', async () => {
    const err429 = Object.assign(new Error('Rate limit'), { status: 429 });
    const client = { messages: { create: jest.fn().mockRejectedValue(err429) } };
    await expect(triageDiff(makeProcessedDiff(), client as never)).rejects.toMatchObject({
      code: 'TRIAGE_API_ERROR',
    });
  });
});
