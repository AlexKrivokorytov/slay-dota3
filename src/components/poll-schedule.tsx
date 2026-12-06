'use client';

import { useSyncExternalStore } from 'react';
import { CalendarDays } from 'lucide-react';
import { chooseTimeZone, fixedPollZones, formatPollTime, pollZoneLabels, pollZonePreference } from '@/lib/poll-time';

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
  const preference = pollZonePreference(saved);
  return preference === 'auto' ? `auto:${chooseTimeZone(null, Intl.DateTimeFormat().resolvedOptions().timeZone)}` : preference;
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

const serverZone = () => 'auto:UTC';

export function PollSchedule({ opensAt, closesAt }: { opensAt: string | null; closesAt: string | null }) {
  const selection = useSyncExternalStore(subscribe, getZone, serverZone);
  const automatic = selection.startsWith('auto:');
  const zone = automatic ? selection.slice('auto:'.length) : selection;
  const label = automatic ? 'время устройства' : pollZoneLabels.get(zone);

  return <section className="poll-schedule" aria-label="Расписание голосования">
    <label className="field-label poll-zone">Часовой пояс
      <select className="field" value={automatic ? 'auto' : zone} onChange={(event) => saveZone(event.target.value)}>
        <option value="auto">По времени устройства</option>
        {fixedPollZones.map((item) => <option key={item.zone} value={item.zone}>{item.optionLabel}</option>)}
      </select>
    </label>
    <div className="schedule">
      <div className="schedule-item"><CalendarDays /><div><small>Открытие · {label}</small><strong>{opensAt ? formatPollTime(opensAt, zone) : 'Дата не назначена'}</strong></div></div>
      <div className="schedule-item"><CalendarDays /><div><small>Закрытие · {label}</small><strong>{closesAt ? formatPollTime(closesAt, zone) : 'Дата не назначена'}</strong></div></div>
    </div>
  </section>;
}
