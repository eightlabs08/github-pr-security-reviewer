import type { ReviewFinding, Severity } from '../types/review-result.types';

const SEVERITY_RANK: Record<Severity, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export function filterBySeverity(
  findings: readonly ReviewFinding[],
  threshold: Severity,
): ReviewFinding[] {
  // eslint-disable-next-line security/detect-object-injection
  const minRank = SEVERITY_RANK[threshold];
  return findings.filter((f) => SEVERITY_RANK[f.severity] >= minRank);
}

export function deduplicateFindings(findings: readonly ReviewFinding[]): ReviewFinding[] {
  const seen = new Set<string>();
  return findings.filter((f) => {
    const key = `${f.file}:${f.title}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
