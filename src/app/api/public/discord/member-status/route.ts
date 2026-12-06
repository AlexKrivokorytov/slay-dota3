import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AppSession, DiscordAccount, DiscordMember } from '@/lib/models';
import { connectToDatabase } from '@/lib/db';
import { invalidatePublicBallot } from '@/lib/voting';
import { jsonError } from '@/lib/http';
import { enforceRateLimit, readLimitedJson } from '@/lib/request-security';
import { isBotApiRequestAuthorized } from '@/lib/bot-api-auth';

const discordId = z.string().regex(/^\d{17,20}$/);
const inputSchema = z.discriminatedUnion('active', [
  z.object({ guildId: discordId, discordId, active: z.literal(false) }),
  z.object({
    guildId: discordId,
    discordId,
    active: z.literal(true),
    nickname: z.string().trim().min(1).max(100),
    username: z.string().trim().min(1).max(100),
    avatarUrl: z.string().url().max(500).refine((url) => url.startsWith('https://cdn.discordapp.com/')).nullable(),
  }),
]);

export async function POST(request: Request) {
  try {
    if (!isBotApiRequestAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const parsed = inputSchema.safeParse(await readLimitedJson(request));
    if (!parsed.success || parsed.data.guildId !== process.env.DISCORD_GUILD_ID) {
      return NextResponse.json({ error: 'Invalid member status request' }, { status: 400 });
    }

    await enforceRateLimit(`discord-member-status:${parsed.data.discordId}`, 60, 60_000);
    await connectToDatabase();
    const now = new Date();

    if (parsed.data.active) {
      const profile = {
        discordId: parsed.data.discordId,
        nickname: parsed.data.nickname,
        username: parsed.data.username,
        avatarUrl: parsed.data.avatarUrl,
      };
      await DiscordMember.findOneAndUpdate(
        { discordId: parsed.data.discordId },
        { $set: { ...profile, active: true, updatedAt: now } },
        { upsert: true, new: true, runValidators: true },
      );
    } else {
      await DiscordMember.updateOne(
        { discordId: parsed.data.discordId },
        { $set: { active: false, updatedAt: now } },
      );
      const account = await DiscordAccount.findOne({ discordId: parsed.data.discordId }).lean();
      if (account) await AppSession.deleteMany({ userId: account.userId, role: 'member' });
    }

    invalidatePublicBallot();
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
