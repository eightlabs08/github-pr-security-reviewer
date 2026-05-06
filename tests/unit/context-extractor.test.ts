jest.mock('@actions/github', () => ({
  context: {
    payload: {},
    repo: { owner: 'test-owner', repo: 'test-repo' },
  },
}));

import * as github from '@actions/github';
import { extractPrContext } from '../../src/github/context-extractor';

const mockContext = github.context as {
  payload: Record<string, unknown>;
  repo: { owner: string; repo: string };
};

function setPayload(action: string, pr?: unknown): void {
  mockContext.payload = { action, pull_request: pr };
}

describe('extractPrContext()', () => {
  beforeEach(() => {
    process.env['GITHUB_RUN_ID'] = 'run-123';
  });

  it('extracts PR context for "opened" event', () => {
    setPayload('opened', { number: 42, head: { sha: 'abc123' } });
    const ctx = extractPrContext();
    expect(ctx.prNumber).toBe(42);
    expect(ctx.headSha).toBe('abc123');
    expect(ctx.owner).toBe('test-owner');
    expect(ctx.repo).toBe('test-repo');
    expect(ctx.eventAction).toBe('opened');
  });

  it('extracts PR context for "synchronize" event', () => {
    setPayload('synchronize', { number: 7, head: { sha: 'def456' } });
    const ctx = extractPrContext();
    expect(ctx.eventAction).toBe('synchronize');
  });

  it('extracts PR context for "reopened" event', () => {
    setPayload('reopened', { number: 1, head: { sha: 'ghi789' } });
    const ctx = extractPrContext();
    expect(ctx.eventAction).toBe('reopened');
  });

  it('throws UNSUPPORTED_EVENT_TYPE for "closed" event', () => {
    setPayload('closed', { number: 1, head: { sha: 'abc' } });
    expect(() => extractPrContext()).toThrow(
      expect.objectContaining({ code: 'UNSUPPORTED_EVENT_TYPE' }),
    );
  });

  it('throws UNSUPPORTED_EVENT_TYPE for unknown event', () => {
    setPayload('labeled', { number: 1, head: { sha: 'abc' } });
    expect(() => extractPrContext()).toThrow(
      expect.objectContaining({ code: 'UNSUPPORTED_EVENT_TYPE' }),
    );
  });

  it('throws INVALID_PAYLOAD when pull_request is missing', () => {
    mockContext.payload = { action: 'opened' };
    expect(() => extractPrContext()).toThrow(expect.objectContaining({ code: 'INVALID_PAYLOAD' }));
  });

  it('handles missing action in payload (defaults to empty string → unsupported)', () => {
    mockContext.payload = { pull_request: { number: 1, head: { sha: 'x' } } };
    expect(() => extractPrContext()).toThrow(
      expect.objectContaining({ code: 'UNSUPPORTED_EVENT_TYPE' }),
    );
  });

  it('handles missing GITHUB_RUN_ID env var', () => {
    delete process.env['GITHUB_RUN_ID'];
    setPayload('opened', { number: 1, head: { sha: 'sha1' } });
    const ctx = extractPrContext();
    expect(ctx.deliveryId).toContain('sha1');
  });

  it('produces a deliveryId string', () => {
    setPayload('opened', { number: 1, head: { sha: 'sha1' } });
    const ctx = extractPrContext();
    expect(typeof ctx.deliveryId).toBe('string');
    expect(ctx.deliveryId.length).toBeGreaterThan(0);
  });
});
