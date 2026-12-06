import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminMutationGuard } from '@/lib/mutation-guard';
import { connectToDatabase } from '@/lib/db';
import { DiscordMember, Nomination } from '@/lib/models';
import { jsonError, readJson } from '@/lib/http';
import { invalidatePublicBallot } from '@/lib/voting';

const schema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  title: z.string().trim().min(3).max(150),
  description: z.string().max(1000).default(''),
  featuredIds: z.array(z.string().regex(/^\d{17,20}$/)).length(5).refine((ids) => new Set(ids).size === ids.length),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
});

export async function POST(request: Request) {
  try {
    await createAdminMutationGuard().authorize(request);
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) return NextResponse.json({ error: 'Укажите название и пять разных участников.' }, { status: 400 });
    await connectToDatabase();
    const activeMembers = await DiscordMember.countDocuments({ discordId: { $in: parsed.data.featuredIds }, active: true });
    if (activeMembers !== 5) return NextResponse.json({ error: 'Все пять кандидатов должны быть активными участниками Discord.' }, { status: 400 });
    const { id, ...fields } = parsed.data;
    const nomination = id
      ? await Nomination.findByIdAndUpdate(id, { $set: fields }, { new: true, runValidators: true })
      : await Nomination.create(fields);
    if (!nomination) return NextResponse.json({ error: 'Номинация не найдена.' }, { status: 404 });
    invalidatePublicBallot();
    return NextResponse.json({ ok: true, id: String(nomination._id) });
  } catch (error) {
    return jsonError(error);
  }
}
