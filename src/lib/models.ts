import { randomUUID } from 'node:crypto';
import mongoose, { Schema } from 'mongoose';

type MemberDoc = { discordId: string; nickname: string; username: string; avatarUrl: string | null; active: boolean; syncId: string | null; updatedAt: Date };
type CodeDoc = { codeHash: string; discordId: string; expiresAt: Date; createdAt: Date };
type AccountDoc = { discordId: string; userId: string; votingRevision: number };
type SessionDoc = { tokenHash: string; userId: string; role: 'member' | 'admin'; expiresAt: Date };
type NominationDoc = { title: string; description: string; featuredIds: string[]; active: boolean; sortOrder: number; createdAt?: Date; updatedAt?: Date };
type DraftDoc = { userId: string; choices: Map<string, string>; revision: number; updatedAt: Date };
type VoteDoc = { userId: string; choices: Map<string, string>; submittedAt: Date };
type SuggestionDoc = { userId: string; title: string; description: string; status: 'pending' | 'approved' | 'rejected'; createdAt?: Date; updatedAt?: Date };
type PollSettingsDoc = { singleton: string; title: string; description: string; opensAt: Date | null; closesAt: Date | null; writeRevision?: number; publishedResults?: unknown; createdAt?: Date; updatedAt?: Date };
type RateLimitBucketDoc = { key: string; count: number; resetsAt: Date; expiresAt: Date };

const discordMemberSchema = new Schema<MemberDoc>({
  discordId: { type: String, required: true, unique: true, match: /^\d{17,20}$/ },
  nickname: { type: String, required: true, maxlength: 100 },
  username: { type: String, required: true, maxlength: 100 },
  avatarUrl: { type: String, default: null },
  active: { type: Boolean, default: true, index: true },
  syncId: { type: String, default: null, index: true },
  updatedAt: { type: Date, default: Date.now },
}, { versionKey: false });
discordMemberSchema.index({ nickname: 'text', username: 'text' });

const discordCodeSchema = new Schema<CodeDoc>({
  codeHash: { type: String, required: true, unique: true },
  discordId: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  createdAt: { type: Date, default: Date.now, index: true },
}, { versionKey: false });

const accountSchema = new Schema<AccountDoc>({
  votingRevision: { type: Number, default: 0 },
  discordId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, unique: true, default: randomUUID },
}, { versionKey: false });

const sessionSchema = new Schema<SessionDoc>({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  role: { type: String, enum: ['member', 'admin'], required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

const nominationSchema = new Schema<NominationDoc>({
  title: { type: String, required: true, minlength: 3, maxlength: 150 },
  description: { type: String, default: '', maxlength: 1000 },
  featuredIds: { type: [String], default: [], validate: (ids: string[]) => ids.length <= 5 && new Set(ids).size === ids.length },
  active: { type: Boolean, default: true, index: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true, versionKey: false });

const voteDraftSchema = new Schema<DraftDoc>({
  userId: { type: String, required: true, unique: true },
  choices: { type: Map, of: String, default: {} },
  revision: { type: Number, default: 0 },
  updatedAt: { type: Date, default: Date.now },
}, { versionKey: false });

const discordVoteSchema = new Schema<VoteDoc>({
  userId: { type: String, required: true, unique: true },
  choices: { type: Map, of: String, required: true, select: false },
  submittedAt: { type: Date, default: Date.now },
}, { versionKey: false });

const suggestionSchema = new Schema<SuggestionDoc>({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true, minlength: 3, maxlength: 150 },
  description: { type: String, default: '', maxlength: 2000 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
}, { timestamps: true, versionKey: false });

const pollSettingsSchema = new Schema<PollSettingsDoc>({
  singleton: { type: String, default: 'main', unique: true },
  title: { type: String, default: 'Игры года выбирает сообщество' },
  description: { type: String, default: 'Лучшая игра, лучший сюжет, лучший мультиплеер — решать вам. Голосуйте за любимые игры этой зимой.' },
  opensAt: { type: Date, default: null },
  closesAt: { type: Date, default: null },
  writeRevision: { type: Number, default: 0 },
  publishedResults: { type: Schema.Types.Mixed, select: false },
}, { timestamps: true, versionKey: false });

const rateLimitBucketSchema = new Schema<RateLimitBucketDoc>({
  key: { type: String, required: true, unique: true },
  count: { type: Number, required: true, default: 0 },
  resetsAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

function getModel<T>(name: string, schema: Schema<T>) {
  return (mongoose.models[name] as mongoose.Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}

export const DiscordMember = getModel<MemberDoc>('DiscordMember', discordMemberSchema);
export const DiscordCode = getModel<CodeDoc>('DiscordCode', discordCodeSchema);
export const DiscordAccount = getModel<AccountDoc>('DiscordAccount', accountSchema);
export const AppSession = getModel<SessionDoc>('AppSession', sessionSchema);
export const Nomination = getModel<NominationDoc>('Nomination', nominationSchema);
export const VoteDraft = getModel<DraftDoc>('VoteDraft', voteDraftSchema);
export const DiscordVote = getModel<VoteDoc>('DiscordVote', discordVoteSchema);
export const Suggestion = getModel<SuggestionDoc>('Suggestion', suggestionSchema);
export const PollSettings = getModel<PollSettingsDoc>('PollSettings', pollSettingsSchema);
export const RateLimitBucket = getModel<RateLimitBucketDoc>('RateLimitBucket', rateLimitBucketSchema);
