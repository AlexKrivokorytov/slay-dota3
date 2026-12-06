import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth', () => ({ requireMember: async () => ({ userId: 'user-1' }) }));
vi.mock('@/lib/db', () => ({ connectToDatabase: async (): Promise<void> => undefined }));
const choices = { '507f1f77bcf86cd799439011': '12345678901234567' };
vi.mock('@/lib/models', () => ({
  VoteDraft: { findOne: () => ({ lean: async () => ({ choices, revision: 5 }) }) },
  DiscordVote: { findOne: () => ({ select: () => ({ lean: async () => ({ submittedAt: new Date('2026-11-12T12:00:00Z'), choices }) }) }) },
  Suggestion: { find: () => ({ sort: () => ({ select: () => ({ lean: async () => [] }) }) }) },
}));

import { GET } from './route';

describe('submitted ballot privacy', () => {
  it('never returns legacy drafts or selected candidates after submission', async () => {
    const response = await GET();
    const data: unknown = await response.json();
    expect(data).toEqual({ draft: null, vote: { submittedAt: '2026-11-12T12:00:00.000Z' }, suggestions: [] });
    expect(JSON.stringify(data)).not.toContain('12345678901234567');
  });
});
