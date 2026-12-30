import { NextResponse } from 'next/server';
import { requireMember } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import { DiscordMember } from '@/lib/models';
import { escapeRegex, jsonError } from '@/lib/http';
import { enforceRateLimit } from '@/lib/request-security';

export async function GET(request: Request) {
  try {
    const member = await requireMember();
    await enforceRateLimit(`members:${member.userId}`, 30, 60_000);
    await connectToDatabase();
    const params = new URL(request.url).searchParams;
    const ids = params.get('ids')?.split(',').filter(Boolean).slice(0, 100);
    const query = params.get('q')?.trim().slice(0, 80) ?? '';
    const filter = ids?.length
      ? { discordId: { $in: ids }, active: true }
      : query
        ? { active: true, $or: [{ nickname: { $regex: escapeRegex(query), $options: 'i' } }, { username: { $regex: escapeRegex(query), $options: 'i' } }] }
        : { active: true };
    const members = await DiscordMember.find(filter).select('discordId nickname username avatarUrl').sort({ nickname: 1 }).limit(ids?.length ? 100 : 30).lean();
    return NextResponse.json({ members }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
