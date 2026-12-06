import { z } from 'zod';

const avatarUrl = z.string().regex(/^https:\/\/cdn\.discordapp\.com\//).nullable();
const publicCandidate = z.object({
  rank: z.int().min(1).max(3),
  nickname: z.string(),
  avatarUrl,
});
const publicNomination = z.object({ id: z.string(), title: z.string(), candidates: z.array(publicCandidate) });
const adminCandidate = publicCandidate.extend({ votes: z.int().positive() });
const adminNomination = publicNomination.extend({ candidates: z.array(adminCandidate) });
const waitingSchema = z.object({ status: z.enum(['pending', 'ended']) });
const publishedSchema = z.object({
  status: z.literal('published'),
  publishedAt: z.iso.datetime(),
  nominations: z.array(publicNomination),
});
const adminPublished = publishedSchema.extend({ nominations: z.array(adminNomination) });

export const publicResultsSchema = z.union([waitingSchema, publishedSchema]);
export const adminResultsSchema = z.union([
  waitingSchema,
  adminPublished,
  z.object({ status: z.literal('preview'), version: z.hash('sha256'), nominations: z.array(adminNomination) }),
]);
export const publishResultsInput = z.strictObject({ version: z.hash('sha256') });
export { adminPublished as storedResultsSchema, publishedSchema as publishedResultsSchema };
export type AdminResults = z.infer<typeof adminResultsSchema>;
export type ResultsNomination = z.infer<typeof publicNomination>;
export type AdminResultsNomination = z.infer<typeof adminNomination>;
