import { describe, expect, it } from 'vitest';
import { isBotApiRequestAuthorized } from './bot-api-auth';

describe('bot API authorization', () => {
  it('accepts only an exact bearer token match', () => {
    const request = new Request('https://example.test', {
      headers: { authorization: 'Bearer bot-secret' },
    });

    expect(isBotApiRequestAuthorized(request, 'bot-secret')).toBe(true);
    expect(isBotApiRequestAuthorized(request, 'different-secret')).toBe(false);
  });

  it('rejects missing or malformed credentials', () => {
    expect(isBotApiRequestAuthorized(new Request('https://example.test'), 'bot-secret')).toBe(false);
    expect(isBotApiRequestAuthorized(new Request('https://example.test', {
      headers: { authorization: 'Basic bot-secret' },
    }), 'bot-secret')).toBe(false);
    expect(isBotApiRequestAuthorized(new Request('https://example.test', {
      headers: { authorization: 'Bearer bot-secret' },
    }), '')).toBe(false);
  });
});
