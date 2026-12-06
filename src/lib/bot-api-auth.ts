import { createHash, timingSafeEqual } from 'node:crypto';

export function isBotApiRequestAuthorized(request: Request, secret = process.env.BOT_API_KEY) {
  const supplied = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] ?? '';
  if (!secret || !supplied) return false;

  return timingSafeEqual(
    createHash('sha256').update(secret).digest(),
    createHash('sha256').update(supplied).digest(),
  );
}
