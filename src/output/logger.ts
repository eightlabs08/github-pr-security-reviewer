import * as core from '@actions/core';

export interface LogMeta {
  event: string;
  prNumber: number;
  filesReviewed: number;
  model: string;
  findings: { critical: number; high: number; medium: number; low: number };
  threshold: string;
  durationMs: number;
}

export function logOutcome(
  outcome: 'reviewed' | 'skipped' | 'errored',
  meta: LogMeta,
): void {
  const durationSec = (meta.durationMs / 1000).toFixed(1);
  core.info(
    `[security-review] event=${meta.event} pr=${meta.prNumber} files=${meta.filesReviewed}` +
      ` model=${meta.model} findings=${JSON.stringify(meta.findings)}` +
      ` threshold=${meta.threshold} duration=${durationSec}s outcome=${outcome}`,
  );
}

export function logSkip(reason: string, meta: Partial<LogMeta>): void {
  const prPart = meta.prNumber != null ? ` pr=${meta.prNumber}` : '';
  core.info(`[security-review]${prPart} reason=${reason} outcome=skipped`);
}

export function logError(code: string): void {
  core.warning(`[security-review] outcome=errored error_code=${code}`);
}
