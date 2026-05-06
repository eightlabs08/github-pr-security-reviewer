// Mock all external dependencies at module level
jest.mock('@actions/core', () => ({
  info: jest.fn(),
  warning: jest.fn(),
  error: jest.fn(),
  setFailed: jest.fn(),
  getInput: jest.fn(),
}));

jest.mock('@actions/github', () => ({
  context: {
    payload: { action: 'opened', pull_request: { number: 1, head: { sha: 'sha1' } } },
    repo: { owner: 'owner', repo: 'repo' },
  },
  getOctokit: jest.fn().mockReturnValue({ rest: { issues: { createComment: jest.fn() } } }),
}));

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({})),
}));

jest.mock('../../src/config/input-parser', () => ({ parseInputs: jest.fn() }));
jest.mock('../../src/github/context-extractor', () => ({ extractPrContext: jest.fn() }));
jest.mock('../../src/github/diff-fetcher', () => ({ fetchDiff: jest.fn() }));
jest.mock('../../src/github/comment-poster', () => ({ postComment: jest.fn() }));
jest.mock('../../src/diff/diff-processor', () => ({ processDiff: jest.fn() }));
jest.mock('../../src/analysis/haiku-triage', () => ({ triageDiff: jest.fn() }));
jest.mock('../../src/analysis/sonnet-reviewer', () => ({ reviewDiff: jest.fn() }));
jest.mock('../../src/analysis/findings-filter', () => ({
  filterBySeverity: jest.fn(),
  deduplicateFindings: jest.fn(),
}));
jest.mock('../../src/output/comment-formatter', () => ({
  formatFindingsComment: jest.fn().mockReturnValue('## findings'),
  formatNoFindingsComment: jest.fn().mockReturnValue('## no findings'),
}));
jest.mock('../../src/output/logger', () => ({
  logOutcome: jest.fn(),
  logSkip: jest.fn(),
  logError: jest.fn(),
}));

import * as core from '@actions/core';
import { run } from '../../src/index';
import { parseInputs } from '../../src/config/input-parser';
import { extractPrContext } from '../../src/github/context-extractor';
import { fetchDiff } from '../../src/github/diff-fetcher';
import { postComment } from '../../src/github/comment-poster';
import { processDiff } from '../../src/diff/diff-processor';
import { triageDiff } from '../../src/analysis/haiku-triage';
import { reviewDiff } from '../../src/analysis/sonnet-reviewer';
import { filterBySeverity, deduplicateFindings } from '../../src/analysis/findings-filter';
import { formatFindingsComment, formatNoFindingsComment } from '../../src/output/comment-formatter';
import { logOutcome, logSkip, logError } from '../../src/output/logger';
import { SecurityReviewError } from '../../src/types/errors.types';

const mockParseInputs = parseInputs as jest.Mock;
const mockExtractPrContext = extractPrContext as jest.Mock;
const mockFetchDiff = fetchDiff as jest.Mock;
const mockPostComment = postComment as jest.Mock;
const mockProcessDiff = processDiff as jest.Mock;
const mockTriageDiff = triageDiff as jest.Mock;
const mockReviewDiff = reviewDiff as jest.Mock;
const mockFilterBySeverity = filterBySeverity as jest.Mock;
const mockDeduplicateFindings = deduplicateFindings as jest.Mock;
const mockFormatFindingsComment = formatFindingsComment as jest.Mock;
const mockFormatNoFindingsComment = formatNoFindingsComment as jest.Mock;
const mockLogOutcome = logOutcome as jest.Mock;
const mockLogSkip = logSkip as jest.Mock;
const mockLogError = logError as jest.Mock;

const DEFAULT_INPUTS = {
  anthropicApiKey: 'sk-ant-test',
  severityThreshold: 'HIGH' as const,
  maxTokensPerReview: 50000,
  failOnFindings: false,
};

const CRITICAL_FINDING = {
  severity: 'CRITICAL' as const,
  title: 'SQLi',
  file: 'db.ts',
  description: 'd',
  remediation: 'r',
};

