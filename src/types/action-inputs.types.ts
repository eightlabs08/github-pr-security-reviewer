import type { Severity } from './review-result.types';

export interface ActionInputs {
  readonly anthropicApiKey: string;
  readonly severityThreshold: Severity;
  readonly maxTokensPerReview: number;
  readonly failOnFindings: boolean;
}
