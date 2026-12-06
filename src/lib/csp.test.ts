import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy } from './csp';

describe('content security policy', () => {
  it('uses a per-request nonce instead of allowing inline scripts in production', () => {
    const policy = buildContentSecurityPolicy('random-nonce', false);
    expect(policy).toContain("script-src 'self' 'nonce-random-nonce' 'strict-dynamic'");
    expect(policy).not.toContain("script-src 'self' 'unsafe-inline'");
  });

  it('allows eval only in development and keeps the required third-party image hosts', () => {
    const policy = buildContentSecurityPolicy('random-nonce', true);
    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain('https://cdn.discordapp.com');
    expect(policy).toContain("font-src 'self'");
    expect(policy).not.toContain('fonts.gstatic.com');
    expect(policy).toContain("style-src 'self' 'unsafe-inline'");
    expect(policy).not.toContain('fonts.googleapis.com');
  });
});
