import { DiscordMember, Nomination, PollSettings } from '@/lib/models';
import { connectToDatabase } from '@/lib/db';
import { getPollStatus } from '@/lib/domain';
import { AsyncTtlCache } from '@/lib/async-ttl-cache';

async function loadPublicBallot() {
  await connectToDatabase();
  const settings = await PollSettings.findOne({ singleton: 'main' }).lean();
  const nominations = await Nomination.find({ active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const featuredIds = [...new Set(nominations.flatMap((nomination) => nomination.featuredIds))];
  const members = featuredIds.length
    ? await DiscordMember.find({ discordId: { $in: featuredIds }, active: true }).select('discordId nickname username avatarUrl').lean()
    : [];

  return {
    settings: settings ? {
      title: settings.title,
      description: settings.description,
      opensAt: settings.opensAt,
      closesAt: settings.closesAt,
    } : null,
    status: settings ? getPollStatus({ opensAt: settings.opensAt, closesAt: settings.closesAt }) : 'closed',
    nominations: nominations.map((nomination) => ({
      id: String(nomination._id),
      title: nomination.title,
      description: nomination.description,
      featuredIds: nomination.featuredIds,
    })),
    members,
  };
}

const publicBallotCache = new AsyncTtlCache<Awaited<ReturnType<typeof loadPublicBallot>>>();

export function getPublicBallot() {
  return publicBallotCache.get(loadPublicBallot, 10_000);
}

export function invalidatePublicBallot() {
  publicBallotCache.invalidate();
}

export { saveDraft, validateAndCreateVote } from './voting-actions';
