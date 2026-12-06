import { z } from 'zod';

const nominationId = /^[a-f\d]{24}$/i;

export const ballotChoicesSchema = z.unknown().refine(
  (input) => input !== null && typeof input === 'object' && !Array.isArray(input)
    && Object.keys(input).every((key) => nominationId.test(key)),
).pipe(z.record(
  z.string().regex(/^[a-f\d]{24}$/i),
  z.string().regex(/^\d{17,20}$/),
).refine((choices) => Object.keys(choices).length <= 25));

export type BallotChoices = z.infer<typeof ballotChoicesSchema>;
