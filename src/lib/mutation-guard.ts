import { requireAdmin } from './auth';
import { assertSameOrigin, enforceRateLimit, getClientIp } from './request-security';

export interface MutationGuardDependencies {
  assertOrigin(request: Request): void;
  authenticate(): Promise<void>;
  clientIp(request: Request): string;
  limit(key: string, count: number, windowMs: number): Promise<void>;
}

export class MutationGuard {
  constructor(private readonly dependencies: MutationGuardDependencies) {}

  async authorize(request: Request): Promise<void> {
    this.dependencies.assertOrigin(request);
    await this.dependencies.authenticate();
    await this.dependencies.limit(`admin-write:${this.dependencies.clientIp(request)}`, 60, 60_000);
  }
}

export function createAdminMutationGuard(): MutationGuard {
  return new MutationGuard({
    assertOrigin: assertSameOrigin,
    authenticate: async () => { await requireAdmin(); },
    clientIp: getClientIp,
    limit: enforceRateLimit,
  });
}
