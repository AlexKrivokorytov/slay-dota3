import { describe, expect, it } from 'vitest';
import { getBallotProgress, getCountdownParts, getPollStatus, isCompleteBallot } from './domain';

describe('poll domain rules', () => {
  it('returns upcoming, open, and ended states from the configured window', () => {
    const poll = { opensAt: '2026-11-08T17:00:00.000Z', closesAt: '2026-11-10T20:00:00.000Z' };

    expect(getPollStatus(poll, new Date('2026-11-08T16:59:59.000Z'))).toBe('upcoming');
    expect(getPollStatus(poll, new Date('2026-11-09T10:00:00.000Z'))).toBe('open');
    expect(getPollStatus(poll, new Date('2026-11-10T20:00:01.000Z'))).toBe('ended');
    expect(getPollStatus(poll, new Date(poll.closesAt))).toBe('ended');
  });

  it('requires exactly one active member choice for every active nomination', () => {
    const nominations = ['best-game', 'best-story'];
    const activeMembers = ['member-a', 'member-b'];

    expect(isCompleteBallot({ 'best-game': 'member-a', 'best-story': 'member-b' }, nominations, activeMembers)).toBe(true);
    expect(isCompleteBallot({ 'best-game': 'member-a' }, nominations, activeMembers)).toBe(false);
    expect(isCompleteBallot({ 'best-game': 'member-a', 'best-story': 'member-removed' }, nominations, activeMembers)).toBe(false);
    expect(isCompleteBallot({ 'best-game': 'member-a', 'best-story': 'member-b', unknown: 'member-a' }, nominations, activeMembers)).toBe(false);
  });

  it('reports ballot completion progress independently from the current step', () => {
    expect(getBallotProgress({ first: 'member-a', second: '', extra: 'member-b' }, ['first', 'second'])).toEqual({ completed: 1, total: 2, percent: 50 });
    expect(getBallotProgress({}, [])).toEqual({ completed: 0, total: 0, percent: 0 });
    expect(getBallotProgress({ first: 'member-a', second: 'inactive-member' }, ['first', 'second'], ['member-a'])).toEqual({ completed: 1, total: 2, percent: 50 });
  });

  it('breaks the remaining time into days, hours, minutes, and seconds', () => {
    expect(getCountdownParts('2026-11-09T12:00:00.000Z', new Date('2026-11-08T10:30:15.000Z'))).toEqual({ days: 1, hours: 1, minutes: 29, seconds: 45 });
    expect(getCountdownParts('2026-11-08T10:30:00.000Z', new Date('2026-11-08T10:30:15.000Z'))).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});
