const cityExamples = [
  'Паго-Паго', 'Гонолулу', 'Анкоридж зимой', 'Лос-Анджелес зимой', 'Финикс', 'Гватемала',
  'Лима', 'Каракас', 'Буэнос-Айрес', 'Вила-дус-Ремедиус', 'Прая', 'Рейкьявик',
  'Лагос', 'Киев зимой', 'Москва', 'Дубай', 'Ташкент', 'Дакка',
  'Бангкок', 'Сингапур', 'Токио', 'Брисбен', 'Нумеа', 'Сува',
];

export const fixedPollZones = cityExamples.map((city, index) => {
  const hours = index - 11;
  const label = `UTC${hours < 0 ? '−' : '+'}${Math.abs(hours)}`;
  // The IANA Etc/GMT identifiers use the opposite sign.
  const zone = hours === 0 ? 'UTC' : `Etc/GMT${hours > 0 ? '-' : '+'}${Math.abs(hours)}`;
  return {
    zone,
    label,
    optionLabel: `${label} · ${city}`,
  };
});

export const pollZoneLabels = new Map(fixedPollZones.map(({ zone, label }) => [zone, label]));

export function pollZonePreference(saved: string | null) {
  return saved && pollZoneLabels.has(saved) ? saved : 'auto';
}

export function isTimeZone(zone: string | null | undefined): zone is string {
  if (!zone || !/^[A-Za-z][A-Za-z0-9_+/-]{0,99}$/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function chooseTimeZone(saved: string | null, device: string) {
  if (isTimeZone(saved)) return saved;
  return isTimeZone(device) ? device : 'UTC';
}

export function formatPollTime(instant: string, timeZone: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'long', timeStyle: 'short', timeZone,
  }).format(new Date(instant));
}

function wallFormatter(timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
}

function wallValue(formatter: Intl.DateTimeFormat, date: Date) {
  const parts = Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year?.padStart(4, '0')}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function toLocalInput(instant: string, timeZone: string) {
  return wallValue(wallFormatter(timeZone), new Date(instant));
}

export function getLocalInstant(value: string, timeZone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || !isTimeZone(timeZone)) return null;
  const wall = new Date(value + ':00Z');
  if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0, 16) !== value) return null;
  const formatter = wallFormatter(timeZone);
  const candidates = new Set<number>();
  // Check offsets on both sides of any nearby clock change, then require exactly one round trip.
  for (const hours of [-36, -12, 0, 12, 36]) {
    const sample = new Date(wall.getTime() + hours * 3_600_000);
    const offset = Date.parse(wallValue(formatter, sample) + ':00Z') - sample.getTime();
    const candidate = new Date(wall.getTime() - offset);
    if (wallValue(formatter, candidate) === value) candidates.add(candidate.getTime());
  }
  const instant = candidates.values().next().value;
  return candidates.size === 1 && instant !== undefined ? new Date(instant).toISOString() : null;
}
