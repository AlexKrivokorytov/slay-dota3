import { expect, it } from 'vitest';
import { getLocalInstant, chooseTimeZone, toLocalInput, fixedPollZones, pollZonePreference } from './poll-time';

it('displays the same instant in different time zones', () => {
  expect(toLocalInput('2026-12-26T18:00:00Z', 'Europe/Kyiv')).toBe('2026-12-26T20:00');
  expect(toLocalInput('2026-12-26T18:00:00Z', 'America/New_York')).toBe('2026-12-26T13:00');
});

it('rejects repeated, skipped and invalid wall times', () => {
  expect(getLocalInstant('2026-03-08T02:30', 'America/New_York')).toBeNull();
  expect(getLocalInstant('2026-11-01T01:30', 'America/New_York')).toBeNull();
  expect(getLocalInstant('2026-02-30T10:00', 'UTC')).toBeNull();
  expect(getLocalInstant('2026-12-26T20:00', 'Europe/Kyiv')).toBe('2026-12-26T18:00:00.000Z');
});

it('falls back from invalid storage to the device and then UTC', () => {
  expect(chooseTimeZone('bad storage', 'Asia/Kolkata')).toBe('Asia/Kolkata');
  expect(chooseTimeZone('Europe/Kyiv', 'Asia/Kolkata')).toBe('Europe/Kyiv');
  expect(chooseTimeZone(null, '+05:30')).toBe('UTC');
});

it('offers 24 fixed UTC offsets with the displayed sign in every season', () => {
  expect(fixedPollZones).toHaveLength(24);
  expect(fixedPollZones[0]?.label).toBe('UTC−11');
  expect(fixedPollZones.at(-1)?.label).toBe('UTC+12');
  const east = fixedPollZones.find(({ label }) => label === 'UTC+5');
  const west = fixedPollZones.find(({ label }) => label === 'UTC−5');
  if (!east || !west) throw new Error('Missing UTC offset');
  expect(toLocalInput('2026-07-26T18:00:00Z', east.zone)).toBe('2026-07-26T23:00');
  expect(toLocalInput('2026-12-26T18:00:00Z', west.zone)).toBe('2026-12-26T13:00');
});

it('keeps fixed offsets and defaults old city preferences to device time', () => {
  expect(pollZonePreference('Europe/Moscow')).toBe('auto');
  expect(pollZonePreference('Europe/Kyiv')).toBe('auto');
  expect(pollZonePreference('Etc/GMT-5')).toBe('Etc/GMT-5');
  expect(pollZonePreference('America/New_York')).toBe('auto');
  expect(pollZonePreference(null)).toBe('auto');
});

it('provides city examples on existing UTC options', () => {
  expect(fixedPollZones.find(({ zone }) => zone === 'Etc/GMT-2')?.optionLabel).toBe('UTC+2 · Киев зимой');
  expect(fixedPollZones.find(({ zone }) => zone === 'Etc/GMT-3')?.optionLabel).toBe('UTC+3 · Москва');
  expect(fixedPollZones.find(({ zone }) => zone === 'Etc/GMT-5')?.optionLabel).toBe('UTC+5 · Ташкент');
  expect(fixedPollZones.find(({ zone }) => zone === 'Etc/GMT-12')?.optionLabel).toBe('UTC+12 · Сува');
  expect(fixedPollZones.every(({ label, optionLabel }) => optionLabel.startsWith(label + ' · '))).toBe(true);
});
