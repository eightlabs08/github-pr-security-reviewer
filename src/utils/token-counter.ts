/**
 * Rough character-to-token estimate: 4 characters ≈ 1 token (GPT-4 / Claude heuristic).
 * Used for diff truncation budgeting — not for billing calculations.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
