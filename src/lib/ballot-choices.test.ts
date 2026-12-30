import { expect, it } from 'vitest';
import { onlyCurrentChoices } from './ballot-choices';
import { isCompleteBallot } from './domain';

it('lets a draft with a hidden nomination be submitted', () => {
  const stored = { kept: 'member', hidden: 'member' };
  expect(isCompleteBallot(stored, ['kept'], ['member'])).toBe(false);
  expect(isCompleteBallot(onlyCurrentChoices(stored, ['kept']), ['kept'], ['member'])).toBe(true);
});
