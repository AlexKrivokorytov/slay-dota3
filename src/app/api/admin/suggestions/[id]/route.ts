import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminMutationGuard } from '@/lib/mutation-guard';
import { connectToDatabase } from '@/lib/db';
import { Suggestion } from '@/lib/models';
import { jsonError, readJson } from '@/lib/http';

const schema = z.object({ status: z.enum(['approved', 'rejected']) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await createAdminMutationGuard().authorize(request);
    const { id } = await context.params;
    if (!/^[a-f\d]{24}$/i.test(id)) return NextResponse.json({ error: 'Некорректный ID.' }, { status: 400 });
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) return NextResponse.json({ error: 'Некорректный статус.' }, { status: 400 });
    await connectToDatabase();
    const result = await Suggestion.updateOne({ _id: id, status: 'pending' }, { $set: { status: parsed.data.status } });
    if (!result.matchedCount) return NextResponse.json({ error: 'Предложение уже обработано или не найдено.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
