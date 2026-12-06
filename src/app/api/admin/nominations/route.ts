import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';
import { createAdminMutationGuard } from '@/lib/mutation-guard';
import { connectToDatabase } from '@/lib/db';
import { DiscordMember, Nomination } from '@/lib/models';
import { jsonError, readJson } from '@/lib/http';
import { invalidatePublicBallot } from '@/lib/voting';
import { assertPollEditable, lockPoll } from '@/lib/poll-lock';
import { HttpError } from '@/lib/auth';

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
    const { id, ...fields } = parsed.data;
    const nominationId = await mongoose.connection.transaction(async (session) => {
      assertPollEditable(await lockPoll(session, true));
      const activeMembers = await DiscordMember.countDocuments({ discordId: { $in: fields.featuredIds }, active: true }).session(session);
      if (activeMembers !== 5) throw new HttpError(400, 'Все пять кандидатов должны быть активными участниками Discord.');
      const nomination = id
        ? await Nomination.findByIdAndUpdate(id, { $set: fields }, { new: true, runValidators: true, session })
        : (await Nomination.create([fields], { session }))[0];
      if (!nomination) throw new HttpError(404, 'Номинация не найдена.');
      return String(nomination._id);
    });
    invalidatePublicBallot();
    return NextResponse.json({ ok: true, id: nominationId });
  } catch (error) {
    return jsonError(error);
  }
}
