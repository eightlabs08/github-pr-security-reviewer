/**
 * Integration tests: verify the full pipeline run() behavior for each error path.
 * External APIs (Anthropic, GitHub) are mocked; internal pipeline logic runs as-is.
 */

jest.mock('@actions/core', () => ({
  info: jest.fn(),
  warning: jest.fn(),
  error: jest.fn(),
  setFailed: jest.fn(),
  getInput: jest.fn(),
}));

jest.mock('@actions/github', () => ({
  context: {
    payload: {
      action: 'opened',
      pull_request: { number: 7, head: { sha: 'deadbeef' } },
    },
    repo: { owner: 'acme', repo: 'app' },
  },
  getOctokit: jest.fn(),
}));

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    messages: { create: jest.fn() },
  })),
}));

jest.mock('../../src/utils/sleep', () => ({ sleep: jest.fn().mockResolvedValue(undefined) }));

import * as core from '@actions/core';
import * as github from '@actions/github';
import { run } from '../../src/index';

// Helper to set valid action inputs
function setInputs(overrides: Record<string, string> = {}): void {
  const defaults: Record<string, string> = {
    anthropic_api_key: 'sk-ant-integration-test',
    severity_threshold: 'HIGH',
    max_tokens_per_review: '50000',
    fail_on_findings: 'false',
  };
  (core.getInput as jest.Mock).mockImplementation(
    (name: string) => overrides[name] ?? defaults[name] ?? '',
  );
}

// Build a minimal Anthropic client mock
function makeAnthropicMock(triageResponse: object | string, reviewResponse?: object | string) {
  const AnthropicMock = jest.requireMock('@anthropic-ai/sdk') as { default: jest.Mock };
  const triageText =
    typeof triageResponse === 'string' ? triageResponse : JSON.stringify(triageResponse);
  const reviewText =
    reviewResponse !== undefined
      ? typeof reviewResponse === 'string'
        ? reviewResponse
        : JSON.stringify(reviewResponse)
      : '[]';

  let call = 0;
  AnthropicMock.default.mockImplementation(() => ({
    messages: {
      create: jest.fn().mockImplementation(() => {
        call++;
        const text = call === 1 ? triageText : reviewText;
        return Promise.resolve({ content: [{ type: 'text', text }] });
      }),
    },
  }));
}

// Build an Octokit mock that succeeds
function makeOctokitMock(diffFiles?: object[], commentError?: Error): void {
  const files = diffFiles ?? [
    {
      filename: 'src/auth.ts',
      status: 'modified',
      additions: 5,
      deletions: 2,
      patch: '+const token = req.body.token;\n+db.query(sql + token)',
    },
  ];
  (github.getOctokit as jest.Mock).mockReturnValue({
    paginate: jest.fn().mockResolvedValue(files),
    rest: {
      issues: {
        createComment: commentError
          ? jest.fn().mockRejectedValue(commentError)
          : jest.fn().mockResolvedValue({ data: { id: 1 } }),
      },
    },
  });
}

const TRIAGE_POSITIVE = { securityRelevant: true, confidence: 'high', reason: 'auth changes' };
const TRIAGE_NEGATIVE = {
  securityRelevant: false,
  confidence: 'high',
  reason: 'no security changes',
};
const REVIEW_WITH_FINDINGS = [
  {
    severity: 'CRITICAL',
    title: 'SQL Injection',
    file: 'src/auth.ts',
    line: 2,
    description: 'Unsanitized input',
    remediation: 'Use parameterized queries',
  },
];

// Counter to ensure unique delivery IDs across all tests
let deliveryIdCounter = 100;

beforeEach(() => {
  jest.clearAllMocks();
  process.env['GITHUB_RUN_ID'] = `integration-run-${++deliveryIdCounter}`;
  // Rotate sha to ensure unique delivery IDs (prevents dedup collisions between tests)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (github.context.payload as any).pull_request.head.sha = `sha-${deliveryIdCounter}`;
  // Re-apply Anthropic mock after clearAllMocks clears implementations
  const AnthropicMock = jest.requireMock('@anthropic-ai/sdk') as { default: jest.Mock };
  AnthropicMock.default.mockImplementation(() => ({
    messages: { create: jest.fn() },
  }));
});

