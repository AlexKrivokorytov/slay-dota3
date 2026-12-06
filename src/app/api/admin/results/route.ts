import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { getAdminResults } from '@/lib/results';

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json(await getAdminResults(), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
