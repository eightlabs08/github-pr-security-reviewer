import { filterBySeverity, deduplicateFindings } from '../../src/analysis/findings-filter';
import type { ReviewFinding } from '../../src/types/review-result.types';

function makefinding(severity: ReviewFinding['severity'], title = 'Test', file = 'src/a.ts'): ReviewFinding {
  return { severity, title, file, description: 'desc', remediation: 'fix' };
}

const ALL_FINDINGS: ReviewFinding[] = [
  makefinding('CRITICAL', 'SQLi', 'db.ts'),
  makefinding('HIGH', 'Auth bypass', 'auth.ts'),
  makefinding('MEDIUM', 'CSRF', 'form.ts'),
  makefinding('LOW', 'Header missing', 'app.ts'),
];

describe('filterBySeverity()', () => {
  it('HIGH threshold returns CRITICAL and HIGH only', () => {
    const result = filterBySeverity(ALL_FINDINGS, 'HIGH');
    expect(result).toHaveLength(2);
    expect(result.map((f) => f.severity)).toEqual(expect.arrayContaining(['CRITICAL', 'HIGH']));
  });

  it('CRITICAL threshold returns CRITICAL only', () => {
    const result = filterBySeverity(ALL_FINDINGS, 'CRITICAL');
    expect(result).toHaveLength(1);
    expect(result[0].severity).toBe('CRITICAL');
  });

  it('MEDIUM threshold returns CRITICAL, HIGH, MEDIUM', () => {
    const result = filterBySeverity(ALL_FINDINGS, 'MEDIUM');
    expect(result).toHaveLength(3);
  });

  it('LOW threshold returns all findings', () => {
    const result = filterBySeverity(ALL_FINDINGS, 'LOW');
    expect(result).toHaveLength(4);
  });

  it('returns empty array when no findings meet threshold', () => {
    const result = filterBySeverity([makefinding('LOW')], 'CRITICAL');
    expect(result).toHaveLength(0);
  });

  it('does not mutate the input array', () => {
    const input = [...ALL_FINDINGS];
    filterBySeverity(input, 'HIGH');
    expect(input).toHaveLength(4);
  });

  it('returns new array (not same reference)', () => {
    const input = [...ALL_FINDINGS];
    const result = filterBySeverity(input, 'LOW');
    expect(result).not.toBe(input);
  });
});

describe('deduplicateFindings()', () => {
  it('removes duplicate file+title combinations', () => {
    const dup = [
      makefinding('CRITICAL', 'SQLi', 'db.ts'),
      makefinding('HIGH', 'SQLi', 'db.ts'), // same file+title, different severity
      makefinding('MEDIUM', 'Other', 'db.ts'),
    ];
    const result = deduplicateFindings(dup);
    expect(result).toHaveLength(2);
    expect(result[0].title).toBe('SQLi');
    expect(result[0].severity).toBe('CRITICAL'); // first occurrence kept
  });

  it('keeps unique findings', () => {
    const result = deduplicateFindings(ALL_FINDINGS);
    expect(result).toHaveLength(4);
  });

  it('returns empty array for empty input', () => {
    expect(deduplicateFindings([])).toEqual([]);
  });

  it('does not mutate the input array', () => {
    const input = [...ALL_FINDINGS];
    deduplicateFindings(input);
    expect(input).toHaveLength(4);
  });

  it('keeps first occurrence of duplicate', () => {
    const findings = [
      makefinding('HIGH', 'XSS', 'form.ts'),
      makefinding('LOW', 'XSS', 'form.ts'),
    ];
    const result = deduplicateFindings(findings);
    expect(result).toHaveLength(1);
    expect(result[0].severity).toBe('HIGH');
  });
});
