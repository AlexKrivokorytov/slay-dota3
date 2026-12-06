import { expect, it } from 'vitest';
import { getLocalInstant, chooseTimeZone, toLocalInput } from './poll-time';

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
