'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, LockKeyhole, Snowflake } from 'lucide-react';
import { parseApiResponse, fetchApiResponse } from '@/lib/api-client';
import { loginSchema } from '@/lib/api-contracts';
import { getCodeFromFragment } from '@/lib/login-code';
import { memberSessionChanged } from '@/lib/member-session-client';

export function AuthForm() {
  const router = useRouter();
  const codeInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!window.location.hash) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const initialCode = getCodeFromFragment(window.location.hash);
    if (initialCode && codeInput.current) codeInput.current.value = initialCode;
    if (params.has('code')) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetchApiResponse('/api/auth/redeem', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: codeInput.current?.value.trim() ?? '' }),
      });
      await parseApiResponse(response, loginSchema);
      memberSessionChanged();

      router.push('/vote');
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось войти. Проверьте код.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="page-wrap page-wrap-narrow">
    <div className="text-center"><Snowflake size={34} color="var(--cyan)" style={{ margin: '0 auto 18px' }} /><p className="section-kicker">Личный аккаунт</p><h1 className="page-title">Вход через Discord</h1><p className="page-lede" style={{ margin: '12px auto' }}>Введите одноразовый код участника сервера, чтобы открыть бюллетень.</p></div>
    <form className="panel stack" onSubmit={submit}>
      <label className="field-label">Код из личного сообщения бота
        <input ref={codeInput} className="field" autoComplete="one-time-code" required minLength={32} maxLength={32} pattern="[a-fA-F0-9]{32}" placeholder="32 символа" defaultValue="" />
      </label>
      {error && <p role="alert" className="error-text">{error}</p>}
      <button className="button" disabled={busy}>{busy ? 'Проверяем код…' : 'Войти и открыть голосование'} <ArrowRight size={17} /></button>
      <div className="admin-section"><h2><LockKeyhole size={17} style={{ verticalAlign: 'middle', marginRight: 8 }} />Как получить код</h2><ol className="muted small" style={{ lineHeight: 1.9, paddingLeft: 20 }}><li>Откройте Discord-сервер сообщества.</li><li>Выполните команду <code>/vote</code>.</li><li>Перейдите по ссылке из личного сообщения бота.</li></ol></div>
    </form>
  </div>;
}
