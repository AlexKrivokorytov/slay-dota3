'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { requestApi } from '@/lib/api-client';
import { adminResultsSchema, publishedResultsSchema, type AdminResults } from '@/lib/results-contract';
import { ResultsList } from './results-list';

export function AdminResultsPanel({ stream = false }: { stream?: boolean }) {
  const [result, setResult] = useState<AdminResults | null>(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  async function load(signal?: AbortSignal) {
    return requestApi('/api/admin/results', adminResultsSchema, { cache: 'no-store', signal });
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then(setResult).catch((caught: unknown) => {
      if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : 'Не удалось загрузить итоги.');
    });
    return () => controller.abort();
  }, []);

  async function refresh() {
    setBusy(true);
    setError('');
    setConfirm(false);
    try {
      setResult(await load());
    } catch (caught) {
      setResult(null);
      setError(caught instanceof Error ? caught.message : 'Не удалось загрузить итоги.');
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (result?.status !== 'preview' || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await requestApi('/api/admin/results/publish', publishedResultsSchema, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: result.version }),
      });
      setResult(await load());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось опубликовать итоги.');
    } finally {
      submitting.current = false;
      setConfirm(false);
      setBusy(false);
    }
  }

  const nominations = result && 'nominations' in result ? result.nominations : null;
  const display = stream ? nominations?.map(({ candidates, ...nomination }) => ({
    ...nomination,
    candidates: candidates.map(({ rank, nickname, avatarUrl }) => ({ rank, nickname, avatarUrl })),
  })) : nominations;

  return <div className={stream ? 'page-wrap results-stream' : 'page-wrap'}>
    {!stream && <Link href="/admin" className="button button-quiet">К админ-панели</Link>}
    <h1 className="page-title">{stream ? 'Итоги голосования' : 'Результаты голосования'}</h1>
    {!result && !error && <p role="status">Загружаем результаты…</p>}
    {error && <p className="error-text" role="alert">{error}</p>}
    {result && !display && <p className="muted">Результаты будут доступны после закрытия голосования.</p>}
    {display && <ResultsList nominations={display} />}
    {!stream && <div className="form-row results-actions">
      <button className="button button-secondary" disabled={busy} onClick={() => void refresh()}>Обновить просмотр</button>
      {display && <Link className="button button-secondary" href="/admin/results/stream" prefetch={false} target="_blank" rel="noopener">Открыть экран для стрима</Link>}
      {result?.status === 'published' && <Link className="button" href="/results">Открыть опубликованные итоги</Link>}
      {result?.status === 'preview' && !confirm && <button className="button" disabled={busy} onClick={() => setConfirm(true)}>Опубликовать на сайте</button>}
    </div>}
    {!stream && confirm && <section className="panel vote-confirmation" aria-label="Подтверждение публикации">
      <h2>Показать итоги всем посетителям?</h2>
      <p>Публикация зафиксирует итоги, период голосования и номинации.</p>
      <div className="confirmation-actions">
        <button className="button button-secondary" disabled={busy} onClick={() => setConfirm(false)}>Отмена</button>
        <button className="button" disabled={busy} onClick={() => void publish()}>{busy ? 'Публикуем…' : 'Подтвердить публикацию'}</button>
      </div>
    </section>}
  </div>;
}
