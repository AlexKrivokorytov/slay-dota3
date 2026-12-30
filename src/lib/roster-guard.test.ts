import { expect, it } from 'vitest';
import { canDeactivateUnseen } from './roster-guard';

it('refuses to deactivate after an empty or mostly missing roster', () => {
  expect(canDeactivateUnseen(0, 40)).toBe(false);
  expect(canDeactivateUnseen(10, 40)).toBe(false);
  expect(canDeactivateUnseen(40, 3)).toBe(true);
  expect(canDeactivateUnseen(40, 0)).toBe(true);
});
