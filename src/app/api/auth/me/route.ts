import { NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import { DiscordAccount, DiscordMember } from '@/lib/models';

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session || session.role !== 'member') return NextResponse.json({ user: null }, { headers: { 'Cache-Control': 'private, no-store' } });
    await connectToDatabase();
    const account = await DiscordAccount.findOne({ userId: session.userId }).lean();
    const member = account ? await DiscordMember.findOne({ discordId: account.discordId, active: true }).select('nickname avatarUrl').lean() : null;
    return NextResponse.json({ user: member ? { id: session.userId, nickname: member.nickname, avatarUrl: member.avatarUrl } : null }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ user: null }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
}
