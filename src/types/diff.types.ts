export interface DiffFile {
  readonly filename: string;
  readonly status: 'added' | 'removed' | 'modified' | 'renamed' | 'copied' | 'changed' | 'unchanged';
  readonly additions: number;
  readonly deletions: number;
  readonly patch?: string;
}

export interface ProcessedDiff {
  readonly files: readonly DiffFile[];
  readonly xmlWrapped: string;
  readonly truncated: boolean;
  readonly totalFiles: number;
  readonly includedFiles: number;
}
