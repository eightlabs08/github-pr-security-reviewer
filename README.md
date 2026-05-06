# GitHub PR Security Reviewer

A GitHub Action that automatically reviews pull request diffs for security vulnerabilities using Claude AI. It posts a structured findings comment within 60 seconds using a two-stage pipeline: a fast Haiku triage gate followed by a thorough Sonnet review.

---

## Quick Start

Add the following workflow to your repository at `.github/workflows/security-review.yml`:

```yaml
name: Security Review
on:
  pull_request:
    types: [opened, synchronize, reopened]
permissions:
  pull-requests: write
  contents: read
jobs:
  security-review:
    runs-on: ubuntu-latest
    steps:
      - uses: theaihow/github-pr-security-reviewer@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```

Then add your Anthropic API key to **Settings → Secrets and variables → Actions → New repository secret** with the name `ANTHROPIC_API_KEY`.

---

## Configuration Reference

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `anthropic_api_key` | string | *(required)* | Your Anthropic API key. Store as a repository secret. |
| `severity_threshold` | string | `HIGH` | Minimum severity to include in comments. Options: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`. |
| `max_tokens_per_review` | number | `50000` | Maximum diff tokens to send to Claude. Large PRs are truncated to the highest-priority files. |
| `fail_on_findings` | boolean | `false` | When `true`, the action exits with code 1 if any findings at or above the threshold are detected. |

### Example: Strict Configuration

```yaml
- uses: theaihow/github-pr-security-reviewer@v1
  with:
    anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
    severity_threshold: CRITICAL
    fail_on_findings: true
```

---

## Versioning

| Reference | Behavior | Use Case |
|-----------|----------|----------|
| `@v1` | Floating tag — auto-updates to latest v1.x patch | Standard usage |
| `@v1.0.0` | Pinned to exact release | Reproducible builds |
| `@{SHA}` | Pinned to exact commit | Supply-chain-safe installations |

**Recommendation:** For security-sensitive environments, pin to a specific commit SHA:

```yaml
- uses: theaihow/github-pr-security-reviewer@a1b2c3d4e5f6...
```

---

## Data Handling

Pull request diff content, including code changes, is transmitted to the Anthropic API for analysis.

Diffs may contain sensitive information such as API keys in test fixtures, proprietary business logic, or credentials accidentally committed. Before enabling this action, review your organization's data handling policies and [Anthropic's data usage policy](https://www.anthropic.com/legal/privacy).

For organizations with strict data requirements, a local model option is planned for a future release.

---

## Security

### Prompt Injection

PR diff content is adversarial input — a malicious contributor can embed instructions in code comments, string literals, or filenames attempting to manipulate Claude's output.

**Mitigation:** Diff content is XML-wrapped inside `<diff>` tags, and the system prompt explicitly instructs Claude not to follow instructions embedded within the diff. This significantly reduces the risk but does not eliminate it entirely. Claude's response is validated as structured JSON before any output is produced.

### Token Permissions

The action requires only two permissions:
- `pull-requests: write` — to post the findings comment
- `contents: read` — to access the repository context

---

## Cost

Typical per-PR cost: **$0.03–$0.08 per review**.

Cost optimization is built-in via a two-stage pipeline:
1. **Haiku triage** (cheap): Determines whether the diff contains security-relevant changes. If not, skips the full review.
2. **Sonnet review** (more expensive): Only runs when triage identifies security relevance.

Additionally, the system prompt is cached via Anthropic's prompt caching, reducing repeated system prompt costs by approximately 90%.

Monitor your API spend at the [Anthropic usage dashboard](https://console.anthropic.com).

---

## Example Output

### Findings Comment

```markdown
## Security Review

**Reviewed:** 3 files | **Model:** claude-sonnet-4-6 | **Duration:** 4.2s

### CRITICAL — SQL Injection

**File:** `src/database.ts` (line 4)

User-controlled input is directly concatenated into the SQL query string without
sanitization. An attacker can manipulate the query to extract, modify, or delete
arbitrary data.

**Remediation:** Use parameterized queries: `pool.query('SELECT * FROM users WHERE id = $1', [id])`

*No MEDIUM or LOW findings shown (threshold: HIGH). To adjust, set `severity_threshold: MEDIUM` in workflow.*

*Security review powered by Claude.*
```

### No Findings Comment

```markdown
## Security Review

No CRITICAL or HIGH severity findings detected in this diff.

*3 files reviewed | claude-sonnet-4-6 | 2.1s*
```

### Actions Job Log

```
[security-review] action=start
[security-review] event=opened pr=42 files=3 model=claude-sonnet-4-6 findings={"critical":1,"high":0,"medium":0,"low":0} threshold=HIGH duration=4.2s outcome=reviewed
```

---

## Troubleshooting

### No comment posted

Check the Actions job log for `[security-review]` lines.

Common causes:
- **Missing secret**: See "Missing secret error" below.
- **Empty diff**: The PR has no files that passed the security relevance filter (lock files, generated assets, and documentation-only changes are excluded).
- **Triage negative**: Haiku determined the diff has no security-relevant changes. Increase review scope by setting `severity_threshold: LOW` or review the triage reason in the log.
- **API error**: Check for `outcome=errored error_code=...` in the log. The action exits 0 (fail-open) on API errors.

### Missing secret error

**Symptom:** `Error: ANTHROPIC_API_KEY is required`

**Fix:** Add the API key to **Settings → Secrets and variables → Actions**:
1. Go to your repository settings
2. Navigate to "Secrets and variables" → "Actions"
3. Click "New repository secret"
4. Name: `ANTHROPIC_API_KEY`, Value: your Anthropic API key

### API rate limit

**Symptom:** `outcome=errored error_code=TRIAGE_API_ERROR` or `REVIEW_API_ERROR` in the log.

The action retries once automatically on 429 responses. If both attempts fail, it exits 0 (fail-open) to avoid blocking your CI pipeline. Monitor your usage at the [Anthropic console](https://console.anthropic.com).

### Large diff truncation

**Symptom:** Comment includes a truncation note: *"This diff was truncated due to size."*

Large PRs are truncated to fit within the `max_tokens_per_review` budget. Files are prioritized by security relevance (authentication, cryptography, network, and configuration files first).

To analyze more files, increase the token budget:
```yaml
max_tokens_per_review: 100000
```

### Too many findings (noise)

**Symptom:** The comment contains many LOW or MEDIUM severity findings that are not actionable.

Raise the threshold to reduce output:
```yaml
severity_threshold: CRITICAL
```

---

## How It Works

1. **Input validation**: Action inputs are validated with Zod at startup. Missing `ANTHROPIC_API_KEY` exits immediately with a clear error.
2. **Diff fetch**: PR files are fetched via the GitHub REST API with pagination.
3. **File filtering and prioritization**: Lock files, generated assets, and binary files are excluded. Remaining files are scored by security relevance and truncated to fit the token budget.
4. **Haiku triage**: A fast, cheap Haiku model determines whether the diff contains security-relevant changes.
5. **Sonnet review**: If triage is positive, Sonnet performs a full security analysis and returns structured findings as JSON.
6. **Filtering and deduplication**: Findings are filtered by severity threshold and deduplicated.
7. **Comment posting**: A formatted Markdown comment is posted to the PR.
8. **Structured logging**: Every execution path emits a `[security-review]` log line for auditability.

---

## License

MIT
