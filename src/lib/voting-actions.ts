import { createVotingService } from './voting-repository';
import type { BallotChoices } from './ballot-schema';

export function saveDraft(userId: string, choices: BallotChoices, revision: number) {
  return createVotingService().saveDraft(userId, choices, revision);
}

export function validateAndCreateVote(userId: string, choices: BallotChoices): Promise<void> {
  return createVotingService().submit(userId, choices);
}
