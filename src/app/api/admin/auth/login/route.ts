import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSession, verifyAdminPassword } from '@/lib/auth';
import { jsonError, readJson } from '@/lib/http';
import { assertSameOrigin, enforceRateLimit, getClientIp } from '@/lib/request-security';

const schema = z.object({ password: z.string().min(1).max(200) });

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(`admin-login:${getClientIp(request)}`, 5, 15 * 60_000);
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success || !(await verifyAdminPassword(parsed.data.password))) {
      return NextResponse.json({ error: 'Неверный пароль администратора.' }, { status: 401 });
    }
    await createSession('admin', 'admin');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
