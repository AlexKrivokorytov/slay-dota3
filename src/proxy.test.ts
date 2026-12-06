import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from './proxy';

describe('private API cache boundaries', () => {
  it.each(['/api/vote/state', '/api/admin', '/api/auth/redeem', '/api/members', '/api/public/discord/issue-code'])('prevents caching %s before the handler executes', (path: string) => {
    expect(proxy(new NextRequest('https://vote.test' + path)).headers.get('cache-control')).toBe('private, no-store');
  });
  it('leaves public ballot cache policy to its handler', () => {
    expect(proxy(new NextRequest('https://vote.test/api/vote')).headers.has('cache-control')).toBe(false);
  });
});
