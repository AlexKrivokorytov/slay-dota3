import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequestSecurityError, assertSameOrigin, createEnforceRateLimit, createRateLimitUpdatePipeline, getClientIp, readLimitedJson } from './request-security';

describe('request security', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('raises a 429 error when a named action exceeds its limit', async () => {
    const key = `test:${Math.random()}`;
    let count = 0;
    const enforce = createEnforceRateLimit(async () => ({ allowed: ++count <= 1, retryAfterSeconds: 1 }));
    await enforce(key, 1, 1_000, 0);
    await expect(enforce(key, 1, 1_000, 100)).rejects.toBeInstanceOf(RequestSecurityError);
    try {
      await enforce(key, 1, 1_000, 100);
    } catch (error) {
      expect(error).toMatchObject({ status: 429, retryAfterSeconds: 1 });
    }
  });

  it('rejects cross-origin and missing-origin mutations but permits same-origin requests', () => {
    expect(() => assertSameOrigin(new Request('https://vote.example/api', { method: 'POST', headers: { origin: 'https://vote.example' } }), 'https://vote.example')).not.toThrow();
    expect(() => assertSameOrigin(new Request('https://vote.example/api', { method: 'POST', headers: { origin: 'https://evil.example' } }), 'https://vote.example')).toThrow('Недопустимый источник запроса');
    expect(() => assertSameOrigin(new Request('https://vote.example/api', { method: 'POST' }), 'https://vote.example')).toThrow('Недопустимый источник запроса');
    expect(() => assertSameOrigin(new Request('https://vote.example/api', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } }), 'https://vote.example')).not.toThrow();
  });

  it('uses only an explicitly configured trusted proxy header', () => {
    vi.stubEnv('TRUSTED_PROXY_HEADER', undefined);
    const request = new Request('https://vote.example', { headers: { 'cf-connecting-ip': '203.0.113.4', 'x-forwarded-for': '198.51.100.2, 10.0.0.2' } });
    expect(getClientIp(request)).toBe('unknown');
    expect(getClientIp(request, { header: 'cf-connecting-ip' })).toBe('203.0.113.4');
    expect(getClientIp(request, { header: 'x-forwarded-for' })).toBe('unknown');
    expect(getClientIp(new Request('https://vote.example', { headers: { 'x-forwarded-for': '203.0.113.9' } }), { header: 'x-forwarded-for' })).toBe('unknown');
  });

  it('fails closed instead of sharing a global rate-limit bucket when production client IP is unavailable', () => {
    expect(() => getClientIp(new Request('https://vote.example'), { header: 'cf-connecting-ip' }, 'production'))
      .toThrowError(expect.objectContaining({ status: 503 }));
    expect(() => getClientIp(new Request('https://vote.example'), undefined, 'production'))
      .toThrowError(expect.objectContaining({ status: 503 }));
  });

  it('builds an atomic MongoDB fixed-window update that resets expired buckets', () => {
    const now = new Date('2026-11-11T12:00:00.000Z');
    const pipeline = createRateLimitUpdatePipeline(now, 60_000);
    expect(pipeline).toHaveLength(1);
    expect(pipeline[0]).toHaveProperty('$set.count.$cond');
    expect(pipeline[0]).toHaveProperty('$set.resetsAt.$cond');
    expect(pipeline[0]).toHaveProperty('$set.expiresAt.$cond');
    expect(JSON.stringify(pipeline)).toContain('2026-11-11T12:01:00.000Z');
  });

  it('parses JSON only within the configured byte limit', async () => {
    await expect(readLimitedJson(new Request('https://vote.example/api', { method: 'POST', body: JSON.stringify({ ok: true }) }), 32)).resolves.toEqual({ ok: true });
    await expect(readLimitedJson(new Request('https://vote.example/api', { method: 'POST', body: JSON.stringify({ value: 'x'.repeat(40) }) }), 32)).rejects.toThrow('слишком большой');
    await expect(readLimitedJson(new Request('https://vote.example/api', { method: 'POST', body: '{' }), 32)).rejects.toThrow('Некорректный JSON');
  });

  it('cancels an oversized streaming request without buffering the full body', async () => {
    let cancelled = false;
    let pulls = 0;
    let closing = false;
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulls < 2) {
          pulls += 1;
          controller.enqueue(new Uint8Array(20));
        } else if (!closing) {
          closing = true;
          closeTimer = setTimeout(() => controller.close(), 50);
        }
      },
      cancel() { cancelled = true; if (closeTimer) clearTimeout(closeTimer); },
    });
    const request = new Request('https://vote.example/api', { method: 'POST', body, duplex: 'half' } as RequestInit);
    await expect(readLimitedJson(request, 32)).rejects.toMatchObject({ status: 413 });
    expect(cancelled).toBe(true);
  });
});
