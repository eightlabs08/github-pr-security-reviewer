import * as core from '@actions/core';
import * as github from '@actions/github';
import Anthropic from '@anthropic-ai/sdk';
import { parseInputs } from './config/input-parser';
import { extractPrContext } from './github/context-extractor';
import { fetchDiff } from './github/diff-fetcher';
import { postComment } from './github/comment-poster';
import { processDiff } from './diff/diff-processor';
import { triageDiff } from './analysis/haiku-triage';
import { reviewDiff } from './analysis/sonnet-reviewer';
import { filterBySeverity, deduplicateFindings } from './analysis/findings-filter';
import { formatFindingsComment, formatNoFindingsComment } from './output/comment-formatter';
import { logOutcome, logSkip, logError } from './output/logger';
import { SecurityReviewError } from './types/errors.types';
import type { ReviewFinding } from './types/review-result.types';

// In-memory deduplication store — per-process, cleared on each Action runner restart
const processedDeliveryIds = new Set<string>();

function countBySeverity(findings: readonly ReviewFinding[]): {
  critical: number;
  high: number;
  medium: number;
  low: number;
} {
  return {
    critical: findings.filter((f) => f.severity === 'CRITICAL').length,
    high: findings.filter((f) => f.severity === 'HIGH').length,
    medium: findings.filter((f) => f.severity === 'MEDIUM').length,
    low: findings.filter((f) => f.severity === 'LOW').length,
  };
}

export async function run(): Promise<void> {
  try {
    core.info('[security-review] action=start');

    // Validate inputs — throws on missing ANTHROPIC_API_KEY (only hard exit)
    const inputs = parseInputs();

    // Extract PR context and check event type
    let prCtx;
    try {
      prCtx = extractPrContext();
    } catch (err) {
      if (err instanceof SecurityReviewError && err.code === 'UNSUPPORTED_EVENT_TYPE') {
        logSkip('unsupported_event_type', {});
        return;
      }
      throw err;
    }

    // Deduplicate delivery IDs
    if (processedDeliveryIds.has(prCtx.deliveryId)) {
      logSkip('duplicate_delivery', { prNumber: prCtx.prNumber });
      return;
    }
    processedDeliveryIds.add(prCtx.deliveryId);

    // Initialize API clients
    const anthropic = new Anthropic({ apiKey: inputs.anthropicApiKey });
    const octokit = github.getOctokit(inputs.anthropicApiKey);

    // Fetch and process the diff
    const diffFiles = await fetchDiff(prCtx.owner, prCtx.repo, prCtx.prNumber, octokit as never);
    const processedDiff = processDiff(diffFiles, inputs.maxTokensPerReview);

    // Skip if no reviewable files
    if (processedDiff.includedFiles === 0) {
      logSkip('no_files_changed', { prNumber: prCtx.prNumber });
      return;
    }

    const durationStartMs = Date.now();

    // Triage: determine if diff is security-relevant
    const triage = await triageDiff(processedDiff, anthropic);

    if (!triage.securityRelevant) {
      const noFindingsResult = {
        findings: [] as ReviewFinding[],
        filesReviewed: processedDiff.includedFiles,
        model: 'claude-haiku-4-5',
        durationMs: Date.now() - durationStartMs,
        truncated: processedDiff.truncated,
      };
      await postComment(
        prCtx.prNumber,
        formatNoFindingsComment(noFindingsResult),
        octokit as never,
      );
      logOutcome('skipped', {
        event: prCtx.eventAction,
        prNumber: prCtx.prNumber,
        filesReviewed: processedDiff.includedFiles,
        model: noFindingsResult.model,
        findings: countBySeverity([]),
        threshold: inputs.severityThreshold,
        durationMs: noFindingsResult.durationMs,
      });
      return;
    }

    // Full security review
    const reviewResult = await reviewDiff(processedDiff, anthropic, durationStartMs);
    const filtered = filterBySeverity(
      deduplicateFindings(reviewResult.findings),
      inputs.severityThreshold,
    );

    const finalResult = { ...reviewResult, findings: filtered };
    const commentBody =
      filtered.length > 0
        ? formatFindingsComment(finalResult, inputs.severityThreshold)
        : formatNoFindingsComment(finalResult);

    await postComment(prCtx.prNumber, commentBody, octokit as never);

    logOutcome('reviewed', {
      event: prCtx.eventAction,
      prNumber: prCtx.prNumber,
      filesReviewed: reviewResult.filesReviewed,
      model: reviewResult.model,
      findings: countBySeverity(filtered),
      threshold: inputs.severityThreshold,
      durationMs: reviewResult.durationMs,
    });

    if (inputs.failOnFindings && filtered.length > 0) {
      core.setFailed(`Security review found ${filtered.length} finding(s) above threshold.`);
    }
  } catch (error: unknown) {
    if (error instanceof SecurityReviewError && error.code === 'MISSING_API_KEY') {
      core.setFailed(error.message);
      return;
    }
    const code = error instanceof SecurityReviewError ? error.code : 'UNKNOWN';
    logError(code);
  }
}

void run();
