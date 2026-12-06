'use client';

import { useSyncExternalStore } from 'react';
import { CalendarDays } from 'lucide-react';
import { chooseTimeZone, formatPollTime } from '@/lib/poll-time';

const storageKey = 'dota3-time-zone';
const changeEvent = 'dota3-time-zone-change';
let temporaryZone: string | null = null;

function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener('storage', notify);
  };
}

function getZone() {
  let saved = temporaryZone;
  try {
    saved ??= localStorage.getItem(storageKey);
  } catch {
    // Use the preference held in memory when storage is disabled.
  }
  return chooseTimeZone(saved, Intl.DateTimeFormat().resolvedOptions().timeZone);
}

function saveZone(zone: string) {
  try {
    localStorage.setItem(storageKey, zone);
    temporaryZone = null;
  } catch {
    temporaryZone = zone;
  }
  window.dispatchEvent(new Event(changeEvent));
}

const serverZone = () => 'UTC';

export function PollSchedule({ opensAt, closesAt }: { opensAt: string | null; closesAt: string | null }) {
  const zone = useSyncExternalStore(subscribe, getZone, serverZone);
  const supported = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const zones = [...new Set(['UTC', 'Europe/Kyiv', ...supported, zone])];

  return <section className="poll-schedule" aria-label="Расписание голосования">
    <label className="field-label poll-zone">Часовой пояс
      <select className="field" value={zone} onChange={(event) => saveZone(event.target.value)}>
        {zones.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </label>
    <div className="schedule">
      <div className="schedule-item"><CalendarDays /><div><small>Открытие · {zone}</small><strong>{opensAt ? formatPollTime(opensAt, zone) : 'Дата не назначена'}</strong></div></div>
      <div className="schedule-item"><CalendarDays /><div><small>Закрытие · {zone}</small><strong>{closesAt ? formatPollTime(closesAt, zone) : 'Дата не назначена'}</strong></div></div>
    </div>
  </section>;
}
