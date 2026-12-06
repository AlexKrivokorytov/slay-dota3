import { describe, expect, it } from 'vitest';
import { ballotChoicesSchema, type BallotChoices } from './ballot-schema';

describe('ballot boundary validation', () => {
  it('accepts nomination IDs and Discord member IDs', () => {
    const choices: BallotChoices = { '507f1f77bcf86cd799439011': '12345678901234567' };
    expect(ballotChoicesSchema.safeParse(choices).success).toBe(true);
  });

  it.each(['$where', 'a.b', '__proto__', 'unknown'])('rejects invalid nomination key %s', (key: string) => {
    expect(ballotChoicesSchema.safeParse({ [key]: '12345678901234567' }).success).toBe(false);
  });

  it('rejects oversized ballots', () => {
    const choices = Object.fromEntries(Array.from({ length: 26 }, (_, index) => [index.toString(16).padStart(24, '0'), '12345678901234567']));
    expect(ballotChoicesSchema.safeParse(choices).success).toBe(false);
  });
});
