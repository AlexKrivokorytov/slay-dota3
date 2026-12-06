import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { DiscordAccount, DiscordMember, DiscordVote, Nomination, PollSettings, VoteDraft } from './models';
import { createVotingService, MongoVotingRepository } from './voting-repository';

// Never load the application's .env or use an arbitrary Atlas URI for these tests.
const uri = process.env.TEST_MONGODB_URI;
if (uri && !/^mongodb:\/\/127\.0\.0\.1:27019\/dota3_test(?:\?|$)/.test(uri)) throw new Error('Integration tests require the dedicated localhost dota3_test database.');

describe.skipIf(!uri)('MongoDB voting transactions', () => {
  const userId = 'integration-user';
  const memberId = '12345678901234567';
  let nominationId: string;
  const service = createVotingService();

  beforeAll(async () => {
    process.env.MONGODB_URI = uri;
    await mongoose.connect(uri ?? '');
    await Promise.all([DiscordAccount.init(), DiscordMember.init(), DiscordVote.init(), Nomination.init(), PollSettings.init(), VoteDraft.init()]);
  });
  beforeEach(async () => {
    await Promise.all([DiscordAccount.deleteMany({}), DiscordMember.deleteMany({}), DiscordVote.deleteMany({}), Nomination.deleteMany({}), PollSettings.deleteMany({}), VoteDraft.deleteMany({})]);
    await DiscordAccount.create({ userId, discordId: memberId });
    await DiscordMember.create({ discordId: memberId, nickname: 'Test', username: 'test', active: true });
    const nomination = await Nomination.create({ title: 'Test award', active: true });
    nominationId = String(nomination._id);
    await PollSettings.create({ singleton: 'main', opensAt: new Date(0), closesAt: new Date('2099-01-01') });
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('preserves the newest of concurrent draft revisions', async () => {
    const choices = { [nominationId]: memberId };
    await Promise.all([service.saveDraft(userId, choices, 1), service.saveDraft(userId, choices, 2), service.saveDraft(userId, choices, 3)]);
    expect((await VoteDraft.findOne({ userId }).lean())?.revision).toBe(3);
  });
  it('never leaves a draft after a save races a submission', async () => {
    const choices = { [nominationId]: memberId };
    const results = await Promise.allSettled([service.saveDraft(userId, choices, 1), service.submit(userId, choices)]);
    expect(results[1]?.status).toBe('fulfilled');
    expect(await DiscordVote.countDocuments({ userId })).toBe(1);
    expect(await VoteDraft.countDocuments({ userId })).toBe(0);
  });
  it('accepts exactly one of two simultaneous submissions', async () => {
    const choices = { [nominationId]: memberId };
    const results = await Promise.allSettled([service.submit(userId, choices), service.submit(userId, choices)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await DiscordVote.countDocuments({ userId })).toBe(1);
  });
  it('rolls back both vote insertion and draft deletion on failure', async () => {
    const choices = { [nominationId]: memberId };
    await service.saveDraft(userId, choices, 1);
    const repository = new MongoVotingRepository();
    await expect(repository.transaction(async (transaction) => {
      await transaction.lockAccount(userId);
      await transaction.createVote(userId, choices, new Date());
      await transaction.deleteDraft(userId);
      throw new Error('rollback');
    })).rejects.toThrow('rollback');
    expect(await DiscordVote.countDocuments({ userId })).toBe(0);
    expect(await VoteDraft.countDocuments({ userId })).toBe(1);
  });
});
