import mongoose, { type ClientSession } from 'mongoose';
import { DiscordAccount, DiscordMember, DiscordVote, Nomination, VoteDraft } from './models';
import { lockPoll } from './poll-lock';
import { connectToDatabase } from './db';
import type { BallotChoices } from './ballot-schema';
import { HttpError } from './auth';
import { VotingService, type VotingRepository, type VotingTransaction } from './voting-service';

class MongoVotingTransaction implements VotingTransaction {
  constructor(private readonly session: ClientSession) {}

  async lockAccount(userId: string): Promise<boolean> {
    const result = await DiscordAccount.updateOne({ userId }, { $inc: { votingRevision: 1 } }, { session: this.session });
    return result.matchedCount === 1;
  }

  async hasVote(userId: string): Promise<boolean> {
    return Boolean(await DiscordVote.exists({ userId }).session(this.session));
  }

  async draftRevision(userId: string): Promise<number | null> {
    const draft = await VoteDraft.findOne({ userId }).select('revision').session(this.session).lean();
    return draft?.revision ?? null;
  }

  async writeDraft(userId: string, choices: BallotChoices, revision: number, now: Date): Promise<void> {
    await VoteDraft.updateOne({ userId }, { $set: { choices, revision, updatedAt: now } }, { upsert: true, runValidators: true, session: this.session });
  }

  async poll() {
    const poll = await lockPoll(this.session);
    return poll?.publishedResults == null ? poll : null;
  }

  async nominationIds(): Promise<string[]> {
    const nominations = await Nomination.find({ active: true }).select('_id').session(this.session).lean();
    return nominations.map((nomination) => String(nomination._id));
  }

  async activeMemberIds(ids: string[]): Promise<string[]> {
    const members = await DiscordMember.find({ discordId: { $in: ids }, active: true }).select('discordId').session(this.session).lean();
    return members.map((member) => member.discordId);
  }

  async createVote(userId: string, choices: BallotChoices, now: Date): Promise<void> {
    await DiscordVote.create([{ userId, choices, submittedAt: now }], { session: this.session });
  }

  async deleteDraft(userId: string): Promise<void> {
    await VoteDraft.deleteOne({ userId }, { session: this.session });
  }
}

export class MongoVotingRepository implements VotingRepository {
  async transaction<T>(operation: (transaction: VotingTransaction) => Promise<T>): Promise<T> {
    await connectToDatabase();
    try {
      return await mongoose.connection.transaction((session) => operation(new MongoVotingTransaction(session)));
    } catch (error: unknown) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 11000) throw new HttpError(409, 'Голос уже отправлен.');
      throw error;
    }
  }
}

export function createVotingService(): VotingService {
  return new VotingService(new MongoVotingRepository(), () => new Date());
}
