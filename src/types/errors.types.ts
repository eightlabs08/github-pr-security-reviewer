export class SecurityReviewError extends Error {
  readonly code: string;
  readonly context?: Record<string, unknown>;

  constructor(message: string, code: string, context?: Record<string, unknown>) {
    super(message);
    this.name = 'SecurityReviewError';
    this.code = code;
    this.context = context;
    // Restore prototype chain (required for extending built-ins in TypeScript)
    Object.setPrototypeOf(this, SecurityReviewError.prototype);
  }
}
