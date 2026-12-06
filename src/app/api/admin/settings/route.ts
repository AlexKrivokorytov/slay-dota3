import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminMutationGuard } from '@/lib/mutation-guard';
import { connectToDatabase } from '@/lib/db';
import { PollSettings } from '@/lib/models';
import { jsonError, readJson } from '@/lib/http';
import { invalidatePublicBallot } from '@/lib/voting';

const dateSchema = z.string().datetime().nullable();
const schema = z.object({
  title: z.string().trim().min(3).max(150),
  description: z.string().max(2000),
  opensAt: dateSchema,
  closesAt: dateSchema,
});

export async function PUT(request: Request) {
  try {
    await createAdminMutationGuard().authorize(request);
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) return NextResponse.json({ error: 'Проверьте настройки голосования.' }, { status: 400 });
    if (parsed.data.opensAt && parsed.data.closesAt && new Date(parsed.data.closesAt) <= new Date(parsed.data.opensAt)) {
      return NextResponse.json({ error: 'Дата закрытия должна быть позже даты открытия.' }, { status: 400 });
    }
    await connectToDatabase();
    await PollSettings.findOneAndUpdate({ singleton: 'main' }, { $set: parsed.data, $setOnInsert: { singleton: 'main' } }, { upsert: true, new: true, runValidators: true });
    invalidatePublicBallot();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
