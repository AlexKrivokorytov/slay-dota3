import { beforeEach, describe, expect, it, vi } from 'vitest';

type Profile = { discordId: string; nickname: string; username: string; avatarUrl: string | null };
type MemberUpdate = { $set: { active: boolean; updatedAt: Date } & Partial<Profile> };
const mocks = vi.hoisted(() => ({
  connectToDatabase: vi.fn<() => Promise<void>>(),
  memberFindOneAndUpdate: vi.fn<(filter: { discordId: string }, update: MemberUpdate, options: { upsert: boolean; new: boolean; runValidators: boolean }) => Promise<{ discordId: string }>>(),
  memberUpdateOne: vi.fn<(filter: { discordId: string }, update: MemberUpdate) => Promise<{ matchedCount: number }>>(),
  accountFindOne: vi.fn<(filter: { discordId: string }) => { lean(): Promise<{ userId: string } | null> }>(),
  sessionDeleteMany: vi.fn<(filter: { userId: string; role: string }) => Promise<{ deletedCount: number }>>(),
  rateLimit: vi.fn<(key: string, count: number, windowMs: number) => Promise<void>>(),
  invalidatePublicBallot: vi.fn<() => void>(),
}));

vi.mock('@/lib/db', () => ({ connectToDatabase: mocks.connectToDatabase }));
vi.mock('@/lib/models', () => ({
  DiscordMember: { findOneAndUpdate: mocks.memberFindOneAndUpdate, updateOne: mocks.memberUpdateOne },
  DiscordAccount: { findOne: mocks.accountFindOne },
  AppSession: { deleteMany: mocks.sessionDeleteMany },
}));
vi.mock('@/lib/request-security', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/request-security')>(),
  enforceRateLimit: mocks.rateLimit,
}));
vi.mock('@/lib/voting', () => ({ invalidatePublicBallot: mocks.invalidatePublicBallot }));

import { POST } from './route';

const member = { discordId: '12345678901234567', nickname: 'Player', username: 'player', avatarUrl: null };

function request(payload: unknown) {
  return new Request('https://vote.example/api/public/discord/member-status', {
    method: 'POST',
    headers: { authorization: 'Bearer test-secret', 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

describe('Discord member status endpoint', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.BOT_API_KEY = 'test-secret';
    process.env.DISCORD_GUILD_ID = '22345678901234567';
    mocks.connectToDatabase.mockResolvedValue(undefined);
    mocks.memberFindOneAndUpdate.mockResolvedValue({ discordId: member.discordId });
    mocks.memberUpdateOne.mockResolvedValue({ matchedCount: 1 });
    mocks.accountFindOne.mockReturnValue({ lean: () => Promise.resolve({ userId: 'user-1' }) });
    mocks.sessionDeleteMany.mockResolvedValue({ deletedCount: 1 });
    mocks.rateLimit.mockResolvedValue(undefined);
  });

  it('deactivates a departed member and revokes all member sessions', async () => {
    const response = await POST(request({ guildId: process.env.DISCORD_GUILD_ID, discordId: member.discordId, active: false }));

    expect(response.status).toBe(200);
    expect(mocks.memberUpdateOne).toHaveBeenCalledWith({ discordId: member.discordId }, { $set: { active: false, updatedAt: expect.any(Date) } });
    expect(mocks.sessionDeleteMany).toHaveBeenCalledWith({ userId: 'user-1', role: 'member' });
    expect(mocks.invalidatePublicBallot).toHaveBeenCalledOnce();
  });

  it('upserts an active member profile on join', async () => {
    const response = await POST(request({ guildId: process.env.DISCORD_GUILD_ID, ...member, active: true }));

    expect(response.status).toBe(200);
    expect(mocks.memberFindOneAndUpdate).toHaveBeenCalledWith(
      { discordId: member.discordId },
      { $set: { ...member, active: true, updatedAt: expect.any(Date) } },
      { upsert: true, new: true, runValidators: true },
    );
    expect(mocks.sessionDeleteMany).not.toHaveBeenCalled();
  });

  it('rejects member updates from a different Discord guild', async () => {
    const response = await POST(request({ guildId: '32345678901234567', ...member, active: true }));

    expect(response.status).toBe(400);
    expect(mocks.memberFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mocks.memberUpdateOne).not.toHaveBeenCalled();
  });
});
