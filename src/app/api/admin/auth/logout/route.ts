import { NextResponse } from 'next/server';
import { clearSession, requireAdmin } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { assertSameOrigin } from '@/lib/request-security';

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    await clearSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
