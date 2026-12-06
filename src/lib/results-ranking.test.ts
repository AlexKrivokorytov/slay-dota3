import { expect, it } from 'vitest';
import { rankCandidates } from './results-ranking';

it('includes ties at third and uses deterministic ordering for equal scores', () => {
  expect(rankCandidates([
    { candidateId: 'd', votes: 2 }, { candidateId: 'e', votes: 1 },
    { candidateId: 'b', votes: 4 }, { candidateId: 'c', votes: 2 }, { candidateId: 'a', votes: 6 },
  ])).toEqual([
    { candidateId: 'a', votes: 6, rank: 1 }, { candidateId: 'b', votes: 4, rank: 2 },
    { candidateId: 'c', votes: 2, rank: 3 }, { candidateId: 'd', votes: 2, rank: 3 },
  ]);
  expect(rankCandidates([])).toEqual([]);
});

it('skips ranks after a tie', () => {
  expect(rankCandidates([{ candidateId: 'a', votes: 2 }, { candidateId: 'b', votes: 2 }, { candidateId: 'c', votes: 1 }]).map(({ rank }) => rank)).toEqual([1, 1, 3]);
});
