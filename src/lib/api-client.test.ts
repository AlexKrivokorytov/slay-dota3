import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseApiResponse, requestApi } from './api-client';
import { okSchema, draftSchema, draftSavedSchema } from './api-contracts';

afterEach(() => vi.unstubAllGlobals());
describe('API response boundaries', () => {
  it('validates successful responses and draft conflicts', async () => {
    await expect(parseApiResponse(Response.json({ ok: true }), okSchema)).resolves.toEqual({ ok: true });
    await expect(parseApiResponse(Response.json({ saved: false, revision: 7 }), draftSavedSchema)).resolves.toEqual({ saved: false, revision: 7 });
  });
  it('distinguishes malformed JSON, invalid contracts and HTTP errors', async () => {
    await expect(parseApiResponse(new Response('{'), okSchema)).rejects.toMatchObject({ kind: 'format' });
    await expect(parseApiResponse(Response.json({ ok: 'yes' }), okSchema)).rejects.toMatchObject({ kind: 'format' });
    await expect(parseApiResponse(Response.json({ error: 'Denied' }, { status: 403 }), okSchema)).rejects.toMatchObject({ kind: 'http', status: 403 });
  });
  it('distinguishes network failure from cancellation', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('network')).mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestApi('/api', okSchema)).rejects.toMatchObject({ kind: 'network' });
    await expect(requestApi('/api', okSchema)).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('rejects corrupted local draft data', () => {
    expect(draftSchema.safeParse({ choices: { bad: 'invalid' }, revision: '7' }).success).toBe(false);
    expect(draftSchema.safeParse(null).success).toBe(false);
  });
});
