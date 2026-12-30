import { DiscordMember, Nomination, PollSettings } from '@/lib/models';
import { connectToDatabase } from '@/lib/db';
import { getPollStatus } from '@/lib/domain';
import { AsyncTtlCache } from '@/lib/async-ttl-cache';
import { presentPollCopy } from '@/lib/poll-copy';

const publicCacheTtlMs = 10_000;

async function loadPublicPollSettings() {
  await connectToDatabase();
  const settings = await PollSettings.findOne({ singleton: 'main' }).select('title description opensAt closesAt -_id').lean();
  return settings ? presentPollCopy({
    title: settings.title,
    description: settings.description,
    opensAt: settings.opensAt,
    closesAt: settings.closesAt,
  }) : null;
}

async function loadPublicCandidates() {
  await connectToDatabase();
  const nominations = await Nomination.find({ active: true }).select('title description featuredIds').sort({ sortOrder: 1, createdAt: 1 }).lean();
  const featuredIds = [...new Set(nominations.flatMap((nomination) => nomination.featuredIds))];
  const members = featuredIds.length
    ? await DiscordMember.find({ discordId: { $in: featuredIds }, active: true }).select('discordId nickname username avatarUrl -_id').lean()
    : [];

  return {
    nominations: nominations.map((nomination) => ({
      id: String(nomination._id),
      title: nomination.title,
      description: nomination.description,
      featuredIds: nomination.featuredIds,
    })),
    members,
  };
}

const publicSettingsCache = new AsyncTtlCache<Awaited<ReturnType<typeof loadPublicPollSettings>>>();
const publicCandidatesCache = new AsyncTtlCache<Awaited<ReturnType<typeof loadPublicCandidates>>>();

export function getPublicPollSettings() {
  return publicSettingsCache.get(loadPublicPollSettings, publicCacheTtlMs);
}

export async function getPublicBallot(clock = () => new Date()) {
  const [settings, candidates] = await Promise.all([
    getPublicPollSettings(),
    publicCandidatesCache.get(loadPublicCandidates, publicCacheTtlMs),
  ]);
  return { settings, status: settings ? getPollStatus(settings, clock()) : 'closed' as const, ...candidates };
}

export function invalidatePublicBallot() {
  publicCandidatesCache.invalidate();
}

export function invalidatePublicPollSettings() {
  publicSettingsCache.invalidate();
}

export { saveDraft, validateAndCreateVote } from './voting-actions';
