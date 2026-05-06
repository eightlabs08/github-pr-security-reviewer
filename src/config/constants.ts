export const TRIAGE_MODEL = 'claude-haiku-4-5';
export const REVIEW_MODEL = 'claude-sonnet-4-6';

export const MAX_DIFF_TOKENS = 50000;
export const TRIAGE_MAX_TOKENS = 256;
export const REVIEW_MAX_TOKENS = 4096;

export const RETRY_DELAY_MS = 5000;

export const SUPPORTED_EVENT_ACTIONS = ['opened', 'synchronize', 'reopened'] as const;
