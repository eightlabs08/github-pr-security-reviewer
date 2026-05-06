import * as core from '@actions/core';
import { z } from 'zod';
import type { ActionInputs } from '../types/action-inputs.types';
import { SecurityReviewError } from '../types/errors.types';

const ActionInputsSchema = z.object({
  anthropicApiKey: z.string().min(1, 'ANTHROPIC_API_KEY is required'),
  severityThreshold: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  maxTokensPerReview: z.number().int().min(1000).max(100000),
  failOnFindings: z.boolean(),
});

export function parseInputs(): ActionInputs {
  const anthropicApiKey = core.getInput('anthropic_api_key');

  if (!anthropicApiKey) {
    throw new SecurityReviewError(
      'ANTHROPIC_API_KEY is required. Add it to your repository secrets.',
      'MISSING_API_KEY',
    );
  }

  const severityThresholdRaw = core.getInput('severity_threshold') || 'HIGH';
  const maxTokensRaw = core.getInput('max_tokens_per_review') || '50000';
  const failOnFindingsRaw = core.getInput('fail_on_findings') || 'false';

  const parsed = ActionInputsSchema.safeParse({
    anthropicApiKey,
    severityThreshold: severityThresholdRaw,
    maxTokensPerReview: parseInt(maxTokensRaw, 10),
    failOnFindings: failOnFindingsRaw === 'true',
  });

  if (!parsed.success) {
    const message = parsed.error.issues.map((i) => i.message).join('; ');
    throw new SecurityReviewError(
      `Invalid action inputs: ${message}`,
      'INVALID_INPUT',
      { issues: parsed.error.issues },
    );
  }

  return parsed.data;
}
