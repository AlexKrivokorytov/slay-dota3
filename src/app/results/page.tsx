import type { Metadata } from 'next';
import { ResultsList } from '@/components/results-list';
import { getPublicResults } from '@/lib/results';

export const metadata: Metadata = { title: 'Итоги голосования — VOTE Winter' };
export const dynamic = 'force-dynamic';

export default async function ResultsPage() {
  const result = await getPublicResults().catch(() => null);
  return <div className="page-wrap">
    <h1 className="page-title">Результаты голосования</h1>
    {result?.status === 'published' ? <ResultsList nominations={result.nominations} /> : <p className="panel muted">
      {result?.status === 'ended' ? 'Голосование завершено. Итоги ещё не опубликованы.' : result ? 'Итоги пока не опубликованы.' : 'Не удалось загрузить результаты. Попробуйте позже.'}
    </p>}
  </div>;
}
