import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ballotChoicesSchema } from '@/lib/ballot-schema';
import { requireMember } from '@/lib/auth';
import { jsonError, readJson } from '@/lib/http';
import { saveDraft } from '@/lib/voting';
import { assertSameOrigin, enforceRateLimit } from '@/lib/request-security';

const schema = z.object({ choices: ballotChoicesSchema, revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) });

export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const member = await requireMember();
    await enforceRateLimit(`draft:${member.userId}`, 20, 60_000);
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) return NextResponse.json({ error: 'Некорректный черновик.' }, { status: 400 });
    return NextResponse.json(await saveDraft(member.userId, parsed.data.choices, parsed.data.revision), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