const DEFAULT_DIFF_FILES = [
  { filename: 'src/auth.ts', status: 'modified', additions: 10, deletions: 5, patch: '+code' },
];
const DEFAULT_PROCESSED_DIFF = {
  files: DEFAULT_DIFF_FILES,
  xmlWrapped: '<diff>x</diff>',
  truncated: false,
  totalFiles: 1,
  includedFiles: 1,
};
const DEFAULT_REVIEW_RESULT = {
  findings: [CRITICAL_FINDING],
  filesReviewed: 1,
  model: 'claude-sonnet-4-6',
  durationMs: 2000,
  truncated: false,
};

// Counter to generate unique delivery IDs per test
let deliveryIdCounter = 0;
function uniqueDeliveryId(): string {
  return `test-delivery-${++deliveryIdCounter}-${Date.now()}`;
}

function setupDefaults(): void {
  mockParseInputs.mockReturnValue(DEFAULT_INPUTS);
  mockExtractPrContext.mockReturnValue({
    prNumber: 42,
    headSha: 'abc123',
    owner: 'myorg',
    repo: 'myrepo',
    eventAction: 'opened',
    deliveryId: uniqueDeliveryId(),
  });
  mockFetchDiff.mockResolvedValue(DEFAULT_DIFF_FILES);
  mockProcessDiff.mockReturnValue(DEFAULT_PROCESSED_DIFF);
  mockTriageDiff.mockResolvedValue({
    securityRelevant: true,
    confidence: 'high' as const,
    reason: 'auth changes',
  });
  mockReviewDiff.mockResolvedValue(DEFAULT_REVIEW_RESULT);
  mockDeduplicateFindings.mockReturnValue([CRITICAL_FINDING]);
  mockFilterBySeverity.mockReturnValue([CRITICAL_FINDING]);
  mockPostComment.mockResolvedValue(undefined);
  mockFormatFindingsComment.mockReturnValue('## findings');
  mockFormatNoFindingsComment.mockReturnValue('## no findings');
}

