import { logOutcome, logSkip, logError } from '../../src/output/logger';

jest.mock('@actions/core', () => ({
  info: jest.fn(),
  warning: jest.fn(),
}));

import * as core from '@actions/core';

const META = {
  event: 'opened',
  prNumber: 42,
  filesReviewed: 5,
  model: 'claude-sonnet-4-6',
  findings: { critical: 1, high: 0, medium: 0, low: 0 },
  threshold: 'HIGH',
  durationMs: 2500,
};

describe('logOutcome()', () => {
  beforeEach(() => jest.clearAllMocks());

  it('emits structured log line for reviewed outcome', () => {
    logOutcome('reviewed', META);
    expect(core.info).toHaveBeenCalledWith(
      expect.stringContaining('[security-review]'),
    );
    const call = (core.info as jest.Mock).mock.calls[0][0] as string;
    expect(call).toContain('outcome=reviewed');
    expect(call).toContain('event=opened');
    expect(call).toContain('pr=42');
    expect(call).toContain('files=5');
    expect(call).toContain('model=claude-sonnet-4-6');
    expect(call).toContain('threshold=HIGH');
    expect(call).toContain('duration=2.5s');
  });

  it('includes findings JSON', () => {
    logOutcome('reviewed', META);
    const call = (core.info as jest.Mock).mock.calls[0][0] as string;
    expect(call).toContain(JSON.stringify(META.findings));
  });

  it('emits skipped outcome', () => {
    logOutcome('skipped', META);
    const call = (core.info as jest.Mock).mock.calls[0][0] as string;
    expect(call).toContain('outcome=skipped');
  });
});

describe('logSkip()', () => {
  beforeEach(() => jest.clearAllMocks());

  it('emits skip log with reason and prNumber', () => {
    logSkip('no_files_changed', { prNumber: 10 });
    expect(core.info).toHaveBeenCalledWith(
      expect.stringContaining('reason=no_files_changed'),
    );
    const call = (core.info as jest.Mock).mock.calls[0][0] as string;
    expect(call).toContain('pr=10');
    expect(call).toContain('outcome=skipped');
  });

  it('emits skip log without prNumber when not provided', () => {
    logSkip('triage_negative', {});
    const call = (core.info as jest.Mock).mock.calls[0][0] as string;
    expect(call).toContain('reason=triage_negative');
    expect(call).not.toContain('pr=');
  });
});

describe('logError()', () => {
  beforeEach(() => jest.clearAllMocks());

  it('emits warning with error_code', () => {
    logError('DIFF_FETCH_FAILED');
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining('error_code=DIFF_FETCH_FAILED'),
    );
    const call = (core.warning as jest.Mock).mock.calls[0][0] as string;
    expect(call).toContain('[security-review]');
    expect(call).toContain('outcome=errored');
  });

  it('does not include raw error message in log', () => {
    logError('REVIEW_API_ERROR');
    const call = (core.warning as jest.Mock).mock.calls[0][0] as string;
    // Should not include raw message content
    expect(call).not.toContain('Error:');
    expect(call).not.toContain('stack trace');
  });
});
