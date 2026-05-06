import * as github from '@actions/github';
import { SecurityReviewError } from '../types/errors.types';
import { SUPPORTED_EVENT_ACTIONS } from '../config/constants';

export interface PrContext {
  readonly prNumber: number;
  readonly headSha: string;
  readonly owner: string;
  readonly repo: string;
  readonly eventAction: string;
  readonly deliveryId: string;
}

export function extractPrContext(): PrContext {
  const { context } = github;
  const eventAction = context.payload.action ?? '';

  if (!(SUPPORTED_EVENT_ACTIONS as readonly string[]).includes(eventAction)) {
    throw new SecurityReviewError(
      `Unsupported event action: ${eventAction}`,
      'UNSUPPORTED_EVENT_TYPE',
      { action: eventAction },
    );
  }

  const pr = context.payload.pull_request;
  if (!pr) {
    throw new SecurityReviewError(
      'github.context.payload.pull_request is missing',
      'INVALID_PAYLOAD',
    );
  }

  const prNumber = pr.number;
  // pr.head is typed as Record<string, any> in @actions/github, so we need the assertion
  // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
  const headSha = (pr.head as { sha: string }).sha;
  const { owner, repo } = context.repo;

  // X-GitHub-Delivery header is available via GITHUB_RUN_ID + SHA as a proxy in Actions;
  // the canonical delivery ID comes from the webhook payload or environment
  const deliveryId = (process.env['GITHUB_RUN_ID'] ?? '') + '-' + headSha + '-' + eventAction;

  return { prNumber, headSha, owner, repo, eventAction, deliveryId };
}
