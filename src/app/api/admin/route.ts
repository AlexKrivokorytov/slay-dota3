import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import { DiscordMember, Nomination, PollSettings, Suggestion } from '@/lib/models';
import { jsonError } from '@/lib/http';
import { presentPollCopy } from '@/lib/poll-copy';

export async function GET() {
  try {
    await requireAdmin();
    await connectToDatabase();
    const [settings, nominations, members, suggestions] = await Promise.all([
      PollSettings.findOneAndUpdate({ singleton: 'main' }, { $setOnInsert: { singleton: 'main' } }, { upsert: true, new: true }).lean(),
      Nomination.find().sort({ sortOrder: 1, createdAt: 1 }).lean(),
      DiscordMember.find({ active: true }).select('discordId nickname username avatarUrl').sort({ nickname: 1 }).limit(1000).lean(),
      Suggestion.find().sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    return NextResponse.json({
      settings: settings ? presentPollCopy({
        title: settings.title, description: settings.description, opensAt: settings.opensAt, closesAt: settings.closesAt,
      }) : null,
      nominations: nominations.map((item) => ({ ...item, id: String(item._id) })),
      members,
      suggestions: suggestions.map((item) => ({ ...item, id: String(item._id) })),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
