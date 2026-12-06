import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSession } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import { jsonError, readJson } from '@/lib/http';
import { DiscordAccount, DiscordCode, DiscordMember } from '@/lib/models';
import { assertSameOrigin, enforceRateLimit, getClientIp } from '@/lib/request-security';

const inputSchema = z.object({ code: z.string().trim().regex(/^[a-fA-F0-9]{32}$/) });

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(`redeem:${getClientIp(request)}`, 10, 10 * 60_000);
    const input = inputSchema.safeParse(await readJson(request));
    if (!input.success) return NextResponse.json({ error: 'Введите 32-символьный код из Discord.' }, { status: 400 });
    await connectToDatabase();
    const code = await DiscordCode.findOneAndDelete({
      codeHash: createHash('sha256').update(input.data.code.toLowerCase()).digest('hex'),
      expiresAt: { $gt: new Date() },
    }).lean();
    if (!code) return NextResponse.json({ error: 'Код неверен, истёк или уже использован.' }, { status: 400 });
    const member = await DiscordMember.findOne({ discordId: code.discordId, active: true }).lean();
    if (!member) return NextResponse.json({ error: 'Участник больше не состоит на сервере.' }, { status: 403 });
    let account = await DiscordAccount.findOne({ discordId: member.discordId }).lean();
    if (!account) {
      try {
        account = (await DiscordAccount.create({ discordId: member.discordId })).toObject();
      } catch {
        account = await DiscordAccount.findOne({ discordId: member.discordId }).lean();
      }
    }
    if (!account) throw new Error('Unable to create Discord account');
    await createSession(account.userId, 'member');
    return NextResponse.json({ ok: true, nickname: member.nickname }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
