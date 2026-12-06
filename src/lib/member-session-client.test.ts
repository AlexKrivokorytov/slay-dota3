import { afterEach, expect, it, vi } from 'vitest';
import { memberSessionChanged, readMemberSession, subscribeToMemberSession } from './member-session-client';

const user = { id: 'member', nickname: 'Member', avatarUrl: null };

afterEach(() => {
  memberSessionChanged();
  vi.unstubAllGlobals();
});

it('shares only pending reads and asks the server again after settlement', async () => {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ user }));
  vi.stubGlobal('fetch', fetcher);

  const first = readMemberSession();
  expect(readMemberSession()).toBe(first);
  expect(await first).toEqual(user);
  expect(fetcher).toHaveBeenCalledWith('/api/auth/me', expect.objectContaining({ cache: 'no-store' }));
  expect(await readMemberSession()).toEqual(user);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('aborts stale reads and signals subscribers after a session change', async () => {
  let release: (response: Response) => void = () => undefined;
  const fetcher = vi.fn<typeof fetch>()
    .mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }))
    .mockImplementationOnce(async () => Response.json({ user: null }));
  vi.stubGlobal('fetch', fetcher);
  const changed = vi.fn<() => void>();
  const unsubscribe = subscribeToMemberSession(changed);
  try {
    const stale = readMemberSession();
    const signal = fetcher.mock.calls[0]?.[1]?.signal;
    memberSessionChanged();
    expect(signal?.aborted).toBe(true);
    expect(changed).toHaveBeenCalledOnce();
    await expect(readMemberSession()).resolves.toBeNull();
    release(Response.json({ user }));
    await expect(stale).rejects.toMatchObject({ name: 'AbortError' });
  } finally {
    unsubscribe();
  }
});
