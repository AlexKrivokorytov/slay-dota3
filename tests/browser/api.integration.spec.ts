import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { expect, test } from '@playwright/test';
import { issueCodeSchema } from '../../src/lib/api-contracts';
import { adminResultsSchema } from '../../src/lib/results-contract';
import { AppSession, DiscordAccount, DiscordMember, DiscordVote, Nomination, PollSettings, VoteDraft } from '../../src/lib/models';

const databaseUri = 'mongodb://127.0.0.1:27019/dota3_browser_test?directConnection=true';
const discordId = '32345678901234567';
const choices: Record<string, string> = {};
const origin = 'http://localhost:3101';
const token = (role: string): string => `browser-test-${role}`;
const cookie = (role: string): string => `dota3_session=${token(role)}`;

test.beforeAll(async () => {
  await mongoose.connect(databaseUri);
  await mongoose.connection.dropDatabase();
  // Recreate indexes after cleaning this dedicated local database.
  await Promise.all([AppSession.createIndexes(), DiscordAccount.createIndexes(), DiscordMember.createIndexes(), DiscordVote.createIndexes(), Nomination.createIndexes(), PollSettings.createIndexes()]);
  await DiscordAccount.create([{ discordId, userId: 'api-member' }, { discordId: '42345678901234567', userId: 'api-departed' }]);
  await DiscordMember.create([{ discordId, nickname: 'API member', username: 'api', active: true }, { discordId: '42345678901234567', nickname: 'Departed', username: 'departed', active: false }]);
  for (const role of ['member', 'departed', 'admin'] as const) {
    await AppSession.create({ tokenHash: createHash('sha256').update(token(role)).digest('hex'), userId: role === 'member' ? 'api-member' : role === 'departed' ? 'api-departed' : 'api-admin', role: role === 'admin' ? 'admin' : 'member', expiresAt: new Date(Date.now() + 60_000 * 30) });
  }
  const nomination = await Nomination.create({ title: 'API test award', active: true, featuredIds: [discordId] });
  choices[String(nomination._id)] = discordId;
  await PollSettings.create({ singleton: 'main', opensAt: new Date(0), closesAt: new Date('2099-01-01') });
});

test.afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('redeems a bot-issued code and restores and submits a real browser ballot', async ({ request, page }) => {
  const alternateId = '62345678901234567';
  await DiscordMember.create({ discordId: alternateId, nickname: 'Search candidate', username: 'other', active: true });
  const issued = await request.post('/api/public/discord/issue-code', {
    headers: { authorization: 'Bearer playwright-only' },
    data: { guildId: '72345678901234567', discordId: '82345678901234567', username: 'test-voter', nickname: 'Test voter', avatarUrl: null },
  });
  expect(issued.status()).toBe(200);
  const { code } = issueCodeSchema.parse(await issued.json());
  await page.goto('/auth#code=' + code);
  await page.getByRole('button', { name: 'Войти и открыть голосование' }).click();
  await expect(page.getByRole('banner').getByText('Test voter')).toBeVisible();
  await page.getByRole('textbox', { name: 'Поиск участника Discord' }).fill('Search candidate');
  await page.getByRole('button', { name: 'Search candidate @other' }).click();
  await expect(page.getByText('Выбрано: Search candidate')).toBeVisible();
  const suggestions = page.getByRole('heading', { name: 'Предложить номинацию' }).locator('..');
  await suggestions.getByRole('textbox', { name: 'Название' }).fill('Тестовое предложение');
  await suggestions.getByRole('button', { name: 'Отправить предложение' }).click();
  await expect(suggestions.getByText('Тестовое предложение')).toBeVisible();
  await page.getByRole('button', { name: 'API member', exact: true }).click();
  await expect(page.getByText('Черновик сохранён')).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText('Выбрано: API member')).toBeVisible();
  await page.getByRole('button', { name: 'Проверить и отправить голос' }).click();
  await page.getByRole('button', { name: 'Подтвердить и отправить', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Голос принят!' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Голос принят!' })).toBeVisible();
  await page.getByRole('banner').getByRole('button', { name: 'Выйти' }).click();
  await expect(page).toHaveURL(origin + '/');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Войти' })).toBeVisible();
  await expect(page.getByRole('banner').getByText('Test voter')).toHaveCount(0);
});

