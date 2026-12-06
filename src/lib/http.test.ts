import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonError } from './http';
import { HttpError } from './auth';
import { RequestSecurityError } from './request-security';

afterEach(() => vi.restoreAllMocks());
describe('safe API failures', () => {
  it('does not expose internal database errors or log their contents', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = jsonError(new Error('mongodb://secret:password@host/ballots'));
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.text()).not.toContain('password');
    expect(log).toHaveBeenCalledWith({ code: 'API_UNEXPECTED_ERROR' });
  });
  it('hides missing database configuration details', async () => {
    const response = jsonError(new Error('MONGODB_URI is missing. internal instructions'));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('MONGODB_URI');
  });
  it.each([401, 403, 409])('marks authorization and conflict errors %s private', (status: number) => {
    expect(jsonError(new HttpError(status, 'Denied')).headers.get('cache-control')).toBe('private, no-store');
  });
  it('preserves rate-limit retry information', () => {
    const response = jsonError(new RequestSecurityError(429, 'Limited', 15));
    expect(response.headers.get('retry-after')).toBe('15');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });
});
