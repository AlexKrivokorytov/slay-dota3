import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { connectToDatabase } from '@/lib/db';
import { jsonError, readJson } from '@/lib/http';
import { DiscordCode, DiscordMember } from '@/lib/models';
import { enforceRateLimit } from '@/lib/request-security';
import { isBotApiRequestAuthorized } from '@/lib/bot-api-auth';

const inputSchema = z.object({
  guildId: z.string().regex(/^\d{17,20}$/),
  discordId: z.string().regex(/^\d{17,20}$/),
  nickname: z.string().trim().min(1).max(100),
  username: z.string().trim().min(1).max(100),
  avatarUrl: z.string().url().max(500).refine((url) => url.startsWith('https://cdn.discordapp.com/')).nullable(),
});

export async function POST(request: Request) {
  try {
    if (!isBotApiRequestAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = inputSchema.safeParse(await readJson(request));
    if (!body.success || body.data.guildId !== process.env.DISCORD_GUILD_ID) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }
    await enforceRateLimit(`issue-code:${body.data.discordId}`, 2, 60_000);
    await connectToDatabase();
    const member = await DiscordMember.findOneAndUpdate(
      { discordId: body.data.discordId },
      { $set: { nickname: body.data.nickname, username: body.data.username, avatarUrl: body.data.avatarUrl, active: true, updatedAt: new Date() } },
      { upsert: true, new: true, runValidators: true },
    ).lean();
    const since = new Date(Date.now() - 60_000);
    if (await DiscordCode.exists({ discordId: member.discordId, createdAt: { $gt: since } })) {
      return NextResponse.json({ error: 'Wait one minute before requesting another code' }, { status: 429 });
    }
    await DiscordCode.deleteMany({ discordId: member.discordId });
    const code = randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    await DiscordCode.create({ codeHash: createHash('sha256').update(code).digest('hex'), discordId: member.discordId, expiresAt });
    return NextResponse.json({ code, expiresAt }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
