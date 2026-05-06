import { fetchDiff } from '../../src/github/diff-fetcher';
import { SecurityReviewError } from '../../src/types/errors.types';

function makeOctokit(
  overrides: {
    paginate?: jest.Mock;
  } = {},
): Parameters<typeof fetchDiff>[3] {
  return {
    paginate: overrides.paginate ?? jest.fn(),
  } as unknown as Parameters<typeof fetchDiff>[3];
}

const SAMPLE_FILES = [
  {
    filename: 'src/auth.ts',
    status: 'modified',
    additions: 10,
    deletions: 2,
    patch: '@@ -1 +1 @@ const x = 1;',
  },
  {
    filename: 'src/utils.ts',
    status: 'added',
    additions: 5,
    deletions: 0,
    patch: '@@ -0 +1 @@ const y = 2;',
  },
];

describe('fetchDiff()', () => {
  it('returns mapped DiffFile array on success', async () => {
    const octokit = makeOctokit({ paginate: jest.fn().mockResolvedValue(SAMPLE_FILES) });
    const result = await fetchDiff('owner', 'repo', 42, octokit);
    expect(result).toHaveLength(2);
    expect(result[0].filename).toBe('src/auth.ts');
    expect(result[0].status).toBe('modified');
    expect(result[0].additions).toBe(10);
    expect(result[0].patch).toBeDefined();
  });

  it('returns empty array when PR has no changed files', async () => {
    const octokit = makeOctokit({ paginate: jest.fn().mockResolvedValue([]) });
    const result = await fetchDiff('owner', 'repo', 1, octokit);
    expect(result).toEqual([]);
  });

  it('calls paginate with correct route and params', async () => {
    const paginate = jest.fn().mockResolvedValue([]);
    const octokit = makeOctokit({ paginate });
    await fetchDiff('myowner', 'myrepo', 99, octokit);
    expect(paginate).toHaveBeenCalledWith(
      'GET /repos/{owner}/{repo}/pulls/{pull_number}/files',
      expect.objectContaining({ owner: 'myowner', repo: 'myrepo', pull_number: 99, per_page: 100 }),
    );
  });

  it('throws DIFF_FETCH_FAILED with status on 404', async () => {
    const err404 = Object.assign(new Error('Not Found'), { status: 404 });
    const octokit = makeOctokit({ paginate: jest.fn().mockRejectedValue(err404) });
    await expect(fetchDiff('o', 'r', 1, octokit)).rejects.toMatchObject({
      code: 'DIFF_FETCH_FAILED',
      context: expect.objectContaining({ status: 404 }),
    });
  });

  it('throws DIFF_FETCH_FAILED with status on 403', async () => {
    const err403 = Object.assign(new Error('Forbidden'), { status: 403 });
    const octokit = makeOctokit({ paginate: jest.fn().mockRejectedValue(err403) });
    await expect(fetchDiff('o', 'r', 1, octokit)).rejects.toMatchObject({
      code: 'DIFF_FETCH_FAILED',
    });
  });

  it('handles paginated fetch (simulates 3 pages merged by paginate)', async () => {
    const manyFiles = Array.from({ length: 250 }, (_, i) => ({
      filename: `file${i}.ts`,
      status: 'modified',
      additions: 1,
      deletions: 0,
      patch: '',
    }));
    const octokit = makeOctokit({ paginate: jest.fn().mockResolvedValue(manyFiles) });
    const result = await fetchDiff('o', 'r', 1, octokit);
    expect(result).toHaveLength(250);
  });

  it('re-throws SecurityReviewError unchanged', async () => {
    const original = new SecurityReviewError('already typed', 'DIFF_FETCH_FAILED');
    const octokit = makeOctokit({ paginate: jest.fn().mockRejectedValue(original) });
    await expect(fetchDiff('o', 'r', 1, octokit)).rejects.toBe(original);
  });

  it('handles error without status field', async () => {
    const errNoStatus = new Error('Network failure');
    const octokit = makeOctokit({ paginate: jest.fn().mockRejectedValue(errNoStatus) });
    await expect(fetchDiff('o', 'r', 1, octokit)).rejects.toMatchObject({
      code: 'DIFF_FETCH_FAILED',
      context: expect.objectContaining({ status: undefined }),
    });
  });

  it('GITHUB_TOKEN value does not appear in error messages', async () => {
    const errWithToken = Object.assign(new Error('Forbidden for token ghp_SECRET'), {
      status: 403,
    });
    const octokit = makeOctokit({ paginate: jest.fn().mockRejectedValue(errWithToken) });
    try {
      await fetchDiff('o', 'r', 1, octokit);
    } catch (err) {
      // The thrown SecurityReviewError should not contain the token
      expect((err as SecurityReviewError).message).not.toContain('ghp_SECRET');
    }
  });
});
