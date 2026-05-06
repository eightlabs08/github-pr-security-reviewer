import type Anthropic from '@anthropic-ai/sdk';
import type { ProcessedDiff } from '../types/diff.types';
import type { TriageResult } from '../types/triage-result.types';
import { SecurityReviewError } from '../types/errors.types';
import { TRIAGE_MODEL, TRIAGE_MAX_TOKENS } from '../config/constants';
import { SYSTEM_PROMPT, buildTriagePrompt } from '../config/prompts';
import { withRetry } from '../utils/retry';

export async function triageDiff(
  processedDiff: ProcessedDiff,
  anthropic: Anthropic,
): Promise<TriageResult> {
  const userPrompt = buildTriagePrompt(processedDiff);

  let responseText: string;
  try {
    const response = await withRetry(() =>
      anthropic.messages.create({
        model: TRIAGE_MODEL,
        max_tokens: TRIAGE_MAX_TOKENS,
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
    responseText = block.type === 'text' ? block.text : '';
  } catch (err: unknown) {
    if (err instanceof SecurityReviewError) throw err;
    throw new SecurityReviewError('Triage API call failed', 'TRIAGE_API_ERROR', {
      cause: String(err),
    });
  }

  try {
    const parsed = JSON.parse(responseText) as TriageResult;
    return {
      securityRelevant: Boolean(parsed.securityRelevant),
      confidence: parsed.confidence ?? 'low',
      reason: parsed.reason ?? '',
    };
  } catch {
    throw new SecurityReviewError(
      'Failed to parse triage response as JSON',
      'TRIAGE_PARSE_FAILED',
      { raw: responseText },
    );
  }
}
