import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ballotChoicesSchema } from '@/lib/ballot-schema';
import { requireMember } from '@/lib/auth';
import { jsonError, readJson } from '@/lib/http';
import { validateAndCreateVote } from '@/lib/voting';
import { assertSameOrigin, enforceRateLimit } from '@/lib/request-security';

const schema = z.object({ choices: ballotChoicesSchema });

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const member = await requireMember();
    await enforceRateLimit(`submit:${member.userId}`, 5, 60_000);
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) return NextResponse.json({ error: 'Некорректный бюллетень.' }, { status: 400 });
    await validateAndCreateVote(member.userId, parsed.data.choices);
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
