'use client';
import type { Dispatch, SetStateAction, FormEvent } from 'react';
import { Save } from 'lucide-react';
import type { Settings } from '@/lib/api-contracts';

function toLocalInput(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function AdminSettingsForm({ settings, setSettings, busy, saveSettings }: { settings: Settings; setSettings: Dispatch<SetStateAction<Settings | null>>; busy: boolean; saveSettings(event: FormEvent<HTMLFormElement>): Promise<void> }) {
 return <form className="panel stack" onSubmit={saveSettings}>
      <h2 style={{ margin: 0 }}>Голосование</h2>
      <label className="field-label">Заголовок<input className="field" required minLength={3} maxLength={150} value={settings.title} onChange={(event) => setSettings({ ...settings, title: event.target.value })} /></label>
      <label className="field-label">Описание<textarea className="field" rows={3} value={settings.description} onChange={(event) => setSettings({ ...settings, description: event.target.value })} /></label>
      <div className="date-grid"><label className="field-label">Открытие · Киев<input className="field" type="datetime-local" value={toLocalInput(settings.opensAt)} onChange={(event) => setSettings({ ...settings, opensAt: event.target.value ? new Date(event.target.value).toISOString() : null })} /></label><label className="field-label">Закрытие · Киев<input className="field" type="datetime-local" value={toLocalInput(settings.closesAt)} onChange={(event) => setSettings({ ...settings, closesAt: event.target.value ? new Date(event.target.value).toISOString() : null })} /></label></div>
      <button className="button" disabled={busy}><Save size={16} />Сохранить настройки</button>
    </form>;
}
