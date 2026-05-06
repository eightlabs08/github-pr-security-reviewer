import { formatFindingsComment, formatNoFindingsComment } from '../../src/output/comment-formatter';
import type { ReviewResult } from '../../src/types/review-result.types';

function makeResult(overrides: Partial<ReviewResult> = {}): ReviewResult {
  return {
    findings: [],
    filesReviewed: 3,
    model: 'claude-sonnet-4-6',
    durationMs: 2500,
    truncated: false,
    ...overrides,
  };
}

const CRITICAL_FINDING = {
  severity: 'CRITICAL' as const,
  title: 'SQL Injection',
  file: 'db.ts',
  line: 42,
  description: 'Unsanitized input passed to query.',
  remediation: 'Use parameterized queries.',
};

const HIGH_FINDING = {
  severity: 'HIGH' as const,
  title: 'Missing Auth',
  file: 'api.ts',
  description: 'No auth check on endpoint.',
  remediation: 'Add auth middleware.',
};

const LOW_FINDING = {
  severity: 'LOW' as const,
  title: 'Missing Header',
  file: 'app.ts',
  description: 'X-Frame-Options not set.',
  remediation: 'Add X-Frame-Options header.',
};

describe('formatFindingsComment()', () => {
  it('starts with ## Security Review', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING] });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toMatch(/^## Security Review/);
  });

  it('includes model and duration in metadata line', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING], durationMs: 3000 });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('claude-sonnet-4-6');
    expect(comment).toContain('3.0s');
  });

  it('includes filesReviewed in metadata line', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING], filesReviewed: 7 });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('7 files');
  });

  it('renders finding as ### SEVERITY — title', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING] });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('### CRITICAL — SQL Injection');
  });

  it('renders file reference with line number', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING] });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('**File:** `db.ts` (line 42)');
  });

  it('renders file reference without line when line is undefined', () => {
    const result = makeResult({ findings: [HIGH_FINDING] });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('**File:** `api.ts`');
    expect(comment).not.toContain('(line');
  });

  it('orders findings CRITICAL before HIGH', () => {
    const result = makeResult({ findings: [HIGH_FINDING, CRITICAL_FINDING] });
    const comment = formatFindingsComment(result, 'HIGH');
    const criticalPos = comment.indexOf('### CRITICAL');
    const highPos = comment.indexOf('### HIGH');
    expect(criticalPos).toBeLessThan(highPos);
  });

  it('includes footer with threshold text for HIGH threshold', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING] });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('No MEDIUM or LOW findings shown (threshold: HIGH)');
  });

  it('includes footer with threshold text for CRITICAL threshold', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING] });
    const comment = formatFindingsComment(result, 'CRITICAL');
    expect(comment).toContain('No HIGH, MEDIUM or LOW findings shown (threshold: CRITICAL)');
  });

  it('does not include hidden-findings footer for LOW threshold', () => {
    const result = makeResult({ findings: [LOW_FINDING] });
    const comment = formatFindingsComment(result, 'LOW');
    expect(comment).not.toContain('No');
  });

  it('ends with powered by Claude line', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING] });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('*Security review powered by Claude.*');
  });

  it('includes truncation note when truncated=true', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING], truncated: true });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('truncated');
    expect(comment).toContain('highest-priority files');
  });

  it('does not include truncation note when truncated=false', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING], truncated: false });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).not.toContain('truncated');
  });

  it('includes description and remediation for each finding', () => {
    const result = makeResult({ findings: [CRITICAL_FINDING] });
    const comment = formatFindingsComment(result, 'HIGH');
    expect(comment).toContain('Unsanitized input passed to query.');
    expect(comment).toContain('**Remediation:** Use parameterized queries.');
  });

  it('does not mutate the findings array', () => {
    const findings = [HIGH_FINDING, CRITICAL_FINDING];
    const result = makeResult({ findings });
    formatFindingsComment(result, 'HIGH');
    expect(result.findings[0].severity).toBe('HIGH');
  });
});

describe('formatNoFindingsComment()', () => {
  it('starts with ## Security Review', () => {
    const result = makeResult();
    const comment = formatNoFindingsComment(result);
    expect(comment).toMatch(/^## Security Review/);
  });

  it('contains no findings message', () => {
    const result = makeResult();
    const comment = formatNoFindingsComment(result);
    expect(comment).toContain('No CRITICAL or HIGH severity findings detected in this diff.');
  });

  it('contains footer with filesReviewed, model, duration', () => {
    const result = makeResult({ filesReviewed: 5, durationMs: 1500 });
    const comment = formatNoFindingsComment(result);
    expect(comment).toContain('5 files reviewed');
    expect(comment).toContain('claude-sonnet-4-6');
    expect(comment).toContain('1.5s');
  });
});
