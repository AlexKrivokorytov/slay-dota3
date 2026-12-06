import { describe, expect, it } from 'vitest';
import { DiscordVote } from './models';

describe('private vote model', () => {
  it('excludes ballot choices from queries unless explicitly requested', () => {
    expect(DiscordVote.schema.path('choices').options.select).toBe(false);
  });
});
