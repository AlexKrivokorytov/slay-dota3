import type { BallotChoices } from './ballot-schema';
import { HttpError } from './auth';
import { getPollStatus, isCompleteBallot } from './domain';

export interface VotingTransaction {
  lockAccount(userId: string): Promise<boolean>;
  hasVote(userId: string): Promise<boolean>;
  draftRevision(userId: string): Promise<number | null>;
  writeDraft(userId: string, choices: BallotChoices, revision: number, now: Date): Promise<void>;
  poll(): Promise<{ opensAt: Date | null; closesAt: Date | null } | null>;
  nominationIds(): Promise<string[]>;
  activeMemberIds(ids: string[]): Promise<string[]>;
  createVote(userId: string, choices: BallotChoices, now: Date): Promise<void>;
  deleteDraft(userId: string): Promise<void>;
}

export interface VotingRepository {
  transaction<T>(operation: (transaction: VotingTransaction) => Promise<T>): Promise<T>;
}

export class VotingService {
  constructor(private readonly repository: VotingRepository, private readonly clock: () => Date) {}

  private async lock(transaction: VotingTransaction, userId: string): Promise<void> {
    if (!await transaction.lockAccount(userId)) throw new HttpError(403, 'Аккаунт не найден. Войдите заново.');
    if (await transaction.hasVote(userId)) throw new HttpError(409, 'Голос уже отправлен.');
  }

  saveDraft(userId: string, choices: BallotChoices, revision: number): Promise<{ saved: boolean; revision: number }> {
    return this.repository.transaction(async (transaction) => {
      await this.lock(transaction, userId);
      const current = await transaction.draftRevision(userId);
      if (current !== null && revision <= current) return { saved: false, revision: current };
      await transaction.writeDraft(userId, choices, revision, this.clock());
      return { saved: true, revision };
    });
  }

  submit(userId: string, choices: BallotChoices): Promise<void> {
    return this.repository.transaction(async (transaction) => {
      await this.lock(transaction, userId);
      const poll = await transaction.poll();
      const now = this.clock();
      if (!poll || getPollStatus(poll, now) !== 'open') throw new HttpError(403, 'Голосование сейчас закрыто.');
      const nominations = await transaction.nominationIds();
      const members = await transaction.activeMemberIds(Object.values(choices));
      if (!isCompleteBallot(choices, nominations, members)) throw new HttpError(400, 'Заполните все номинации активными участниками.');
      await transaction.createVote(userId, choices, now);
      await transaction.deleteDraft(userId);
    });
  }
}
