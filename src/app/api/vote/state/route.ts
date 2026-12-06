import { NextResponse } from 'next/server';
import { requireMember } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db';
import { DiscordVote, Suggestion, VoteDraft } from '@/lib/models';
import { jsonError } from '@/lib/http';

export async function GET() {
  try {
    const { userId } = await requireMember();
    await connectToDatabase();
    const [draft, vote, suggestions] = await Promise.all([
      VoteDraft.findOne({ userId }).lean(),
      DiscordVote.findOne({ userId }).select('submittedAt').lean(),
      Suggestion.find({ userId }).sort({ createdAt: -1 }).select('title status createdAt').lean(),
    ]);
    return NextResponse.json({
      draft: !vote && draft ? { choices: draft.choices, revision: draft.revision } : null,
      vote: vote ? { submittedAt: vote.submittedAt } : null,
      suggestions: suggestions.map((suggestion) => ({ id: String(suggestion._id), title: suggestion.title, status: suggestion.status })),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
