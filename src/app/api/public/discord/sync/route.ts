import { NextResponse } from 'next/server';
import { z } from 'zod';
import { connectToDatabase } from '@/lib/db';
import { DiscordMember } from '@/lib/models';
import { jsonError } from '@/lib/http';
import { enforceRateLimit, readLimitedJson } from '@/lib/request-security';
import { invalidatePublicBallot } from '@/lib/voting';
import { canDeactivateUnseen } from '@/lib/roster-guard';
import { isBotApiRequestAuthorized } from '@/lib/bot-api-auth';

const memberSchema = z.object({
  discordId: z.string().regex(/^\d{17,20}$/),
  nickname: z.string().trim().min(1).max(100),
  username: z.string().trim().min(1).max(100),
  avatarUrl: z.string().url().max(500).refine((url) => url.startsWith('https://cdn.discordapp.com/')).nullable(),
});
const inputSchema = z.object({
  guildId: z.string().regex(/^\d{17,20}$/),
  syncId: z.string().uuid(),
  complete: z.boolean().default(false),
  members: z.array(memberSchema).max(500),
});

export async function POST(request: Request) {
  try {
    if (!isBotApiRequestAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    await enforceRateLimit('discord-sync', 30, 60_000);
    const payload = await readLimitedJson(request, 200_000);
    const body = inputSchema.safeParse(payload);
    if (!body.success || body.data.guildId !== process.env.DISCORD_GUILD_ID) {
      return NextResponse.json({ error: 'Invalid roster payload' }, { status: 400 });
    }
    await connectToDatabase();
    const now = new Date();
    if (body.data.members.length) {
      await DiscordMember.bulkWrite(body.data.members.map((member) => ({
        updateOne: {
          filter: { discordId: member.discordId },
          update: { $set: { ...member, active: true, syncId: body.data.syncId, updatedAt: now } },
          upsert: true,
        },
      })), { ordered: false });
    }
    if (body.data.complete) {
      const [seen, unseen] = await Promise.all([
        DiscordMember.countDocuments({ syncId: body.data.syncId, active: true }),
        DiscordMember.countDocuments({ syncId: { $ne: body.data.syncId }, active: true }),
      ]);
      if (canDeactivateUnseen(seen, unseen)) {
        await DiscordMember.updateMany({ syncId: { $ne: body.data.syncId }, active: true }, { $set: { active: false, updatedAt: now } });
      } else {
        console.warn({ code: 'ROSTER_DEACTIVATION_SKIPPED', seen, unseen });
      }
    }
    invalidatePublicBallot();
    return NextResponse.json({ ok: true, count: body.data.members.length, complete: body.data.complete });
  } catch (error) {
    return jsonError(error);
  }
}
