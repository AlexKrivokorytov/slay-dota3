import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '@/lib/auth';

type Role = 'guest' | 'member' | 'departed' | 'admin';
const identity = vi.hoisted(() => ({ role: 'guest' as Role }));
vi.mock('@/lib/auth', async (original) => ({
  ...await original<typeof import('@/lib/auth')>(),
  requireMember: async () => {
    if (identity.role !== 'member') throw new HttpError(identity.role === 'departed' ? 403 : 401, 'Denied');
    return { userId: 'test-user', discordId: '12345678901234567' };
  },
  requireAdmin: async () => {
    if (identity.role !== 'admin') throw new HttpError(401, 'Denied');
    return { userId: 'admin', role: 'admin' };
  },
}));

import { GET as admin } from './admin/route';
import { PUT as settings } from './admin/settings/route';
import { POST as nominations } from './admin/nominations/route';
import { PATCH as moderation } from './admin/suggestions/[id]/route';
import { PUT as draft } from './vote/draft/route';
import { POST as submit } from './vote/submit/route';
import { GET as state } from './vote/state/route';
import { GET as members } from './members/route';
import { POST as suggestions } from './suggestions/route';

interface RouteCase { name: string; role: 'member' | 'admin'; call(request: Request): Promise<Response> }
const routes: RouteCase[] = [
  { name: 'admin', role: 'admin', call: admin },
  { name: 'settings', role: 'admin', call: settings },
  { name: 'nominations', role: 'admin', call: nominations },
  { name: 'moderation', role: 'admin', call: (request) => moderation(request, { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) }) },
  { name: 'draft', role: 'member', call: draft }, { name: 'submit', role: 'member', call: submit },
  { name: 'state', role: 'member', call: state }, { name: 'members', role: 'member', call: members },
  { name: 'suggestions', role: 'member', call: suggestions },
];

describe('closed API role matrix', () => {
  beforeEach(() => { process.env.APP_URL = 'https://vote.test'; });
  for (const route of routes) {
    for (const role of ['guest', 'member', 'departed', 'admin'] as const) {
      if (role === route.role) continue;
      it(`${route.name} denies ${role} before database operations`, async () => {
        identity.role = role;
        const response = await route.call(new Request('https://vote.test/api', { method: 'POST', headers: { origin: 'https://vote.test' } }));
        expect([401, 403]).toContain(response.status);
        expect(response.headers.get('cache-control')).toBe('private, no-store');
      });
    }
  }
});
