export interface TriageResult {
  readonly securityRelevant: boolean;
  readonly confidence: 'high' | 'medium' | 'low';
  readonly reason: string;
}
