import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { AppSession, DiscordAccount, DiscordMember } from '@/lib/models';
import { connectToDatabase } from '@/lib/db';

const SESSION_COOKIE = 'dota3_session';
const SESSION_DAYS = 7;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export async function createSession(userId: string, role: 'member' | 'admin') {
  await connectToDatabase();
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await AppSession.create({ tokenHash: sha256(token), userId, role, expiresAt });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await connectToDatabase();
    await AppSession.deleteOne({ tokenHash: sha256(token) });
  }
  cookieStore.delete(SESSION_COOKIE);
}

export async function getCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await connectToDatabase();
  return AppSession.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } }).lean();
}

export async function requireMember() {
  const session = await getCurrentSession();
  if (!session || session.role !== 'member') throw new HttpError(401, 'Войдите через Discord.');
  await connectToDatabase();
  const account = await DiscordAccount.findOne({ userId: session.userId }).lean();
  if (!account) throw new HttpError(403, 'Аккаунт Discord не привязан.');
  const member = await DiscordMember.findOne({ discordId: account.discordId, active: true }).select('discordId').lean();
  if (!member) {
    await AppSession.deleteMany({ userId: session.userId, role: 'member' });
    throw new HttpError(403, 'Discord membership is no longer active. Rejoin the server and sign in again.');
  }
  return { userId: session.userId, discordId: account.discordId };
}

export async function requireAdmin() {
  const session = await getCurrentSession();
  if (!session || session.role !== 'admin') throw new HttpError(401, 'Требуется вход администратора.');
  return session;
}

export async function verifyAdminPassword(password: string) {
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash) throw new HttpError(503, 'Не настроен пароль администратора.');
  return bcrypt.compare(password, hash);
}
