jest.mock('@actions/core', () => ({
  getInput: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  error: jest.fn(),
  setFailed: jest.fn(),
}));

import * as core from '@actions/core';
import { parseInputs } from '../../src/config/input-parser';
import { SecurityReviewError } from '../../src/types/errors.types';

const mockGetInput = core.getInput as jest.MockedFunction<typeof core.getInput>;

function setInputs(overrides: Record<string, string> = {}): void {
  const defaults: Record<string, string> = {
    anthropic_api_key: 'sk-ant-test-key',
    severity_threshold: 'HIGH',
    max_tokens_per_review: '50000',
    fail_on_findings: 'false',
  };
  const inputs = { ...defaults, ...overrides };
  mockGetInput.mockImplementation((name: string) => inputs[name] ?? '');
}

describe('parseInputs()', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns typed ActionInputs on valid inputs', () => {
    setInputs();
    const result = parseInputs();
    expect(result.anthropicApiKey).toBe('sk-ant-test-key');
    expect(result.severityThreshold).toBe('HIGH');
    expect(result.maxTokensPerReview).toBe(50000);
    expect(result.failOnFindings).toBe(false);
  });

  it('accepts all valid severity_threshold values', () => {
    for (const threshold of ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']) {
      setInputs({ severity_threshold: threshold });
      const result = parseInputs();
      expect(result.severityThreshold).toBe(threshold);
    }
  });

  it('throws SecurityReviewError MISSING_API_KEY when key is empty', () => {
    setInputs({ anthropic_api_key: '' });
    expect(() => parseInputs()).toThrow(SecurityReviewError);
    expect(() => parseInputs()).toThrow(expect.objectContaining({ code: 'MISSING_API_KEY' }));
  });

  it('throws SecurityReviewError INVALID_INPUT for unknown severity_threshold', () => {
    setInputs({ severity_threshold: 'EXTREME' });
    expect(() => parseInputs()).toThrow(SecurityReviewError);
    expect(() => parseInputs()).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });

  it('throws SecurityReviewError INVALID_INPUT for max_tokens below 1000', () => {
    setInputs({ max_tokens_per_review: '500' });
    expect(() => parseInputs()).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });

  it('throws SecurityReviewError INVALID_INPUT for max_tokens above 100000', () => {
    setInputs({ max_tokens_per_review: '200000' });
    expect(() => parseInputs()).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });

  it('parses fail_on_findings=true correctly', () => {
    setInputs({ fail_on_findings: 'true' });
    const result = parseInputs();
    expect(result.failOnFindings).toBe(true);
  });

  it('applies defaults when optional inputs are empty', () => {
    mockGetInput.mockImplementation((name: string) => {
      if (name === 'anthropic_api_key') return 'sk-ant-key';
      return '';
    });
    const result = parseInputs();
    expect(result.severityThreshold).toBe('HIGH');
    expect(result.maxTokensPerReview).toBe(50000);
    expect(result.failOnFindings).toBe(false);
  });

  it('ANTHROPIC_API_KEY value does not appear in any core log calls', () => {
    setInputs({ anthropic_api_key: 'SUPER_SECRET_KEY_CANARY' });
    parseInputs();
    const allCalls = [
      ...((core.info as jest.Mock).mock.calls ?? []),
      ...((core.warning as jest.Mock).mock.calls ?? []),
      ...((core.error as jest.Mock).mock.calls ?? []),
    ].flat();
    const allStrings = allCalls.map((c) => String(c));
    expect(allStrings.join('')).not.toContain('SUPER_SECRET_KEY_CANARY');
  });
});
