import { beforeEach, describe, expect, it, vi } from 'vitest';

type Session = { role: 'member' | 'admin'; userId: string };
type Account = { discordId: string };
type Lean<T> = { lean(): Promise<T | null> };
const mocks = vi.hoisted(() => ({
  connectToDatabase: vi.fn<() => Promise<void>>(),
  cookies: vi.fn<() => Promise<{ get(name: string): { value: string } | undefined }>>(),
  sessionFindOne: vi.fn<(filter: { tokenHash: string; expiresAt: { $gt: Date } }) => Lean<Session>>(),
  sessionDeleteMany: vi.fn<(filter: { userId: string; role: string }) => Promise<{ deletedCount: number }>>(),
  accountFindOne: vi.fn<(filter: { userId: string }) => Lean<Account>>(),
  memberFindOne: vi.fn<(filter: { discordId: string; active: boolean }) => { select(fields: string): Lean<Account> }>(),
  sessionLean: vi.fn<() => Promise<Session | null>>(),
  accountLean: vi.fn<() => Promise<Account | null>>(),
  memberLean: vi.fn<() => Promise<Account | null>>(),
  memberSelect: vi.fn<(fields: string) => Lean<Account>>(),
}));

vi.mock('next/headers', () => ({ cookies: mocks.cookies }));
vi.mock('@/lib/db', () => ({ connectToDatabase: mocks.connectToDatabase }));
vi.mock('@/lib/models', () => ({
  AppSession: { findOne: mocks.sessionFindOne, deleteMany: mocks.sessionDeleteMany },
  DiscordAccount: { findOne: mocks.accountFindOne },
  DiscordMember: { findOne: mocks.memberFindOne },
}));

import { requireMember, requireAdmin } from './auth';

describe('member session checks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookies.mockResolvedValue({ get: () => ({ value: 'session-token' }) });
    mocks.connectToDatabase.mockResolvedValue(undefined);
    mocks.sessionFindOne.mockReturnValue({ lean: mocks.sessionLean });
    mocks.sessionLean.mockResolvedValue({ role: 'member', userId: 'user-1' });
    mocks.accountFindOne.mockReturnValue({ lean: mocks.accountLean });
    mocks.accountLean.mockResolvedValue({ discordId: '12345678901234567' });
    mocks.memberFindOne.mockReturnValue({ select: mocks.memberSelect });
    mocks.memberSelect.mockReturnValue({ lean: mocks.memberLean });
    mocks.memberLean.mockResolvedValue({ discordId: '12345678901234567' });
    mocks.sessionDeleteMany.mockResolvedValue({ deletedCount: 1 });
  });

  it('denies and revokes sessions when the linked Discord member is inactive', async () => {
    mocks.memberLean.mockResolvedValue(null);

    await expect(requireMember()).rejects.toMatchObject({ status: 403 });

    expect(mocks.memberFindOne).toHaveBeenCalledWith({ discordId: '12345678901234567', active: true });
    expect(mocks.sessionDeleteMany).toHaveBeenCalledWith({ userId: 'user-1', role: 'member' });
  });

  it('returns the linked identity only while the Discord member remains active', async () => {
    await expect(requireMember()).resolves.toEqual({ userId: 'user-1', discordId: '12345678901234567' });
    expect(mocks.sessionDeleteMany).not.toHaveBeenCalled();
  });

  it('rejects missing sessions for both protected roles', async () => {
    mocks.sessionLean.mockResolvedValue(null);
    await expect(requireMember()).rejects.toMatchObject({ status: 401 });
    await expect(requireAdmin()).rejects.toMatchObject({ status: 401 });
  });

  it('does not let member and admin sessions cross role boundaries', async () => {
    await expect(requireAdmin()).rejects.toMatchObject({ status: 401 });
    mocks.sessionLean.mockResolvedValue({ role: 'admin', userId: 'admin' });
    await expect(requireMember()).rejects.toMatchObject({ status: 401 });
    await expect(requireAdmin()).resolves.toMatchObject({ role: 'admin' });
  });
});
