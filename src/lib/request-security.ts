import { isIP } from 'node:net';
import { createHash } from 'node:crypto';
import type { PipelineStage } from 'mongoose';
import { connectToDatabase } from './db';
import { RateLimitBucket } from './models';

type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };
type RateLimitConsumer = (key: string, limit: number, windowMs: number, now?: number) => Promise<RateLimitResult>;

export class RequestSecurityError extends Error {
  constructor(public status: number, message: string, public retryAfterSeconds?: number) {
    super(message);
  }
}

export function createEnforceRateLimit(consume: RateLimitConsumer) {
  return async function enforceRateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
    const result = await consume(key, limit, windowMs, now);
    if (!result.allowed) throw new RequestSecurityError(429, 'Слишком много запросов. Попробуйте позже.', result.retryAfterSeconds);
  };
}

export function createRateLimitUpdatePipeline(now: Date, windowMs: number, maxCount = Number.MAX_SAFE_INTEGER): PipelineStage[] {
  const expired = { $lte: [{ $ifNull: ['$resetsAt', new Date(0)] }, now] };
  const resetAt = new Date(now.getTime() + windowMs);
  return [{ $set: {
    count: { $cond: [expired, 1, { $min: [maxCount, { $add: [{ $ifNull: ['$count', 0] }, 1] }] }] },
    resetsAt: { $cond: [expired, resetAt, '$resetsAt'] },
    expiresAt: { $cond: [expired, resetAt, '$expiresAt'] },
  } }];
}

async function consumeMongoRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): Promise<RateLimitResult> {
  await connectToDatabase();
  const keyHash = createHash('sha256').update(key).digest('hex');
  const filter = { key: keyHash };
  const pipeline = createRateLimitUpdatePipeline(new Date(now), windowMs, limit + 1);
  let updated;
  try {
    updated = await RateLimitBucket.findOneAndUpdate(filter, pipeline, { upsert: true, new: true }).lean();
  } catch (error) {
    if (!(error && typeof error === 'object' && 'code' in error && error.code === 11000)) throw error;
    updated = await RateLimitBucket.findOneAndUpdate(filter, pipeline, { new: true }).lean();
    if (!updated) throw error;
  }
  if (!updated) throw new RequestSecurityError(503, 'Не удалось проверить ограничение запросов. Повторите попытку позже.');
  const resetsAt = new Date(updated.resetsAt).getTime();
  return {
    allowed: updated.count <= limit,
    retryAfterSeconds: updated.count <= limit ? 0 : Math.max(1, Math.ceil((resetsAt - now) / 1000)),
  };
}

export const enforceRateLimit = createEnforceRateLimit(consumeMongoRateLimit);

export function assertSameOrigin(request: Request, appUrl = process.env.APP_URL) {
  if (!appUrl) throw new RequestSecurityError(503, 'APP_URL не настроен.');
  let expected: string;
  try {
    expected = new URL(appUrl).origin;
  } catch {
    throw new RequestSecurityError(503, 'APP_URL настроен некорректно.');
  }
  const origin = request.headers.get('origin');
  if (origin) {
    if (origin !== expected) throw new RequestSecurityError(403, 'Недопустимый источник запроса.');
    return;
  }
  if (request.headers.get('sec-fetch-site') === 'same-origin') return;
  throw new RequestSecurityError(403, 'Недопустимый источник запроса.');
}

type TrustedProxyConfig = { header: string };

function configuredProxy(): TrustedProxyConfig | undefined {
  const header = process.env.TRUSTED_PROXY_HEADER?.trim().toLowerCase();
  return header === 'cf-connecting-ip' ? { header } : undefined;
}

export function getClientIp(request: Request, proxy = configuredProxy(), nodeEnv = process.env.NODE_ENV): string {
  if (proxy?.header !== 'cf-connecting-ip') {
    if (nodeEnv === 'production') throw new RequestSecurityError(503, 'TRUSTED_PROXY_HEADER is unavailable.');
    return 'unknown';
  }
  const candidate = request.headers.get(proxy.header)?.trim();
  if (candidate && isIP(candidate)) return candidate;
  if (nodeEnv === 'production') throw new RequestSecurityError(503, 'Trusted client IP header is unavailable.');
  return 'unknown';
}

export async function readLimitedJson(request: Request, maxBytes = 16_384): Promise<unknown> {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new RequestSecurityError(413, 'Запрос слишком большой.');
  const reader = request.body?.getReader();
  if (!reader) throw new RequestSecurityError(400, 'Некорректный JSON.');
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > maxBytes) {
        try { await reader.cancel(); } catch { /* Keep the size-limit response. */ }
        throw new RequestSecurityError(413, 'Запрос слишком большой.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let raw: string;
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new RequestSecurityError(400, 'Некорректный JSON.');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new RequestSecurityError(400, 'Некорректный JSON.');
  }
}
