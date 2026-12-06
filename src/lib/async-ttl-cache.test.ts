import { describe, expect, it } from 'vitest';
import { AsyncTtlCache } from './async-ttl-cache';

describe('AsyncTtlCache', () => {
  it('reuses a fresh value and reloads it after expiration', async () => {
    const cache = new AsyncTtlCache<number>();
    let value = 1;
    const load = async () => value;
    expect(await cache.get(load, 1_000, 0)).toBe(1);
    value = 2;
    expect(await cache.get(load, 1_000, 500)).toBe(1);
    expect(await cache.get(load, 1_000, 1_001)).toBe(2);
  });

  it('serves the last value when a refresh fails', async () => {
    const cache = new AsyncTtlCache<number>();
    await cache.get(async () => 7, 1_000, 0);
    expect(await cache.get(async () => { throw new Error('database unavailable'); }, 1_000, 1_001)).toBe(7);
  });

  it('stops serving stale values after one additional cache lifetime', async () => {
    const cache = new AsyncTtlCache<number>();
    await cache.get(async () => 7, 1_000, 0);
    await expect(cache.get(async () => { throw new Error('database unavailable'); }, 1_000, 2_001))
      .rejects.toThrow('database unavailable');
  });

  it('coalesces concurrent cache misses', async () => {
    const cache = new AsyncTtlCache<number>();
    let calls = 0;
    const load = async () => { calls += 1; return 4; };
    expect(await Promise.all([cache.get(load, 1_000, 0), cache.get(load, 1_000, 0)])).toEqual([4, 4]);
    expect(calls).toBe(1);
  });

  it('can be invalidated explicitly', async () => {
    const cache = new AsyncTtlCache<number>();
    await cache.get(async () => 1, 1_000, 0);
    cache.invalidate();
    expect(await cache.get(async () => 2, 1_000, 1)).toBe(2);
  });

  it('does not refill the cache from a read started before invalidation', async () => {
    const cache = new AsyncTtlCache<number>();
    let finishOld: (result: number) => void = () => undefined;
    const old = cache.get(() => new Promise((resolve) => { finishOld = resolve; }), 1_000, 0);
    await Promise.resolve();
    cache.invalidate();
    const fresh = cache.get(async () => 2, 1_000, 1);
    finishOld(1);
    await expect(old).resolves.toBe(1);
    await expect(fresh).resolves.toBe(2);
    await expect(cache.get(async () => 3, 1_000, 2)).resolves.toBe(2);
  });

  it('does not fall back to an explicitly invalidated snapshot', async () => {
    const cache = new AsyncTtlCache<number>();
    await cache.get(async () => 1, 1_000, 0);
    cache.invalidate();
    await expect(cache.get(async () => { throw new Error('unavailable'); }, 1_000, 3)).rejects.toThrow('unavailable');
  });
});
