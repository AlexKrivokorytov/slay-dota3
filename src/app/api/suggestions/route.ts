import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMember } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import { Suggestion } from '@/lib/models';
import { jsonError, readJson } from '@/lib/http';
import { assertSameOrigin, enforceRateLimit } from '@/lib/request-security';

const schema = z.object({ title: z.string().trim().min(3).max(150), description: z.string().trim().max(2000).default('') });

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { userId } = await requireMember();
    await enforceRateLimit(`suggestion:${userId}`, 3, 24 * 60 * 60_000);
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) return NextResponse.json({ error: 'Проверьте название и описание.' }, { status: 400 });
    await connectToDatabase();
    const suggestion = await Suggestion.create({ ...parsed.data, userId });
    return NextResponse.json({ ok: true, id: String(suggestion._id) }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
