import { NextResponse } from 'next/server';
import { getPublicBallot } from '@/lib/voting';
import { jsonError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await getPublicBallot(), { headers: { 'Cache-Control': 'public, s-maxage=10' } });
  } catch (error) {
    return jsonError(error);
  }
}
