/**
 * Basic smoke tests for the index.ts entry point.
 * Full pipeline scenarios are in orchestrator.test.ts.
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
    payload: { action: 'opened', pull_request: { number: 99, head: { sha: 'stubsha' } } },
    repo: { owner: 'test', repo: 'test-repo' },
  },
  getOctokit: jest.fn().mockReturnValue({ rest: { issues: { createComment: jest.fn() } } }),
}));

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({})),
}));

jest.mock('../../src/config/input-parser', () => ({
  parseInputs: jest.fn().mockReturnValue({
    anthropicApiKey: 'sk-ant-stub',
    severityThreshold: 'HIGH',
    maxTokensPerReview: 50000,
    failOnFindings: false,
  }),
}));

jest.mock('../../src/github/context-extractor', () => ({
  extractPrContext: jest.fn().mockReturnValue({
    prNumber: 99,
    headSha: 'stubsha',
    owner: 'test',
    repo: 'test-repo',
    eventAction: 'opened',
    deliveryId: 'stub-run-stubsha-opened',
  }),
}));

jest.mock('../../src/github/diff-fetcher', () => ({
  fetchDiff: jest.fn().mockResolvedValue([]),
}));

jest.mock('../../src/github/comment-poster', () => ({
  postComment: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/diff/diff-processor', () => ({
  processDiff: jest.fn().mockReturnValue({
    files: [],
    xmlWrapped: '<diff></diff>',
    truncated: false,
    totalFiles: 0,
    includedFiles: 0,
  }),
}));

jest.mock('../../src/analysis/haiku-triage', () => ({ triageDiff: jest.fn() }));
jest.mock('../../src/analysis/sonnet-reviewer', () => ({ reviewDiff: jest.fn() }));
jest.mock('../../src/analysis/findings-filter', () => ({
  filterBySeverity: jest.fn().mockReturnValue([]),
  deduplicateFindings: jest.fn().mockReturnValue([]),
}));
jest.mock('../../src/output/comment-formatter', () => ({
  formatFindingsComment: jest.fn().mockReturnValue(''),
  formatNoFindingsComment: jest.fn().mockReturnValue(''),
}));
jest.mock('../../src/output/logger', () => ({
  logOutcome: jest.fn(),
  logSkip: jest.fn(),
  logError: jest.fn(),
}));

import * as core from '@actions/core';
import { run } from '../../src/index';

describe('index.ts — entry point', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env['GITHUB_RUN_ID'] = 'stub-run';
  });

  it('exports a run() function', () => {
    expect(typeof run).toBe('function');
  });

  it('run() is async and returns a Promise', () => {
    const result = run();
    expect(result).toBeInstanceOf(Promise);
    return result;
  });

  it('run() completes without throwing on empty diff', async () => {
    await expect(run()).resolves.toBeUndefined();
  });

  it('run() emits structured start log via core.info', async () => {
    await run();
    expect(core.info).toHaveBeenCalledWith(expect.stringContaining('[security-review]'));
  });

  it('run() does NOT call core.setFailed on empty diff (fail-open)', async () => {
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });
});
