import { NextResponse } from 'next/server';
import { HttpError } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { createAdminMutationGuard } from '@/lib/mutation-guard';
import { readLimitedJson } from '@/lib/request-security';
import { publishResultsInput } from '@/lib/results-contract';
import { publishResults } from '@/lib/results';

export async function POST(request: Request) {
  try {
    await createAdminMutationGuard().authorize(request);
    const parsed = publishResultsInput.safeParse(await readLimitedJson(request, 512));
    if (!parsed.success) throw new HttpError(400, 'Откройте свежий предварительный просмотр результатов.');
    const result = await publishResults(parsed.data.version);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
