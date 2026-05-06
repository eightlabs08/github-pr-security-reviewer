import type { DiffFile } from '../types/diff.types';
import { SecurityReviewError } from '../types/errors.types';

type OctokitInstance = InstanceType<typeof import('@octokit/core').Octokit> & {
  paginate: <T>(route: string, params: Record<string, unknown>) => Promise<T[]>;
  rest: {
    pulls: {
      listFiles: (params: {
        owner: string;
        repo: string;
        pull_number: number;
        per_page: number;
      }) => Promise<{
        data: Array<{
          filename: string;
          status: string;
          additions: number;
          deletions: number;
          patch?: string;
        }>;
      }>;
    };
  };
};

export async function fetchDiff(
  owner: string,
  repo: string,
  prNumber: number,
  octokit: OctokitInstance,
): Promise<DiffFile[]> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const files = (await octokit.paginate('GET /repos/{owner}/{repo}/pulls/{pull_number}/files', {
      owner,
      repo,
      pull_number: prNumber,
      per_page: 100,
    })) as Array<{
      filename: string;
      status: string;
      additions: number;
      deletions: number;
      patch?: string;
    }>;

    return files.map((f) => ({
      filename: f.filename,
      status: f.status as DiffFile['status'],
      additions: f.additions,
      deletions: f.deletions,
      patch: f.patch,
    }));
  } catch (err: unknown) {
    if (err instanceof SecurityReviewError) throw err;

    const status = (err as { status?: number }).status;
    throw new SecurityReviewError(
      `Failed to fetch diff for PR #${prNumber}: HTTP ${status ?? 'unknown'}`,
      'DIFF_FETCH_FAILED',
      { prNumber, status },
    );
  }
}

// Re-export Octokit type alias for use in other modules
export type { OctokitInstance as OctokitLike };
