import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertProductionConfiguration } from './runtime-config';

describe('production runtime configuration', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('requires the trusted Render client IP header in production', () => {
    vi.stubEnv('TRUSTED_PROXY_HEADER', undefined);
    expect(() => assertProductionConfiguration('production', undefined)).toThrow('TRUSTED_PROXY_HEADER');
  });

  it('rejects unsupported trusted proxy headers in production', () => {
    expect(() => assertProductionConfiguration('production', 'x-forwarded-for')).toThrow('TRUSTED_PROXY_HEADER');
  });

  it('does not require a proxy header in development', () => {
    expect(() => assertProductionConfiguration('development', undefined)).not.toThrow();
  });
});
