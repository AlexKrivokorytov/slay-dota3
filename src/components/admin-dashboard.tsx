'use client';

import { parseApiResponse, fetchApiResponse } from '@/lib/api-client';
import { adminSchema, okSchema, createdSchema, type AdminData, type Settings } from '@/lib/api-contracts';
import { AdminNominationSection, blankNomination, type NominationDraft } from './admin-nomination-section';
import { AdminSettingsForm } from './admin-settings-form';
import { useEffect, useMemo, useState } from 'react';
import { LogOut, Snowflake } from 'lucide-react';
import Link from 'next/link';
import { memberSessionChanged } from '@/lib/member-session-client';


const statuses: Record<string, string> = { approved: 'Одобрено', rejected: 'Отклонено' };

export function AdminDashboard() {
  const [data, setData] = useState<AdminData | null>(null);
  const [password, setPassword] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [draft, setDraft] = useState<NominationDraft>(blankNomination);
  const [settings, setSettings] = useState<Settings | null>(null);

  async function load() {
    const response = await fetchApiResponse('/api/admin', { cache: 'no-store' });
    if (!response.ok) { setLoggedIn(false); return; }
    const result = await parseApiResponse(response, adminSchema);
    setData(result);
    setSettings(result.settings);
    setLoggedIn(true);
  }

  useEffect(() => { void Promise.resolve().then(load).catch(() => setMessage('Не удалось загрузить панель. Проверьте подключение MongoDB Atlas.')); }, []);

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      const response = await fetchApiResponse('/api/admin/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
      await parseApiResponse(response, okSchema);
      memberSessionChanged();

      setPassword('');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось войти.'); }
    finally { setBusy(false); }
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!settings) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetchApiResponse('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        ...settings,
        opensAt: settings.opensAt ? new Date(settings.opensAt).toISOString() : null,
        closesAt: settings.closesAt ? new Date(settings.closesAt).toISOString() : null,
      }) });
      await parseApiResponse(response, okSchema);

      setMessage('Настройки голосования сохранены.');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось сохранить настройки.'); }
    finally { setBusy(false); }
  }

  async function saveNomination(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetchApiResponse('/api/admin/nominations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) });
      await parseApiResponse(response, createdSchema);

      setDraft(blankNomination); setMemberQuery('');
      setMessage('Номинация сохранена.'); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось сохранить номинацию.'); }
    finally { setBusy(false); }
  }

  async function updateSuggestion(id: string, status: 'approved' | 'rejected') {
    try {
      const response = await fetchApiResponse(`/api/admin/suggestions/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      await parseApiResponse(response, okSchema);
      await load();
    } catch (error: unknown) { setMessage(error instanceof Error ? error.message : 'Не удалось обновить предложение.'); }
  }

  async function logout() {
    try {
      const response = await fetchApiResponse('/api/admin/auth/logout', { method: 'POST' });
      await parseApiResponse(response, okSchema);
      memberSessionChanged();
      setLoggedIn(false); setData(null);
    } catch (error: unknown) { setMessage(error instanceof Error ? error.message : 'Не удалось выйти.'); }
  }

  const filteredMembers = useMemo(() => data?.members.filter((member) => `${member.nickname} ${member.username}`.toLowerCase().includes(memberQuery.toLowerCase())) ?? [], [data?.members, memberQuery]);

  if (!loggedIn) return <div className="page-wrap page-wrap-narrow">
    <p className="section-kicker">Управление голосованием</p><h1 className="page-title">Админ-панель</h1>
    <form className="panel stack" onSubmit={login}><Snowflake color="var(--cyan)" /><label className="field-label">Пароль администратора<input className="field" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>{message && <p role="alert" className="error-text">{message}</p>}<button className="button" disabled={busy}>{busy ? 'Проверяем…' : 'Войти'}</button></form>
  </div>;

  if (!data || !settings) return <div className="page-wrap"><p className="muted">Загрузка настроек…</p></div>;
  return <div className="page-wrap">
    <div className="form-row"><div><p className="section-kicker">VOTE / WINTER</p><h1 className="page-title">Админ-панель</h1></div><button className="button button-quiet" onClick={() => void logout()}><LogOut size={16} /> Выйти</button></div>
    {message && <p role="status" className="success-text" style={{ marginTop: 18 }}>{message}</p>}
    <Link href="/admin/results" className="button button-secondary" prefetch={false}>Результаты голосования</Link>
    <AdminSettingsForm settings={settings} setSettings={setSettings} busy={busy} saveSettings={saveSettings} />

    <AdminNominationSection data={data} draft={draft} setDraft={setDraft} busy={busy} memberQuery={memberQuery} setMemberQuery={setMemberQuery} filteredMembers={filteredMembers} saveNomination={saveNomination} />

    <section className="panel"><h2>Предложения участников</h2>{data.suggestions.length === 0 ? <p className="muted small">Новых предложений нет.</p> : <div className="admin-list">{data.suggestions.map((item) => <div className="admin-row" key={item.id}><div><strong>{item.title}</strong><p className="muted small">{statuses[item.status] ?? item.status}</p></div>{item.status === 'pending' && <div className="form-row"><button className="button button-quiet" onClick={() => void updateSuggestion(item.id, 'approved')}>Одобрить</button><button className="button button-danger" onClick={() => void updateSuggestion(item.id, 'rejected')}>Отклонить</button></div>}</div>)}</div>}</section>
  </div>;
}
