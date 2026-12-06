import 'server-only';

import mongoose, { type ClientSession } from 'mongoose';
import { HttpError, sha256 } from './auth';
import { connectToDatabase } from './db';
import { getPollStatus } from './domain';
import { DiscordMember, DiscordVote, Nomination, PollSettings } from './models';
import { lockPoll } from './poll-lock';
import { publishedResultsSchema, storedResultsSchema, type AdminResultsNomination } from './results-contract';
import { rankCandidates } from './results-ranking';

const currentTime = () => new Date();
type Count = { nominationId: string; candidateId: string; votes: number };

async function tally(session: ClientSession): Promise<AdminResultsNomination[]> {
  const nominations = await Nomination.find({ active: true }).select('title').sort({ sortOrder: 1, createdAt: 1, _id: 1 }).session(session).lean();
  const ids = nominations.map((nomination) => String(nomination._id));
  if (!ids.length) return [];

  const counts = await DiscordVote.aggregate<Count>([
    { $project: { _id: 0, choice: { $objectToArray: '$choices' } } },
    { $unwind: '$choice' },
    { $match: { 'choice.k': { $in: ids }, 'choice.v': { $type: 'string' } } },
    { $group: { _id: { nominationId: '$choice.k', candidateId: '$choice.v' }, votes: { $sum: 1 } } },
    { $project: { _id: 0, nominationId: '$_id.nominationId', candidateId: '$_id.candidateId', votes: 1 } },
  ]).session(session);
  const byNomination = new Map<string, Count[]>();
  for (const count of counts) {
    const group = byNomination.get(count.nominationId) ?? [];
    group.push(count);
    byNomination.set(count.nominationId, group);
  }

  const ranked = nominations.map((nomination) => {
    const id = String(nomination._id);
    return { id, title: nomination.title, candidates: rankCandidates(byNomination.get(id) ?? []) };
  });
  const candidateIds = [...new Set(ranked.flatMap(({ candidates }) => candidates.map(({ candidateId }) => candidateId)))];
  const profiles = await DiscordMember.find({ discordId: { $in: candidateIds } }).select('discordId nickname avatarUrl').session(session).lean();
  const byId = new Map(profiles.map((profile) => [profile.discordId, profile]));

  return ranked.map(({ candidates, ...nomination }) => ({
    ...nomination,
    candidates: candidates.map(({ rank, candidateId, votes }) => {
      const profile = byId.get(candidateId);
      const url = profile?.avatarUrl;
      return { rank, votes, nickname: profile?.nickname ?? 'Участник Discord', avatarUrl: url?.startsWith('https://cdn.discordapp.com/') ? url : null };
    }),
  }));
}

function tallyVersion(revision: number, nominations: AdminResultsNomination[]) {
  return sha256(JSON.stringify([revision, nominations]));
}

export async function getPublicResults(clock = currentTime) {
  await connectToDatabase();
  const poll = await PollSettings.findOne({ singleton: 'main' }).select('opensAt closesAt +publishedResults').lean();
  if (poll?.publishedResults != null) return publishedResultsSchema.parse(poll.publishedResults);
  return { status: poll && getPollStatus(poll, clock()) === 'ended' ? 'ended' as const : 'pending' as const };
}

export async function getAdminResults(clock = currentTime) {
  await connectToDatabase();
  return mongoose.connection.transaction(async (session) => {
    const poll = await PollSettings.findOne({ singleton: 'main' }).select('opensAt closesAt writeRevision +publishedResults').session(session).lean();
    if (poll?.publishedResults != null) return storedResultsSchema.parse(poll.publishedResults);
    if (!poll?.closesAt || getPollStatus(poll, clock()) !== 'ended') return { status: 'pending' as const };
    const nominations = await tally(session);
    return { status: 'preview' as const, nominations, version: tallyVersion(poll.writeRevision ?? 0, nominations) };
  }, { readConcern: { level: 'snapshot' } });
}

export async function publishResults(version: string, clock = currentTime) {
  await connectToDatabase();
  return mongoose.connection.transaction(async (session) => {
    const poll = await lockPoll(session);
    if (poll?.publishedResults != null) return publishedResultsSchema.parse(poll.publishedResults);
    const now = clock();
    if (!poll?.closesAt || getPollStatus(poll, now) !== 'ended') throw new HttpError(409, 'Дождитесь окончания голосования.');
    const nominations = await tally(session);
    if (tallyVersion((poll.writeRevision ?? 1) - 1, nominations) !== version) {
      throw new HttpError(409, 'Итоги изменились. Обновите просмотр и подтвердите публикацию снова.');
    }

    const snapshot = storedResultsSchema.parse({ status: 'published', nominations, publishedAt: now.toISOString() });
    await PollSettings.updateOne({ _id: poll._id }, { $set: { publishedResults: snapshot } }, { session });
    return publishedResultsSchema.parse(snapshot);
  }, { readConcern: { level: 'snapshot' } });
}
