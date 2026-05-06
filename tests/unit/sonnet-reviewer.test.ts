import { reviewDiff } from '../../src/analysis/sonnet-reviewer';
import { REVIEW_MODEL } from '../../src/config/constants';
import type { ProcessedDiff } from '../../src/types/diff.types';

jest.mock('../../src/utils/sleep', () => ({ sleep: jest.fn().mockResolvedValue(undefined) }));

function makeProcessedDiff(opts: Partial<ProcessedDiff> = {}): ProcessedDiff {
  return {
    files: [],
    xmlWrapped: '<diff>patch</diff>',
    truncated: false,
    totalFiles: 2,
    includedFiles: 2,
    ...opts,
  };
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

const SAMPLE_FINDINGS = [
  {
    severity: 'CRITICAL',
    title: 'SQL Injection',
    file: 'db.ts',
    line: 42,
    description: 'Unsanitized input',
    remediation: 'Use parameterized queries',
  },
  {
    severity: 'HIGH',
    title: 'Missing Auth',
    file: 'api.ts',
    description: 'No auth check',
    remediation: 'Add auth middleware',
  },
];

describe('reviewDiff()', () => {
  it('returns ReviewResult with findings', async () => {
    const client = makeAnthropicClient(JSON.stringify(SAMPLE_FINDINGS));
    const result = await reviewDiff(makeProcessedDiff(), client as never, Date.now());
    expect(result.findings).toHaveLength(2);
    expect(result.findings[0].severity).toBe('CRITICAL');
    expect(result.findings[0].title).toBe('SQL Injection');
    expect(result.findings[0].line).toBe(42);
  });

  it('returns ReviewResult with empty findings array', async () => {
    const client = makeAnthropicClient('[]');
    const result = await reviewDiff(makeProcessedDiff(), client as never, Date.now());
    expect(result.findings).toHaveLength(0);
  });

  it('uses REVIEW_MODEL constant', async () => {
    const client = makeAnthropicClient('[]');
    await reviewDiff(makeProcessedDiff(), client as never, Date.now());
    expect(client.messages.create).toHaveBeenCalledWith(
      expect.objectContaining({ model: REVIEW_MODEL }),
    );
  });

  it('passes system prompt with cache_control ephemeral', async () => {
    const client = makeAnthropicClient('[]');
    await reviewDiff(makeProcessedDiff(), client as never, Date.now());
    const call = client.messages.create.mock.calls[0][0] as { system: Array<Record<string, unknown>> };
    expect(call.system[0]['cache_control']).toEqual({ type: 'ephemeral' });
  });

  it('discards findings with unrecognized severity', async () => {
    const badFindings = [
      { severity: 'EXTREME', title: 'Bad', file: 'x.ts', description: '', remediation: '' },
      { severity: 'CRITICAL', title: 'Good', file: 'y.ts', description: '', remediation: '' },
    ];
    const client = makeAnthropicClient(JSON.stringify(badFindings));
    const result = await reviewDiff(makeProcessedDiff(), client as never, Date.now());
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].severity).toBe('CRITICAL');
  });

  it('populates durationMs based on durationStartMs', async () => {
    const client = makeAnthropicClient('[]');
    const start = Date.now() - 1000;
    const result = await reviewDiff(makeProcessedDiff(), client as never, start);
    expect(result.durationMs).toBeGreaterThanOrEqual(1000);
  });

  it('includes filesReviewed from processedDiff.includedFiles', async () => {
    const client = makeAnthropicClient('[]');
    const result = await reviewDiff(makeProcessedDiff({ includedFiles: 5 }), client as never, Date.now());
    expect(result.filesReviewed).toBe(5);
  });

  it('includes truncated from processedDiff', async () => {
    const client = makeAnthropicClient('[]');
    const result = await reviewDiff(makeProcessedDiff({ truncated: true }), client as never, Date.now());
    expect(result.truncated).toBe(true);
  });

  it('throws REVIEW_PARSE_FAILED on invalid JSON', async () => {
    const client = makeAnthropicClient('not json');
    await expect(reviewDiff(makeProcessedDiff(), client as never, Date.now())).rejects.toMatchObject({
      code: 'REVIEW_PARSE_FAILED',
    });
  });

  it('throws REVIEW_API_ERROR when API call fails after retry', async () => {
    const err429 = Object.assign(new Error('Rate limit'), { status: 429 });
    const client = { messages: { create: jest.fn().mockRejectedValue(err429) } };
    await expect(reviewDiff(makeProcessedDiff(), client as never, Date.now())).rejects.toMatchObject({
      code: 'REVIEW_API_ERROR',
    });
  });

  it('retries on 429 and succeeds', async () => {
    const err429 = Object.assign(new Error('Rate limit'), { status: 429 });
    const createMock = jest.fn()
      .mockRejectedValueOnce(err429)
      .mockResolvedValueOnce({ content: [{ type: 'text', text: '[]' }] });
    const client = { messages: { create: createMock } };
    const result = await reviewDiff(makeProcessedDiff(), client as never, Date.now());
    expect(result.findings).toHaveLength(0);
    expect(createMock).toHaveBeenCalledTimes(2);
  });
});
