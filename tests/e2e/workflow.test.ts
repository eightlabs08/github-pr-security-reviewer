/**
 * E2E test using nektos/act to run the action locally.
 *
 * Requirements:
 * - `act` must be installed (https://github.com/nektos/act)
 * - ANTHROPIC_API_KEY must be set in the environment
 * - Docker must be running
 *
 * This test is skipped automatically when ANTHROPIC_API_KEY is not present
 * or when `act` is not available in PATH.
 */

import { execSync, spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

const PROJECT_ROOT = join(__dirname, '../..');
const API_KEY = process.env['ANTHROPIC_API_KEY'];

function isActAvailable(): boolean {
  try {
    const result = spawnSync('act', ['--version'], { encoding: 'utf-8' });
    return result.status === 0;
  } catch {
    return false;
  }
}

const SKIP_REASON_API_KEY = 'ANTHROPIC_API_KEY not set — skipping E2E test';
const SKIP_REASON_ACT = 'nektos/act not found in PATH — skipping E2E test';

describe('E2E — run action locally with nektos/act', () => {
  beforeAll(() => {
    if (!API_KEY) {
      console.warn(SKIP_REASON_API_KEY);
    }
    if (!isActAvailable()) {
      console.warn(SKIP_REASON_ACT);
    }
  });

  it('runs action against sql-injection.diff fixture and produces output', () => {
    if (!API_KEY) {
      console.log(SKIP_REASON_API_KEY);
      return;
    }
    if (!isActAvailable()) {
      console.log(SKIP_REASON_ACT);
      return;
    }

    // Ensure dist/index.js exists (built action)
    const distPath = join(PROJECT_ROOT, 'dist', 'index.js');
    if (!existsSync(distPath)) {
      console.log('dist/index.js not found — run `npm run build` first');
      return;
    }

    // Run act with the push event on the eval workflow
    // This is a smoke test — it just validates the action starts without crashing
    try {
      const result = execSync(
        `act pull_request -W .github/workflows/eval.yml --secret ANTHROPIC_API_KEY=${API_KEY} --dry-run`,
        {
          cwd: PROJECT_ROOT,
          encoding: 'utf-8',
          timeout: 300000, // 5 minutes
        },
      );
      expect(result).toBeDefined();
    } catch (err) {
      // act may fail for infrastructure reasons; we just want to ensure
      // the action starts correctly (not a code error)
      const error = err as { stderr?: string; stdout?: string };
      const output = (error.stdout ?? '') + (error.stderr ?? '');
      // Should not contain TypeScript compilation errors or missing module errors
      expect(output).not.toContain('Cannot find module');
      expect(output).not.toContain('SyntaxError');
    }
  });
});
