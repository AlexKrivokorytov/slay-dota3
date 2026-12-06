import { NextResponse } from 'next/server';
import { HttpError } from '@/lib/auth';
import { readLimitedJson, RequestSecurityError } from '@/lib/request-security';

export function jsonError(error: unknown) {
  if (error instanceof HttpError || error instanceof RequestSecurityError) {
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    if (error instanceof RequestSecurityError && error.retryAfterSeconds) headers.set('Retry-After', String(error.retryAfterSeconds));
    return NextResponse.json({ error: error.message }, { status: error.status, headers });
  }
  if (error instanceof Error && error.message.includes('MONGODB_URI is missing')) {
    return NextResponse.json({ error: 'Сервис временно недоступен.' }, { status: 503, headers: { 'Cache-Control': 'private, no-store' } });
  }
  console.error({ code: 'API_UNEXPECTED_ERROR' });
  return NextResponse.json({ error: 'Внутренняя ошибка сервера.' }, { status: 500, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function readJson(request: Request) {
  return readLimitedJson(request);
}

export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