describe('pipeline.test — fail-open scenarios (exit 0)', () => {
  it('exits 0 when diff fetch returns empty array', async () => {
    setInputs();
    makeOctokitMock([]);
    makeAnthropicMock(TRIAGE_POSITIVE);
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('exits 0 on Claude API 429 during triage (retry exhausted)', async () => {
    setInputs();
    makeOctokitMock();
    const AnthropicMock = jest.requireMock('@anthropic-ai/sdk') as { default: jest.Mock };
    const err429 = Object.assign(new Error('Rate limit'), { status: 429 });
    AnthropicMock.default.mockImplementation(() => ({
      messages: { create: jest.fn().mockRejectedValue(err429) },
    }));
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('exits 0 on Claude API 429 during review (retry exhausted)', async () => {
    setInputs();
    makeOctokitMock();
    const AnthropicMock = jest.requireMock('@anthropic-ai/sdk') as { default: jest.Mock };
    const err429 = Object.assign(new Error('Rate limit'), { status: 429 });
    let call = 0;
    AnthropicMock.default.mockImplementation(() => ({
      messages: {
        create: jest.fn().mockImplementation(() => {
          call++;
          if (call === 1) {
            return Promise.resolve({
              content: [{ type: 'text', text: JSON.stringify(TRIAGE_POSITIVE) }],
            });
          }
          return Promise.reject(err429);
        }),
      },
    }));
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('exits 0 on GitHub comment post failure (retry exhausted)', async () => {
    setInputs();
    const err500 = Object.assign(new Error('Internal Server Error'), { status: 500 });
    makeOctokitMock(undefined, err500);
    makeAnthropicMock(TRIAGE_POSITIVE, REVIEW_WITH_FINDINGS);
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('exits 0 on invalid/malformed Claude JSON response during review', async () => {
    setInputs();
    makeOctokitMock();
    makeAnthropicMock(TRIAGE_POSITIVE, 'not valid json {{{');
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('exits 0 on invalid/malformed Claude JSON response during triage', async () => {
    setInputs();
    makeOctokitMock();
    makeAnthropicMock('not valid json at all');
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('exits 0 on duplicate delivery ID (second call skipped)', async () => {
    setInputs();
    makeOctokitMock([]);
    makeAnthropicMock(TRIAGE_POSITIVE);
    // First call
    await run();
    // Second call with same delivery ID (same RUN_ID + sha + action)
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });
});

describe('pipeline.test — fail scenarios (exit 1)', () => {
  it('exits 1 (setFailed) when ANTHROPIC_API_KEY is missing', async () => {
    setInputs({ anthropic_api_key: '' });
    makeOctokitMock();
    makeAnthropicMock(TRIAGE_POSITIVE);
    await run();
    expect(core.setFailed).toHaveBeenCalledWith(expect.stringContaining('ANTHROPIC_API_KEY'));
  });
});

describe('pipeline.test — success scenarios', () => {
  it('posts a comment when triage is positive and review finds issues', async () => {
    setInputs();
    const createComment = jest.fn().mockResolvedValue({ data: { id: 1 } });
    (github.getOctokit as jest.Mock).mockReturnValue({
      paginate: jest.fn().mockResolvedValue([
        {
          filename: 'src/auth.ts',
          status: 'modified',
          additions: 5,
          deletions: 2,
          patch: '+sql',
        },
      ]),
      rest: { issues: { createComment } },
    });
    makeAnthropicMock(TRIAGE_POSITIVE, REVIEW_WITH_FINDINGS);
    await run();
    expect(createComment).toHaveBeenCalled();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('posts no-findings comment when triage is negative', async () => {
    setInputs();
    const createComment = jest.fn().mockResolvedValue({ data: { id: 1 } });
    (github.getOctokit as jest.Mock).mockReturnValue({
      paginate: jest
        .fn()
        .mockResolvedValue([
          { filename: 'README.md', status: 'modified', additions: 3, deletions: 1, patch: '+text' },
        ]),
      rest: { issues: { createComment } },
    });
    makeAnthropicMock(TRIAGE_NEGATIVE);
    await run();
    expect(createComment).toHaveBeenCalledWith(
      expect.objectContaining({ body: expect.stringContaining('No CRITICAL or HIGH') }),
    );
  });
});
