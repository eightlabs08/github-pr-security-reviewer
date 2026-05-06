import { SecurityReviewError } from '../../src/types/errors.types';
import {
  TRIAGE_MODEL,
  REVIEW_MODEL,
  MAX_DIFF_TOKENS,
  TRIAGE_MAX_TOKENS,
  REVIEW_MAX_TOKENS,
  RETRY_DELAY_MS,
} from '../../src/config/constants';

describe('SecurityReviewError', () => {
  it('is an instance of Error', () => {
    const err = new SecurityReviewError('test', 'MISSING_API_KEY');
    expect(err instanceof Error).toBe(true);
  });

  it('has the correct code', () => {
    const err = new SecurityReviewError('test', 'MISSING_API_KEY');
    expect(err.code).toBe('MISSING_API_KEY');
  });

  it('has the correct message', () => {
    const err = new SecurityReviewError('api key required', 'MISSING_API_KEY');
    expect(err.message).toContain('api key required');
  });

  it('accepts optional context', () => {
    const err = new SecurityReviewError('msg', 'SOME_CODE', { status: 404 });
    expect(err.context).toEqual({ status: 404 });
  });

  it('works without context', () => {
    const err = new SecurityReviewError('msg', 'CODE');
    expect(err.context).toBeUndefined();
  });

  it('name is SecurityReviewError', () => {
    const err = new SecurityReviewError('msg', 'CODE');
    expect(err.name).toBe('SecurityReviewError');
  });
});

describe('constants', () => {
  it('TRIAGE_MODEL is claude-haiku-4-5', () => {
    expect(TRIAGE_MODEL).toBe('claude-haiku-4-5');
  });

  it('REVIEW_MODEL is claude-sonnet-4-6', () => {
    expect(REVIEW_MODEL).toBe('claude-sonnet-4-6');
  });

  it('MAX_DIFF_TOKENS is 50000', () => {
    expect(MAX_DIFF_TOKENS).toBe(50000);
  });

  it('TRIAGE_MAX_TOKENS is 256', () => {
    expect(TRIAGE_MAX_TOKENS).toBe(256);
  });

  it('REVIEW_MAX_TOKENS is 4096', () => {
    expect(REVIEW_MAX_TOKENS).toBe(4096);
  });

  it('RETRY_DELAY_MS is 5000', () => {
    expect(RETRY_DELAY_MS).toBe(5000);
  });
});
