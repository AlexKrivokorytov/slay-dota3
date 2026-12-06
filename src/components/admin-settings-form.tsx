'use client';

import { useState, type Dispatch, type SetStateAction, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import type { Settings } from '@/lib/api-contracts';
import { chooseTimeZone, formatPollTime, getLocalInstant, toLocalInput } from '@/lib/poll-time';

function DateField({ label, instant, zone, onChange }: { label: string; instant: string | null; zone: string; onChange(instant: string | null): void }) {
  const [invalid, setInvalid] = useState<string | null>(null);
  return <label className="field-label">{label} · {zone}
    <input className="field" type="datetime-local" value={invalid ?? (instant ? toLocalInput(instant, zone) : '')} aria-invalid={invalid !== null} onChange={(event) => {
      const field = event.currentTarget;
      const value = field.value;
      const parsed = value ? getLocalInstant(value, zone) : null;
      const valid = !value || parsed !== null;
      field.setCustomValidity(valid ? '' : 'Выберите однозначное местное время.');
      setInvalid(valid ? null : value);
      if (valid) onChange(parsed);
    }} />
    {invalid !== null ? <span className="error-text">В этом поясе время пропущено или повторяется. Выберите другое время.</span> : instant && <span className="muted small">{formatPollTime(instant, 'UTC')} UTC</span>}
  </label>;
}

export function AdminSettingsForm({ settings, setSettings, busy, saveSettings }: { settings: Settings; setSettings: Dispatch<SetStateAction<Settings | null>>; busy: boolean; saveSettings(event: FormEvent<HTMLFormElement>): Promise<void> }) {
  const zone = chooseTimeZone(null, Intl.DateTimeFormat().resolvedOptions().timeZone);
  return <form className="panel stack" onSubmit={saveSettings}>
    <h2 style={{ margin: 0 }}>Голосование</h2>
    <label className="field-label">Заголовок<input className="field" required minLength={3} maxLength={150} value={settings.title} onChange={(event) => setSettings({ ...settings, title: event.target.value })} /></label>
    <label className="field-label">Описание<textarea className="field" rows={3} value={settings.description} onChange={(event) => setSettings({ ...settings, description: event.target.value })} /></label>
    <div className="date-grid">
      <DateField label="Открытие" instant={settings.opensAt} zone={zone} onChange={(opensAt) => setSettings({ ...settings, opensAt })} />
      <DateField label="Закрытие" instant={settings.closesAt} zone={zone} onChange={(closesAt) => setSettings({ ...settings, closesAt })} />
    </div>
    <button className="button" disabled={busy}><Save size={16} />Сохранить настройки</button>
  </form>;
}
