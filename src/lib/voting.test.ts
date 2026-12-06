import { describe, expect, it, vi } from 'vitest';
import { VotingService, type VotingRepository, type VotingTransaction } from './voting-service';

const now = new Date('2026-11-12T12:00:00Z');
const choices = { '507f1f77bcf86cd799439011': '12345678901234567' };

function createFixture() {
  const transaction = {
    lockAccount: vi.fn<VotingTransaction['lockAccount']>().mockResolvedValue(true),
    hasVote: vi.fn<VotingTransaction['hasVote']>().mockResolvedValue(false),
    draftRevision: vi.fn<VotingTransaction['draftRevision']>().mockResolvedValue(null),
    writeDraft: vi.fn<VotingTransaction['writeDraft']>().mockResolvedValue(undefined),
    poll: vi.fn<VotingTransaction['poll']>().mockResolvedValue({ opensAt: new Date(0), closesAt: new Date('2030-01-01') }),
    nominationIds: vi.fn<VotingTransaction['nominationIds']>().mockResolvedValue(Object.keys(choices)),
    activeMemberIds: vi.fn<VotingTransaction['activeMemberIds']>().mockResolvedValue(Object.values(choices)),
    createVote: vi.fn<VotingTransaction['createVote']>().mockResolvedValue(undefined),
    deleteDraft: vi.fn<VotingTransaction['deleteDraft']>().mockResolvedValue(undefined),
  } satisfies VotingTransaction;
  const repository: VotingRepository = { transaction: (operation) => operation(transaction) };
  return { transaction, service: new VotingService(repository, () => now) };
}

describe('VotingService', () => {
  it('reports a conflict without overwriting a newer draft', async () => {
    const { transaction, service } = createFixture();
    transaction.draftRevision.mockResolvedValue(3);
    await expect(service.saveDraft('user-1', choices, 2)).resolves.toEqual({ saved: false, revision: 3 });
    expect(transaction.writeDraft).not.toHaveBeenCalled();
  });
  it('saves a new revision with the injected clock', async () => {
    const { transaction, service } = createFixture();
    await expect(service.saveDraft('user-1', choices, 2)).resolves.toEqual({ saved: true, revision: 2 });
    expect(transaction.writeDraft).toHaveBeenCalledWith('user-1', choices, 2, now);
  });
  it('blocks drafts and duplicate submissions after a vote exists', async () => {
    const { transaction, service } = createFixture();
    transaction.hasVote.mockResolvedValue(true);
    await expect(service.saveDraft('user-1', choices, 2)).rejects.toMatchObject({ status: 409 });
    await expect(service.submit('user-1', choices)).rejects.toMatchObject({ status: 409 });
    expect(transaction.createVote).not.toHaveBeenCalled();
  });
  it('rejects closed polls and incomplete ballots', async () => {
    const { transaction, service } = createFixture();
    transaction.poll.mockResolvedValue(null);
    await expect(service.submit('user-1', choices)).rejects.toMatchObject({ status: 403 });
    transaction.poll.mockResolvedValue({ opensAt: new Date(0), closesAt: new Date('2030-01-01') });
    await expect(service.submit('user-1', {})).rejects.toMatchObject({ status: 400 });
  });
  it('creates the vote and removes the draft inside the transaction', async () => {
    const { transaction, service } = createFixture();
    await service.submit('user-1', choices);
    expect(transaction.createVote).toHaveBeenCalledWith('user-1', choices, now);
    expect(transaction.deleteDraft).toHaveBeenCalledWith('user-1');
  });
});
