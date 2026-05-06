import type { ReviewResult, Severity } from '../types/review-result.types';

const SEVERITY_ORDER: Record<Severity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const HIDDEN_BELOW: Record<Severity, string> = {
  CRITICAL: 'HIGH, MEDIUM or LOW',
  HIGH: 'MEDIUM or LOW',
  MEDIUM: 'LOW',
  LOW: '',
};

export function formatFindingsComment(result: ReviewResult, threshold: Severity): string {
  const sorted = [...result.findings].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );

  const durationSec = (result.durationMs / 1000).toFixed(1);
  const lines: string[] = [];

  lines.push('## Security Review');
  lines.push('');
  lines.push(
    `**Reviewed:** ${result.filesReviewed} files | **Model:** ${result.model} | **Duration:** ${durationSec}s`,
  );
  lines.push('');

  if (result.truncated) {
    lines.push(
      '> **Note:** This diff was truncated due to size. The highest-priority files (auth, crypto, network, config) were analyzed first.',
    );
    lines.push('');
  }

  for (const finding of sorted) {
    lines.push(`### ${finding.severity} — ${finding.title}`);
    lines.push('');
    const fileLine =
      finding.line != null
        ? `**File:** \`${finding.file}\` (line ${finding.line})`
        : `**File:** \`${finding.file}\``;
    lines.push(fileLine);
    lines.push('');
    lines.push(finding.description);
    lines.push('');
    lines.push(`**Remediation:** ${finding.remediation}`);
    lines.push('');
  }

  // eslint-disable-next-line security/detect-object-injection
  const hiddenLabel = HIDDEN_BELOW[threshold];
  if (hiddenLabel) {
    lines.push(
      `*No ${hiddenLabel} findings shown (threshold: ${threshold}). To adjust, set \`severity_threshold: MEDIUM\` in workflow.*`,
    );
    lines.push('');
  }

  lines.push('*Security review powered by Claude.*');

  return lines.join('\n');
}

export function formatNoFindingsComment(result: ReviewResult): string {
  const durationSec = (result.durationMs / 1000).toFixed(1);
  const lines: string[] = [];

  lines.push('## Security Review');
  lines.push('');
  lines.push('No CRITICAL or HIGH severity findings detected in this diff.');
  lines.push('');
  lines.push(`*${result.filesReviewed} files reviewed | ${result.model} | ${durationSec}s*`);

  return lines.join('\n');
}
