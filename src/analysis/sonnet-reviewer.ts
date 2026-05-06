import type Anthropic from '@anthropic-ai/sdk';
import type { ProcessedDiff } from '../types/diff.types';
import type { ReviewFinding, ReviewResult, Severity } from '../types/review-result.types';
import { SecurityReviewError } from '../types/errors.types';
import { REVIEW_MODEL, REVIEW_MAX_TOKENS } from '../config/constants';
import { SYSTEM_PROMPT, buildReviewPrompt } from '../config/prompts';
import { withRetry } from '../utils/retry';

const VALID_SEVERITIES = new Set<Severity>(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);

function isValidSeverity(s: unknown): s is Severity {
  return typeof s === 'string' && VALID_SEVERITIES.has(s as Severity);
}

export async function reviewDiff(
  processedDiff: ProcessedDiff,
  anthropic: Anthropic,
  durationStartMs: number,
): Promise<ReviewResult> {
  const userPrompt = buildReviewPrompt(processedDiff);

  let responseText: string;
  try {
    const response = await withRetry(() =>
      anthropic.messages.create({
        model: REVIEW_MODEL,
        max_tokens: REVIEW_MAX_TOKENS,
        system: [
          {
            type: 'text',
            text: SYSTEM_PROMPT,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
            cache_control: { type: 'ephemeral' } as any,
          },
        ],
        messages: [{ role: 'user', content: userPrompt }],
      }),
    );

    const block = response.content[0];
    responseText = block.type === 'text' ? block.text : '[]';
  } catch (err: unknown) {
    if (err instanceof SecurityReviewError) throw err;
    throw new SecurityReviewError('Review API call failed', 'REVIEW_API_ERROR', {
      cause: String(err),
    });
  }

  let rawFindings: unknown[];
  try {
    rawFindings = JSON.parse(responseText) as unknown[];
    if (!Array.isArray(rawFindings)) rawFindings = [];
  } catch {
    throw new SecurityReviewError(
      'Failed to parse review response as JSON',
      'REVIEW_PARSE_FAILED',
      { raw: responseText },
    );
  }

  // Filter to valid findings with valid severity — fail-safe discard of invalid entries
  const findings: ReviewFinding[] = rawFindings
    .filter(
      (f): f is Record<string, unknown> =>
        typeof f === 'object' &&
        f !== null &&
        isValidSeverity((f as Record<string, unknown>)['severity']),
    )
    .map((f) => ({
      severity: f['severity'] as Severity,
      title: String(f['title'] ?? ''),
      file: String(f['file'] ?? ''),
      line: typeof f['line'] === 'number' ? f['line'] : undefined,
      description: String(f['description'] ?? ''),
      remediation: String(f['remediation'] ?? ''),
    }));

  return {
    findings,
    filesReviewed: processedDiff.includedFiles,
    model: REVIEW_MODEL,
    durationMs: Date.now() - durationStartMs,
    truncated: processedDiff.truncated,
  };
}
