import { describe, expect, it } from 'vitest';
import { assertProductionConfiguration } from './runtime-config';

describe('production runtime configuration', () => {
  it('requires the trusted Render client IP header in production', () => {
    expect(() => assertProductionConfiguration('production', undefined)).toThrow('TRUSTED_PROXY_HEADER');
  });

  it('rejects unsupported trusted proxy headers in production', () => {
    expect(() => assertProductionConfiguration('production', 'x-forwarded-for')).toThrow('TRUSTED_PROXY_HEADER');
  });

  it('does not require a proxy header in development', () => {
    expect(() => assertProductionConfiguration('development', undefined)).not.toThrow();
  });
});
