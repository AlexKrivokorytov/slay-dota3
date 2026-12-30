import { describe, expect, it, vi } from 'vitest';
import { createSerialQueue, retryTransientRequest, startBotServices, normalizeBotAppUrl, botFailureDetails } from './bot-operations';
import { ApiClientError } from './api-client';

it('normalizes trailing slashes and whitespace without changing the configured origin', () => {
  expect(normalizeBotAppUrl('  https://vote.example.test///\u00a0')).toBe('https://vote.example.test');
  expect(normalizeBotAppUrl('http://localhost:3000/')).toBe('http://localhost:3000');
  expect(() => normalizeBotAppUrl('https://user:password@vote.example.test/')).toThrow('APP_URL');
  expect(() => normalizeBotAppUrl('https://vote.example.test/unexpected')).toThrow('APP_URL');
});

it('reports fixed diagnostic fields without logging the response body or error message', () => {
  expect(botFailureDetails(new ApiClientError('http', 'sensitive body', 401))).toEqual({ kind: 'http', status: 401 });
  expect(botFailureDetails(new DOMException('sensitive URL', 'TimeoutError'))).toEqual({ kind: 'timeout' });
  expect(botFailureDetails(new Error('sensitive credentials'))).toEqual({ kind: 'error' });
});

describe('bot startup', () => {
  it('starts roster reconciliation immediately and recovers command registration', async () => {
    const calls: string[] = [];
    const register = async () => {
      calls.push('register');
      return new Response(null, { status: calls.length === 2 ? 503 : 200 });
    };
    expect(await startBotServices(() => { calls.push('roster'); }, register, async () => {})).toBe(true);
    expect(calls).toEqual(['roster', 'register', 'register']);
  });

  it('leaves reconciliation running when Discord denies registration', async () => {
    const roster = vi.fn<() => void>();
    const register = vi.fn(async () => new Response(null, { status: 403 }));
    expect(await startBotServices(roster, register)).toBe(false);
    expect(roster).toHaveBeenCalledOnce();
    expect(register).toHaveBeenCalledOnce();
  });
});

describe('bot transient request retries', () => {
  it('retries network errors and server errors with a bounded number of attempts', async () => {
    const request = vi.fn<() => Promise<Response>>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(new Response('temporary', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const wait = vi.fn(async () => undefined);

    const response = await retryTransientRequest(request, wait);

    expect(response.status).toBe(200);
    expect(request).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it('does not retry client errors and returns the response', async () => {
    const request = vi.fn(async () => new Response('bad request', { status: 400 }));
    const wait = vi.fn(async () => undefined);

    const response = await retryTransientRequest(request, wait);

    expect(response.status).toBe(400);
    expect(request).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it('honors a bounded Retry-After value for rate-limited requests', async () => {
    const request = vi.fn<() => Promise<Response>>()
      .mockResolvedValueOnce(new Response('slow down', { status: 429, headers: { 'Retry-After': '2' } }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const wait = vi.fn(async () => undefined);

    await retryTransientRequest(request, wait);

    expect(wait).toHaveBeenCalledWith(2_000);
  });

  it('stops after three failed attempts', async () => {
    const request = vi.fn(async () => new Response('temporary', { status: 503 }));
    const wait = vi.fn(async () => undefined);

    const response = await retryTransientRequest(request, wait);

    expect(response.status).toBe(503);
    expect(request).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);
  });
});

describe('bot Discord roster operation queue', () => {
  it('serializes member events with full roster syncs and continues after a failed operation', async () => {
    const enqueue = createSerialQueue();
    const order: string[] = [];

    const first = enqueue(async () => {
      order.push('sync-start');
      await Promise.resolve();
      order.push('sync-end');
      throw new Error('sync failed');
    });
    const second = enqueue(async () => { order.push('member-event'); return 'done'; });

    await expect(first).rejects.toThrow('sync failed');
    await expect(second).resolves.toBe('done');
    expect(order).toEqual(['sync-start', 'sync-end', 'member-event']);
  });
});