test('real sessions cannot cross API roles or access departed member data', async ({ request }) => {
  const memberRoutes = ['/api/members', '/api/vote/state'];
  for (const path of memberRoutes) {
    for (const role of ['guest', 'admin', 'departed']) {
      const response = await request.get(path, { headers: { cookie: cookie(role) } });
      expect([401, 403]).toContain(response.status());
      expect(response.headers()['cache-control']).toBe('private, no-store');
    }
  }
  for (const role of ['guest', 'member', 'departed']) {
    const response = await request.get('/api/admin', { headers: { cookie: cookie(role) } });
    expect(response.status()).toBe(401);
  }
  const admin = await request.get('/api/admin', { headers: { cookie: cookie('admin') } });
  expect(admin.status()).toBe(200);
  expect(await admin.text()).not.toContain('choices');
});

test('real HTTP flow rejects invalid requests and commits a private ballot once', async ({ request }) => {
  const headers = { cookie: cookie('member'), origin };
  const forbidden = await request.put('/api/vote/draft', { headers: { ...headers, origin: 'https://evil.test' }, data: { choices, revision: 1 } });
  expect(forbidden.status()).toBe(403);
  const oversized = await request.put('/api/vote/draft', { headers, data: { padding: 'x'.repeat(17_000) } });
  expect(oversized.status()).toBe(413);
  const saved = await request.put('/api/vote/draft', { headers, data: { choices, revision: 1 } });
  expect(saved.status()).toBe(200);
  expect(await saved.json()).toEqual({ saved: true, revision: 1 });
  const submitted = await request.post('/api/vote/submit', { headers, data: { choices } });
  expect(submitted.status()).toBe(200);
  expect(await submitted.json()).toEqual({ ok: true });
  const duplicate = await request.post('/api/vote/submit', { headers, data: { choices } });
  expect(duplicate.status()).toBe(409);
  const state = await request.get('/api/vote/state', { headers });
  const payload: unknown = await state.json();
  expect(payload).toMatchObject({ draft: null, vote: { submittedAt: expect.any(String) } });
  expect(JSON.stringify(payload)).not.toContain(discordId);
});

test('keeps a fixed time zone and returns to device time with its fractional offset', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: origin, timezoneId: 'Asia/Kolkata', viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto('/');
    const timeZone = page.getByLabel('Часовой пояс');
    const localTime = page.getByRole('region', { name: 'Расписание голосования' }).getByText(/05:30/).first();
    await expect(timeZone.locator('option')).toHaveCount(25);
    await expect(timeZone).toHaveValue('auto');
    await expect(localTime).toBeVisible();
    await timeZone.selectOption({ label: 'UTC+5 · Ташкент' });
    await expect(page.getByText('Закрытие · UTC+5')).toBeVisible();
    await page.reload();
    await expect(timeZone).toHaveValue('Etc/GMT-5');
    await page.getByRole('navigation').getByRole('link', { name: 'Голосование' }).click();
    await expect(timeZone).toHaveValue('Etc/GMT-5');
    await expect(page.getByText('Закрытие · UTC+5')).toBeVisible();
    await timeZone.selectOption('auto');
    await page.reload();
    await expect(timeZone).toHaveValue('auto');
    await expect(localTime).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    await context.close();
  }
});

