import { z } from 'zod';
import { ballotChoicesSchema } from './ballot-schema';

const date = z.iso.datetime();
export const okSchema = z.object({ ok: z.literal(true) });
export const createdSchema = okSchema.extend({ id: z.string() });
export const loginSchema = okSchema.extend({ nickname: z.string() });
export const memberSchema = z.object({ discordId: z.string(), nickname: z.string(), username: z.string(), avatarUrl: z.string().nullable() });
export const membersSchema = z.object({ members: z.array(memberSchema) });
export const userSchema = z.object({ id: z.string(), nickname: z.string(), avatarUrl: z.string().nullable() });
export const currentUserSchema = z.object({ user: userSchema.nullable() });
export const settingsSchema = z.object({ title: z.string(), description: z.string(), opensAt: date.nullable(), closesAt: date.nullable() });
export const nominationSchema = z.object({ id: z.string(), title: z.string(), description: z.string(), featuredIds: z.array(z.string()) });
export const suggestionSchema = z.object({ id: z.string(), title: z.string(), status: z.enum(['pending', 'approved', 'rejected']) });
export const draftSchema = z.object({ choices: ballotChoicesSchema, revision: z.number().int().nonnegative().safe() });
export const draftSavedSchema = z.object({ saved: z.boolean(), revision: z.number().int().nonnegative().safe() });
export const voteStateSchema = z.object({ draft: draftSchema.nullable(), vote: z.object({ submittedAt: date }).nullable(), suggestions: z.array(suggestionSchema) });
export const ballotSchema = z.object({ status: z.enum(['upcoming', 'open', 'ended', 'closed']), nominations: z.array(nominationSchema), members: z.array(memberSchema), settings: settingsSchema.nullable() });
export const adminSchema = z.object({
  settings: settingsSchema.nullable(),
  nominations: z.array(nominationSchema.extend({ active: z.boolean(), sortOrder: z.number() })),
  members: z.array(memberSchema),
  suggestions: z.array(suggestionSchema.extend({ description: z.string() })),
});
export const issueCodeSchema = z.object({ code: z.string().regex(/^[a-f\d]{32}$/i), expiresAt: date });
export type Member = z.infer<typeof memberSchema>;
export type Ballot = z.infer<typeof ballotSchema>;
export type VoteState = z.infer<typeof voteStateSchema>;
export type AdminData = z.infer<typeof adminSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type User = z.infer<typeof userSchema>;
export type Suggestion = z.infer<typeof suggestionSchema>;
