import { describe, expect, it } from 'vitest';
import { isConfiguredGuild } from './discord-member';

describe('Discord guild checks', () => {
  it('accepts only interactions from the configured server', () => {
    expect(isConfiguredGuild('12345678901234567', '12345678901234567')).toBe(true);
    expect(isConfiguredGuild('12345678901234568', '12345678901234567')).toBe(false);
    expect(isConfiguredGuild(null, '12345678901234567')).toBe(false);
  });
});
