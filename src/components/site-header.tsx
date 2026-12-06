'use client';

import { requestApi } from '@/lib/api-client';
import { okSchema, type User } from '@/lib/api-contracts';
import { memberSessionChanged, readMemberSession, subscribeToMemberSession } from '@/lib/member-session-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Snowflake, UserRound, LogOut } from 'lucide-react';


export function SiteHeader() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let generation = 0;
    const refresh = () => {
      const request = ++generation;
      void readMemberSession().then((member) => {
        if (active && request === generation) setUser(member);
      }).catch((caught: unknown) => {
        if (active && request === generation && !(caught instanceof Error && caught.name === 'AbortError')) setUser(null);
      });
    };
    const unsubscribe = subscribeToMemberSession(refresh);
    refresh();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function logout() {
    try {
      await requestApi('/api/auth/logout', okSchema, { method: 'POST' });
      setUser(null);
      memberSessionChanged();
      setError('');
      router.push('/');
    } catch { setError('Не удалось выйти. Попробуйте ещё раз.'); }
  }

  return <header className="site-header">
    {error && <p role="alert">{error}</p>}
    <div className="site-header-inner">
      <Link href="/" className="brand"><Snowflake size={27} /><span>VOTE</span><small>WINTER<br />EDITION</small></Link>
      <nav aria-label="Основная навигация">
        <Link href="/">Главная</Link>
        <Link href="/vote">Голосование</Link>
        <Link href="/results" prefetch={false}>Результаты</Link>
      </nav>
      {user ? <div className="header-user"><span title={user.nickname}>{user.nickname}</span><button className="icon-button" onClick={logout} aria-label="Выйти" title="Выйти"><LogOut size={17} /></button></div> : <Link className="login-link" href="/auth"><UserRound size={16} />Войти</Link>}
    </div>
  </header>;
}
