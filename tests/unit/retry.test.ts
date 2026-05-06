jest.mock('../../src/utils/sleep', () => ({ sleep: jest.fn().mockResolvedValue(undefined) }));

import { withRetry } from '../../src/utils/retry';
import { sleep } from '../../src/utils/sleep';

const mockSleep = sleep as jest.MockedFunction<typeof sleep>;

function transientError(status: number): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

describe('withRetry()', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns result when fn succeeds on first attempt', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    const result = await withRetry(fn);
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(mockSleep).not.toHaveBeenCalled();
  });

  it('retries on 429 and succeeds on second attempt', async () => {
    const fn = jest.fn()
      .mockRejectedValueOnce(transientError(429))
      .mockResolvedValueOnce('retried');
    const result = await withRetry(fn);
    expect(result).toBe('retried');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(mockSleep).toHaveBeenCalledTimes(1);
  });

  it('retries on 503 and succeeds on second attempt', async () => {
    const fn = jest.fn()
      .mockRejectedValueOnce(transientError(503))
      .mockResolvedValueOnce('ok');
    await withRetry(fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('retries on 502 and succeeds on second attempt', async () => {
    const fn = jest.fn()
      .mockRejectedValueOnce(transientError(502))
      .mockResolvedValueOnce('ok');
    await withRetry(fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('re-throws after both attempts fail', async () => {
    const err = transientError(429);
    const fn = jest.fn().mockRejectedValue(err);
    await expect(withRetry(fn)).rejects.toBe(err);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('does NOT retry on non-transient error (404)', async () => {
    const err404 = transientError(404);
    const fn = jest.fn().mockRejectedValue(err404);
    await expect(withRetry(fn)).rejects.toBe(err404);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(mockSleep).not.toHaveBeenCalled();
  });

  it('does NOT retry on non-transient error (400)', async () => {
    const fn = jest.fn().mockRejectedValue(transientError(400));
    await expect(withRetry(fn)).rejects.toBeDefined();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does NOT retry on error with no status field', async () => {
    const fn = jest.fn().mockRejectedValue(new Error('Network failure'));
    await expect(withRetry(fn)).rejects.toBeDefined();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('sleep is called with RETRY_DELAY_MS between attempts', async () => {
    const fn = jest.fn()
      .mockRejectedValueOnce(transientError(429))
      .mockResolvedValueOnce('ok');
    await withRetry(fn);
    expect(mockSleep).toHaveBeenCalledWith(5000);
  });
});