test('results stay private after the deadline until an administrator confirms publication', async ({ request, page, context }) => {
  const headers = { origin, cookie: cookie('admin') };
  const publishPath = '/api/admin/results/publish';
  const dummyVersion = { version: 'a'.repeat(64) };
  expect((await request.post(publishPath, { headers, data: dummyVersion })).status()).toBe(409);
  const nominationId = Object.keys(choices)[0];
  if (!nominationId) throw new Error('Missing fixture nomination');
  await DiscordVote.create({
    userId: 'results-fixture', choices: { [nominationId]: '42345678901234567' }, submittedAt: new Date(1),
  });
  await VoteDraft.create({
    userId: 'results-draft-fixture', choices: { [nominationId]: '42345678901234567' }, revision: 1,
  });
  await PollSettings.updateOne({ singleton: 'main' }, { closesAt: new Date() });
  const hidden = await request.get('/api/results');
  expect(hidden.headers()['cache-control']).toContain('no-store');
  expect(await hidden.json()).toEqual({ status: 'ended' });
  for (const role of ['guest', 'member', 'departed']) {
    const roleHeaders = { origin, cookie: cookie(role) };
    const preview = await request.get('/api/admin/results', { headers: roleHeaders });
    expect(preview.status()).toBe(401);
    expect(preview.headers()['cache-control']).toBe('private, no-store');
    expect((await request.post(publishPath, { headers: roleHeaders, data: dummyVersion })).status()).toBe(401);
  }
  expect((await request.post(publishPath, { headers: { ...headers, origin: 'https://other.test' }, data: dummyVersion })).status()).toBe(403);
  expect((await request.post(publishPath, { headers: { cookie: cookie('admin') }, data: dummyVersion })).status()).toBe(403);
  expect((await request.post(publishPath, { headers, data: { version: 'a'.repeat(600) } })).status()).toBe(413);
  const preview = adminResultsSchema.parse(await (await request.get('/api/admin/results', { headers })).json());
  if (preview.status !== 'preview') throw new Error('Expected preview');
  expect(JSON.stringify(preview)).not.toContain('results-fixture');
  expect(preview.nominations[0]?.candidates).toContainEqual({ rank: expect.any(Number), nickname: 'Departed', avatarUrl: null, votes: 1 });
  await page.goto('/admin/results/stream');
  await expect(page).toHaveURL(/\/admin$/);
  await context.addCookies([{ name: 'dota3_session', value: token('admin'), url: origin }]);
  await page.goto('/admin/results/stream');
  await expect(page.getByRole('heading', { name: 'API test award' })).toBeVisible();
  await expect(page.getByText('Голосов:')).toHaveCount(0);
  await page.goto('/admin/results');
  await expect(page.getByText('Голосов: 1')).toBeVisible();
  await page.getByRole('button', { name: 'Опубликовать на сайте' }).click();
  expect(await (await request.get('/api/results')).json()).toEqual({ status: 'ended' });
  await page.getByRole('button', { name: 'Подтвердить публикацию' }).click();
  await expect(page.getByRole('link', { name: 'Открыть опубликованные итоги' })).toBeVisible();
  const published = await request.get('/api/results');
  const publicPayload: unknown = await published.json();
  expect(publicPayload).toMatchObject({ status: 'published' });
  expect(JSON.stringify(publicPayload)).not.toMatch(/votes|choices|results-fixture/);
  expect((await request.put('/api/admin/settings', { headers, data: { title: 'Reopen poll', description: '', opensAt: null, closesAt: null } })).status()).toBe(409);
  expect((await request.post('/api/admin/nominations', { headers, data: {
    id: nominationId, title: 'Rename published category', active: true, sortOrder: 0,
    featuredIds: ['12345678901234567', '22345678901234567', discordId, '42345678901234567', '52345678901234567'],
  } })).status()).toBe(409);
  await context.clearCookies();
  await page.goto('/results');
  await expect(page.getByRole('heading', { name: 'API test award' })).toBeVisible();
  await expect(page.getByText('Departed', { exact: true })).toBeVisible();
  await expect(page.getByText('Голосов:')).toHaveCount(0);
});
