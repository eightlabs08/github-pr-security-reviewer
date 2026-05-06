import { scoreFile } from '../../src/diff/file-prioritizer';

describe('scoreFile()', () => {
  describe('excluded files — score 0', () => {
    it.each([
      'package-lock.json',
      'yarn.lock',
      'Gemfile.lock',
      'pnpm-lock.yaml',
      'something.lock',
      'bundle.min.js',
      'styles.min.css',
      'api.generated.ts',
      'dist/index.js',
      'build/main.js',
      '.next/server/page.js',
      'out/static/file.js',
      'coverage/lcov.info',
    ])('%s returns 0', (filename) => {
      expect(scoreFile(filename)).toBe(0);
    });
  });

  describe('auth-related files — score >= 80', () => {
    it.each([
      'src/auth/handler.ts',
      'src/login.ts',
      'src/logout.ts',
      'lib/token-service.ts',
      'utils/credential-manager.ts',
      'middleware/password-check.ts',
      'services/session.ts',
      'oauth/callback.ts',
      'lib/jwt.ts',
    ])('%s returns >= 80', (filename) => {
      expect(scoreFile(filename)).toBeGreaterThanOrEqual(80);
    });
  });

  describe('crypto-related files — score >= 80', () => {
    it.each([
      'lib/crypto.ts',
      'utils/cipher.ts',
      'services/encrypt.ts',
      'lib/decrypt.ts',
      'utils/hash-util.ts',
      'lib/sign.ts',
      'tls/certificate.ts',
    ])('%s returns >= 80', (filename) => {
      expect(scoreFile(filename)).toBeGreaterThanOrEqual(80);
    });
  });

  describe('config/secrets files — score >= 70', () => {
    it.each([
      'config/app.ts',
      '.env.example',
      'lib/secret-manager.ts',
      'utils/apikey.ts',
      'lib/api_key.ts',
    ])('%s returns >= 70', (filename) => {
      expect(scoreFile(filename)).toBeGreaterThanOrEqual(70);
    });
  });

  describe('network/API files — score >= 60', () => {
    it.each([
      'src/api/users.ts',
      'routes/admin.ts',
      'endpoint/export.ts',
      'webhook/handler.ts',
      'proxy/forward.ts',
    ])('%s returns >= 60', (filename) => {
      expect(scoreFile(filename)).toBeGreaterThanOrEqual(60);
    });
  });

  describe('generic source files — score between 1 and 40', () => {
    it.each([
      'src/utils/format.ts',
      'components/Button.tsx',
      'lib/math.ts',
      'README.md',
    ])('%s returns between 1 and 40', (filename) => {
      const score = scoreFile(filename);
      expect(score).toBeGreaterThanOrEqual(1);
      expect(score).toBeLessThanOrEqual(40);
    });
  });
});
