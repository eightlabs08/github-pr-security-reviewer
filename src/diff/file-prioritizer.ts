// Patterns returning score 0 — excluded from analysis
const EXCLUDED_PATTERNS: RegExp[] = [
  /package-lock\.json$/,
  /yarn\.lock$/,
  /Gemfile\.lock$/,
  /pnpm-lock\.yaml$/,
  /\.lock$/,
  /\.min\.js$/,
  /\.min\.css$/,
  /\.(generated|auto-generated)\./,
  /^dist\//,
  /^build\//,
  /^\.next\//,
  /^out\//,
  /^coverage\//,
];

// High-priority patterns: auth/crypto = 90, config/secrets = 70, network = 60
const HIGH_PRIORITY: Array<{ pattern: RegExp; score: number }> = [
  { pattern: /auth|login|logout|token|credential|password|session|oauth|jwt|saml/i, score: 90 },
  { pattern: /crypto|cipher|encrypt|decrypt|hash|sign|hmac|tls|ssl|cert/i, score: 90 },
  { pattern: /config|\.env|secret|key(?!board)|apikey|api_key/i, score: 70 },
  { pattern: /http|api|route|endpoint|webhook|proxy|middleware|request|response/i, score: 60 },
  { pattern: /sql|query|database|db|migration|schema/i, score: 65 },
  { pattern: /upload|file.*write|fs\.|path\.join|exec|spawn|eval/i, score: 65 },
];

export function scoreFile(filename: string): number {
  // Excluded files get score 0
  for (const pattern of EXCLUDED_PATTERNS) {
    if (pattern.test(filename)) return 0;
  }

  // High-priority matches — return the highest matching score
  let maxScore = 0;
  for (const { pattern, score } of HIGH_PRIORITY) {
    if (pattern.test(filename) && score > maxScore) {
      maxScore = score;
    }
  }

  // Return matched high-priority score or a base score for generic source files
  return maxScore > 0 ? maxScore : 20;
}
