import type { ClientSession } from 'mongoose';
import { HttpError } from './auth';
import { PollSettings } from './models';

export async function lockPoll(session: ClientSession, ensure = false) {
  if (ensure) {
    await PollSettings.updateOne({ singleton: 'main' }, { $setOnInsert: { singleton: 'main' } }, { upsert: true, session });
  }
  return PollSettings.findOneAndUpdate(
    { singleton: 'main' },
    { $inc: { writeRevision: 1 } },
    { new: true, session },
  ).select('opensAt closesAt writeRevision +publishedResults').lean();
}

export function assertPollEditable(poll: { publishedResults?: unknown } | null) {
  if (poll?.publishedResults != null) throw new HttpError(409, 'Настройки опубликованного голосования заблокированы.');
}