describe('orchestrator run()', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    process.env['GITHUB_RUN_ID'] = 'run-' + Math.random().toString(36).slice(2);
    // Re-apply SDK mocks that resetAllMocks clears
    const githubMock = jest.requireMock('@actions/github') as { getOctokit: jest.Mock };
    githubMock.getOctokit.mockReturnValue({ rest: { issues: { createComment: jest.fn() } } });
    const anthropicMock = jest.requireMock('@anthropic-ai/sdk') as {
      __esModule: boolean;
      default: jest.Mock;
    };
    anthropicMock.default.mockImplementation(() => ({}));
    // Re-apply formatters since they need to return strings
    const formatterMock = jest.requireMock('../../src/output/comment-formatter') as {
      formatFindingsComment: jest.Mock;
      formatNoFindingsComment: jest.Mock;
    };
    formatterMock.formatFindingsComment.mockReturnValue('## findings');
    formatterMock.formatNoFindingsComment.mockReturnValue('## no findings');
  });

  it('calls setFailed when ANTHROPIC_API_KEY is missing', async () => {
    mockParseInputs.mockImplementation(() => {
      throw new SecurityReviewError('ANTHROPIC_API_KEY is required', 'MISSING_API_KEY');
    });
    await run();
    expect(core.setFailed).toHaveBeenCalledWith(expect.stringContaining('ANTHROPIC_API_KEY'));
  });

  it('calls logSkip for unsupported event type', async () => {
    mockParseInputs.mockReturnValue(DEFAULT_INPUTS);
    mockExtractPrContext.mockImplementation(() => {
      throw new SecurityReviewError('Unsupported', 'UNSUPPORTED_EVENT_TYPE');
    });
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
    expect(mockLogSkip).toHaveBeenCalledWith('unsupported_event_type', {});
  });

  it('calls logSkip for duplicate delivery ID on second call', async () => {
    setupDefaults();
    const sharedId = `dup-id-${Date.now()}`;
    mockExtractPrContext.mockReturnValue({
      prNumber: 42,
      headSha: 'abc',
      owner: 'myorg',
      repo: 'myrepo',
      eventAction: 'opened',
      deliveryId: sharedId,
    });
    mockProcessDiff.mockReturnValue({ ...DEFAULT_PROCESSED_DIFF, includedFiles: 0 });

    // First call: processes and stores the ID
    await run();

    // Reset just the call counts, reset all mocks for second call
    jest.resetAllMocks();
    const githubMock = jest.requireMock('@actions/github') as { getOctokit: jest.Mock };
    (githubMock.getOctokit as jest.Mock).mockReturnValue({
      rest: { issues: { createComment: jest.fn() } },
    });
    mockParseInputs.mockReturnValue(DEFAULT_INPUTS);
    mockExtractPrContext.mockReturnValue({
      prNumber: 42,
      headSha: 'abc',
      owner: 'myorg',
      repo: 'myrepo',
      eventAction: 'opened',
      deliveryId: sharedId,
    });

    await run();
    expect(mockLogSkip).toHaveBeenCalledWith(
      'duplicate_delivery',
      expect.objectContaining({ prNumber: 42 }),
    );
  });

  it('calls logSkip when diff has no included files', async () => {
    setupDefaults();
    mockProcessDiff.mockReturnValue({ ...DEFAULT_PROCESSED_DIFF, includedFiles: 0 });
    await run();
    expect(mockLogSkip).toHaveBeenCalledWith('no_files_changed', expect.any(Object));
    expect(mockTriageDiff).not.toHaveBeenCalled();
  });

  it('posts no-findings comment and logs skipped when triage is negative', async () => {
    setupDefaults();
    mockTriageDiff.mockResolvedValue({
      securityRelevant: false,
      confidence: 'high' as const,
      reason: 'docs only',
    });
    await run();
    expect(mockReviewDiff).not.toHaveBeenCalled();
    expect(mockFormatNoFindingsComment).toHaveBeenCalled();
    expect(mockPostComment).toHaveBeenCalled();
    expect(mockLogOutcome).toHaveBeenCalledWith('skipped', expect.any(Object));
  });

  it('runs full pipeline and logs reviewed outcome', async () => {
    setupDefaults();
    await run();
    expect(mockReviewDiff).toHaveBeenCalled();
    expect(mockFilterBySeverity).toHaveBeenCalled();
    expect(mockDeduplicateFindings).toHaveBeenCalled();
    expect(mockPostComment).toHaveBeenCalled();
    expect(mockLogOutcome).toHaveBeenCalledWith('reviewed', expect.any(Object));
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('calls setFailed when fail_on_findings=true and findings exist', async () => {
    setupDefaults();
    mockParseInputs.mockReturnValue({ ...DEFAULT_INPUTS, failOnFindings: true });
    await run();
    expect(core.setFailed).toHaveBeenCalledWith(expect.stringContaining('finding'));
  });

  it('does not call setFailed when fail_on_findings=false and findings exist', async () => {
    setupDefaults();
    await run();
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('calls logError and exits 0 when DIFF_FETCH_FAILED is thrown', async () => {
    setupDefaults();
    mockFetchDiff.mockRejectedValue(new SecurityReviewError('fetch failed', 'DIFF_FETCH_FAILED'));
    await run();
    expect(mockLogError).toHaveBeenCalledWith('DIFF_FETCH_FAILED');
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('calls logError with UNKNOWN for non-SecurityReviewError', async () => {
    setupDefaults();
    mockFetchDiff.mockRejectedValue(new Error('generic error'));
    await run();
    expect(mockLogError).toHaveBeenCalledWith('UNKNOWN');
  });

  it('posts findings comment when filtered findings are non-empty', async () => {
    setupDefaults();
    await run();
    expect(mockFormatFindingsComment).toHaveBeenCalled();
  });

  it('posts no-findings comment when filtered findings are empty', async () => {
    setupDefaults();
    mockFilterBySeverity.mockReturnValue([]);
    await run();
    expect(mockFormatNoFindingsComment).toHaveBeenCalled();
    expect(mockFormatFindingsComment).not.toHaveBeenCalled();
  });
});
