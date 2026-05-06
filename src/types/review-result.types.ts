export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface ReviewFinding {
  readonly severity: Severity;
  readonly title: string;
  readonly file: string;
  readonly line?: number;
  readonly description: string;
  readonly remediation: string;
}

export interface ReviewResult {
  readonly findings: readonly ReviewFinding[];
  readonly filesReviewed: number;
  readonly model: string;
  readonly durationMs: number;
  readonly truncated: boolean;
}
