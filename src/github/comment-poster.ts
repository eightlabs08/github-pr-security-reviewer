import * as github from '@actions/github';
import { SecurityReviewError } from '../types/errors.types';
import { withRetry } from '../utils/retry';

type OctokitWithIssues = {
  rest: {
    issues: {
      createComment: (params: {
        owner: string;
        repo: string;
        issue_number: number;
        body: string;
      }) => Promise<unknown>;
    };
  };
};

export async function postComment(
  prNumber: number,
  body: string,
  octokit: OctokitWithIssues,
): Promise<void> {
  const { owner, repo } = github.context.repo;

  try {
    await withRetry(() =>
      octokit.rest.issues.createComment({
        owner,
        repo,
        issue_number: prNumber,
        body,
      }),
    );
  } catch (err: unknown) {
    if (err instanceof SecurityReviewError) throw err;
    throw new SecurityReviewError(
      'Failed to post PR comment',
      'COMMENT_POST_FAILED',
      { cause: String(err) },
    );
  }
}
