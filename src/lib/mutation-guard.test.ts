import { describe, expect, it, vi } from 'vitest';
import { MutationGuard, type MutationGuardDependencies } from './mutation-guard';

function createFixture() {
  const dependencies = {
    assertOrigin: vi.fn<MutationGuardDependencies['assertOrigin']>(),
    authenticate: vi.fn<MutationGuardDependencies['authenticate']>().mockResolvedValue(undefined),
    clientIp: vi.fn<MutationGuardDependencies['clientIp']>().mockReturnValue('127.0.0.1'),
    limit: vi.fn<MutationGuardDependencies['limit']>().mockResolvedValue(undefined),
  } satisfies MutationGuardDependencies;
  return { dependencies, guard: new MutationGuard(dependencies) };
}

describe('admin mutation authorization', () => {
  it('does not consume limits for an unauthenticated request', async () => {
    const { dependencies, guard } = createFixture();
    dependencies.authenticate.mockRejectedValue(new Error('Unauthorized'));
    await expect(guard.authorize(new Request('https://vote.test'))).rejects.toThrow('Unauthorized');
    expect(dependencies.limit).not.toHaveBeenCalled();
    expect(dependencies.clientIp).not.toHaveBeenCalled();
  });

  it('stops before authentication when the origin is invalid', async () => {
    const { dependencies, guard } = createFixture();
    dependencies.assertOrigin.mockImplementation(() => { throw new Error('Invalid origin'); });
    await expect(guard.authorize(new Request('https://vote.test'))).rejects.toThrow('Invalid origin');
    expect(dependencies.authenticate).not.toHaveBeenCalled();
  });

  it('limits authenticated mutations by the trusted client IP', async () => {
    const { dependencies, guard } = createFixture();
    await guard.authorize(new Request('https://vote.test'));
    expect(dependencies.limit).toHaveBeenCalledWith('admin-write:127.0.0.1', 60, 60_000);
  });
});
