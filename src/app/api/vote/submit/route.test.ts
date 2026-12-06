import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireMember: vi.fn<() => Promise<{ userId: string; discordId: string }>>(),
  validateAndCreateVote: vi.fn<(userId: string, choices: Record<string, string>) => Promise<void>>(),
  assertSameOrigin: vi.fn<(request: Request) => void>(),
  enforceRateLimit: vi.fn<(key: string, limit: number, windowMs: number) => Promise<void>>(),
}));

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/auth')>(),
  requireMember: mocks.requireMember,
}));
vi.mock('@/lib/voting', () => ({ validateAndCreateVote: mocks.validateAndCreateVote }));
vi.mock('@/lib/request-security', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/request-security')>(),
  assertSameOrigin: mocks.assertSameOrigin,
  enforceRateLimit: mocks.enforceRateLimit,
}));

import { POST } from './route';

describe('private vote submission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireMember.mockResolvedValue({ userId: 'user-1', discordId: '12345678901234567' });
    mocks.validateAndCreateVote.mockResolvedValue(undefined);
  });

  it('stores the ballot without sending or exposing it outside the database', async () => {
    const choices = { '507f1f77bcf86cd799439011': '12345678901234567' };
    const response = await POST(new Request('https://vote.example/api/vote/submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ choices }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.validateAndCreateVote).toHaveBeenCalledWith('user-1', choices);
  });
});
