import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { getPublicResults } from '@/lib/results';

export async function GET() {
  try {
    return NextResponse.json(await getPublicResults(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
