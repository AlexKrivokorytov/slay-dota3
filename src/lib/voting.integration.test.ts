import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { DiscordAccount, DiscordMember, DiscordVote, Nomination, PollSettings, VoteDraft } from './models';
import { createVotingService, MongoVotingRepository } from './voting-repository';
import { getAdminResults, getPublicResults, publishResults } from './results';
import { VotingService } from './voting-service';
import { getPublicBallot, getPublicPollSettings, invalidatePublicPollSettings } from './voting';

vi.mock('server-only', () => ({}));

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

  it('loads public schedule fields and recomputes ballot status from the cached deadline', async () => {
    const deadline = new Date('2029-12-26T18:00:00Z');
    await PollSettings.updateOne({ singleton: 'main' }, { closesAt: deadline });
    invalidatePublicPollSettings();
    const schedule = await getPublicPollSettings();
    expect(schedule?.closesAt).toEqual(deadline);
    expect(Object.keys(schedule ?? {}).sort()).toEqual(['closesAt', 'description', 'opensAt', 'title']);
    expect((await getPublicBallot(() => new Date(deadline.getTime() - 1))).status).toBe('open');
    expect((await getPublicBallot(() => deadline)).status).toBe('ended');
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

  it('accepts a burst of 50 distinct ballots and counts each once', async () => {
    const accounts = Array.from({ length: 49 }, (_, index) => ({
      userId: `burst-${index}`,
      discordId: `2${String(index).padStart(16, '0')}`,
    }));
    await DiscordAccount.insertMany(accounts);
    const voters = [userId, ...accounts.map((account) => account.userId)];
    await Promise.all(voters.map((voter) => service.submit(voter, { [nominationId]: memberId })));
    expect(await DiscordVote.countDocuments()).toBe(50);

    const deadline = new Date();
    await PollSettings.updateOne({ singleton: 'main' }, { closesAt: deadline });
    const preview = await getAdminResults(() => deadline);
    if (preview.status !== 'preview') throw new Error('Expected admin preview');
    expect(preview.nominations[0]?.candidates[0]?.votes).toBe(50);
  }, 30_000);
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

  it('keeps accepted ballots private until publication and freezes the published snapshot', async () => {
    await service.submit(userId, { [nominationId]: memberId });
    await DiscordMember.updateOne({ discordId: memberId }, { active: false });
    const closed = new Date();
    await PollSettings.updateOne({ singleton: 'main' }, { closesAt: new Date(closed.getTime() + 1_000) });
    const afterClose = () => new Date(closed.getTime() + 2_000);
    expect(await getPublicResults(afterClose)).toEqual({ status: 'ended' });
    const preview = await getAdminResults(afterClose);
    if (preview.status !== 'preview') throw new Error('Expected admin preview');
    expect(preview.nominations[0]?.candidates).toEqual([{ rank: 1, nickname: 'Test', avatarUrl: null, votes: 1 }]);
    const before = await PollSettings.findOne({ singleton: 'main' }).lean();
    await expect(publishResults('a'.repeat(64), afterClose)).rejects.toMatchObject({ status: 409 });
    expect((await PollSettings.findOne({ singleton: 'main' }).lean())?.writeRevision).toBe(before?.writeRevision);
    const [first, second] = await Promise.all([publishResults(preview.version, afterClose), publishResults(preview.version, afterClose)]);
    expect(second).toEqual(first);
    await DiscordMember.updateOne({ discordId: memberId }, { nickname: 'Renamed' });
    expect(await getPublicResults(afterClose)).toEqual(first);
    expect(first.nominations[0]?.candidates).toEqual([{ rank: 1, nickname: 'Test', avatarUrl: null }]);
    expect(JSON.stringify(first)).not.toContain(userId);
  });

  it('publishes the accepted final ballot or rejects a submission racing a sealed result', async () => {
    const deadline = new Date('2026-12-26T18:00:00Z');
    await PollSettings.updateOne({ singleton: 'main' }, { closesAt: deadline });
    const afterClose = () => deadline;
    const preview = await getAdminResults(afterClose);
    if (preview.status !== 'preview') throw new Error('Expected admin preview');
    const lateVoter = new VotingService(new MongoVotingRepository(), () => new Date(deadline.getTime() - 1));
    const [submission, publication] = await Promise.allSettled([
      lateVoter.submit(userId, { [nominationId]: memberId }),
      publishResults(preview.version, afterClose),
    ]);
    if (submission.status === 'fulfilled') {
      expect(publication.status).toBe('rejected');
      const current = await getAdminResults(afterClose);
      if (current.status !== 'preview') throw new Error('Expected updated preview');
      expect(current.nominations[0]?.candidates[0]?.votes).toBe(1);
      await publishResults(current.version, afterClose);
    } else {
      expect(submission.reason).toMatchObject({ status: 403 });
      expect(publication.status).toBe('fulfilled');
      expect(await DiscordVote.countDocuments()).toBe(0);
    }
    expect((await getPublicResults(afterClose)).status).toBe('published');
  });
});
