import { postComment } from '../../src/github/comment-poster';

jest.mock('../../src/utils/sleep', () => ({ sleep: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@actions/github', () => ({
  context: { repo: { owner: 'myorg', repo: 'myrepo' } },
}));

function makeOctokit(impl: () => Promise<unknown>) {
  return {
    rest: {
      issues: {
        createComment: jest.fn().mockImplementation(impl),
      },
    },
  };
}

describe('postComment()', () => {
  it('calls createComment with correct params', async () => {
    const octokit = makeOctokit(() => Promise.resolve({ data: { id: 1 } }));
    await postComment(42, 'hello', octokit as never);
    expect(octokit.rest.issues.createComment).toHaveBeenCalledWith({
      owner: 'myorg',
      repo: 'myrepo',
      issue_number: 42,
      body: 'hello',
    });
  });

  it('resolves successfully on first attempt', async () => {
    const octokit = makeOctokit(() => Promise.resolve({}));
    await expect(postComment(1, 'body', octokit as never)).resolves.toBeUndefined();
  });

  it('retries on 503 and succeeds', async () => {
    const err503 = Object.assign(new Error('Service Unavailable'), { status: 503 });
    const createMock = jest.fn()
      .mockRejectedValueOnce(err503)
      .mockResolvedValueOnce({});
    const octokit = { rest: { issues: { createComment: createMock } } };
    await expect(postComment(1, 'body', octokit as never)).resolves.toBeUndefined();
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('throws COMMENT_POST_FAILED when both attempts fail', async () => {
    const err503 = Object.assign(new Error('Service Unavailable'), { status: 503 });
    const octokit = makeOctokit(() => Promise.reject(err503));
    await expect(postComment(1, 'body', octokit as never)).rejects.toMatchObject({
      code: 'COMMENT_POST_FAILED',
    });
  });
});
