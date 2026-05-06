import { sleep } from './sleep';
import { RETRY_DELAY_MS } from '../config/constants';

const TRANSIENT_STATUS_CODES = new Set([429, 502, 503]);

function isTransientError(error: unknown): boolean {
  const status = (error as { status?: number }).status;
  return status !== undefined && TRANSIENT_STATUS_CODES.has(status);
}

export async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;

      if (!isTransientError(err)) {
        throw err;
      }

      if (attempt < maxAttempts) {
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  throw lastError;
}
