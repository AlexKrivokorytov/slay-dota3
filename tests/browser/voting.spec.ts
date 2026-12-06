import { expect, test, type Page } from '@playwright/test';
import type { Ballot, Member, VoteState } from '../../src/lib/api-contracts';

const nominationId = '507f1f77bcf86cd799439011';
const member: Member = { discordId: '12345678901234567', nickname: 'Player One', username: 'one', avatarUrl: null };
const other: Member = { ...member, discordId: '22345678901234567', nickname: 'Player Two', username: 'two' };
const ballot: Ballot = {
  status: 'open', settings: { title: 'Test ballot', description: '', opensAt: null, closesAt: null },
  nominations: [{ id: nominationId, title: 'Test award', description: '', featuredIds: [member.discordId, other.discordId] }], members: [member, other],
};

async function setup(page: Page, state: VoteState = { draft: null, vote: null, suggestions: [] }): Promise<void> {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: { id: 'browser-user', nickname: 'Voter', avatarUrl: null } } }));
  await page.route('**/api/vote', (route) => route.fulfill({ json: ballot }));
  await page.route('**/api/vote/state', (route) => route.fulfill({ json: state }));
  await page.route('**/api/vote/draft', (route) => route.fulfill({ json: { saved: true, revision: 1 } }));
}

test('restores a draft and accepts only one submission even when localStorage cleanup fails', async ({ page }) => {
  await setup(page, { draft: { choices: { [nominationId]: member.discordId }, revision: 1 }, vote: null, suggestions: [] });
  await page.addInitScript(() => { Storage.prototype.removeItem = () => { throw new Error('storage unavailable'); }; });
  let submissions = 0;
  await page.route('**/api/vote/submit', async (route) => {
    submissions += 1;
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto('/vote');
  await expect(page.getByText('Выбрано: Player One')).toBeVisible();
  await page.getByRole('button', { name: 'Проверить и отправить голос' }).click();
  await page.getByRole('button', { name: 'Подтвердить и отправить', exact: true }).dblclick();
  await expect(page.getByRole('heading', { name: 'Голос принят!' })).toBeVisible();
  expect(submissions).toBe(1);
  await expect(page.getByText('Ваш выбор остаётся закрытым.', { exact: false })).toBeVisible();
});

test('shares the session request between the header and the ballot on initial load', async ({ page }) => {
  await setup(page);
  let reads = 0;
  await page.route('**/api/auth/me', async (route) => {
    reads += 1;
    await new Promise<void>((resolve) => setTimeout(resolve, 150));
    await route.fulfill({ json: { user: { id: 'browser-user', nickname: 'Voter', avatarUrl: null } } });
  });
  await page.goto('/vote');
  await expect(page.getByRole('button', { name: 'Player One', exact: true })).toBeVisible();
  await expect(page.getByRole('banner').getByText('Voter')).toBeVisible();
  expect(reads).toBe(1);
});

test('suspends parallax out of view and on reduced-motion or mobile layouts', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 750 });
  await page.goto('/');
  const hero = page.locator('.winter-hero');
  const offset = () => hero.evaluate((element) => (element as HTMLElement).style.getPropertyValue('--hero-image-y'));
  await expect.poll(offset).not.toBe('');
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await expect.poll(offset).toBe('');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(offset).not.toBe('');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(offset).toBe('');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(offset).not.toBe('');
  await page.setViewportSize({ width: 390, height: 750 });
  await expect.poll(offset).toBe('');
});

test('keeps guest navigation and long voting text within a 320 px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: null } }));
  await page.goto('/auth');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Войти' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await setup(page);
  const longNickname = 'Игрок'.repeat(20);
  const longTitle = 'Номинация'.repeat(15);
  await page.route('**/api/vote', (route) => route.fulfill({ json: {
    ...ballot,
    settings: { ...ballot.settings, title: longTitle },
    nominations: [{ ...ballot.nominations[0], title: longTitle }],
    members: [{ ...member, nickname: longNickname }, other],
  } }));
  await page.goto('/vote');
  await expect(page.getByRole('button', { name: longNickname, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('shows a draft conflict and loads the server copy only on request', async ({ page }) => {
  await setup(page, { draft: { choices: { [nominationId]: other.discordId }, revision: 2 }, vote: null, suggestions: [] });
  await page.route('**/api/vote/draft', (route) => route.fulfill({ json: { saved: false, revision: 3 } }));
  await page.goto('/vote');
  await page.getByRole('button', { name: 'Player One', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Загрузить серверную копию' })).toBeVisible();
  await expect(page.getByText('Выбрано: Player One')).toBeVisible();
  await page.getByRole('button', { name: 'Загрузить серверную копию' }).click();
  await expect(page.getByText('Выбрано: Player Two')).toBeVisible();
});

test('ignores corrupted local drafts and reports network save failures', async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => localStorage.setItem('dota3-vote-draft:browser-user', '{broken'));
  await page.route('**/api/vote/draft', (route) => route.abort());
  await page.goto('/vote');
  await page.getByRole('button', { name: 'Player One', exact: true }).click();
  await expect(page.getByText('Сохранено на устройстве')).toBeVisible();
});

test('renders a safe error when ballot JSON violates the contract', async ({ page }) => {
  await setup(page);
  await page.route('**/api/vote', (route) => route.fulfill({ json: { status: 'unexpected' } }));
  await page.goto('/vote');
  await expect(page.getByText('Формат ответа сервера изменился. Обновите страницу.')).toBeVisible();
});

test('keeps a submitted ballot private even if a browser draft is still present', async ({ page }) => {
  await setup(page, { draft: null, vote: { submittedAt: new Date().toISOString() }, suggestions: [] });
  await page.addInitScript(({ nominationId, memberId }) => localStorage.setItem('dota3-vote-draft:browser-user', JSON.stringify({ choices: { [nominationId]: memberId }, revision: Date.now() })), { nominationId, memberId: member.discordId });
  await page.goto('/vote');
  await expect(page.getByRole('heading', { name: 'Голос принят!' })).toBeVisible();
  await expect(page.getByText('Выбрано: Player One')).toHaveCount(0);
});

test('ignores a late autosave conflict after a newer choice was saved', async ({ page }) => {
  await setup(page);
  let releaseFirst: () => void = () => undefined;
  const pending = new Promise<void>((resolve) => { releaseFirst = resolve; });
  let requests = 0;
  let finishedFirst = false;
  await page.route('**/api/vote/draft', async (route) => {
    requests += 1;
    if (requests === 1) {
      await pending;
      await route.fulfill({ json: { saved: false, revision: 99 } }).catch(() => undefined);
      finishedFirst = true;
    } else await route.fulfill({ json: { saved: true, revision: 100 } });
  });
  await page.goto('/vote');
  await page.getByRole('button', { name: 'Player One', exact: true }).click();
  await expect.poll(() => requests).toBe(1);
  await page.getByRole('button', { name: 'Player Two', exact: true }).click();
  await expect(page.getByText('Черновик сохранён')).toBeVisible();
  releaseFirst();
  await expect.poll(() => finishedFirst).toBe(true);
  await expect(page.getByRole('button', { name: 'Загрузить серверную копию' })).toHaveCount(0);
  await expect(page.getByText('Выбрано: Player Two')).toBeVisible();
});

test('reads a Discord code from the fragment and clears the address before login', async ({ page }) => {
  await setup(page);
  await page.route('**/api/auth/redeem', (route) => route.fulfill({ json: { ok: true, nickname: 'Voter' } }));
  await page.goto('/auth#code=' + 'a'.repeat(32));
  await expect(page.locator('input[autocomplete="one-time-code"]')).toHaveValue('a'.repeat(32));
  await expect(page).toHaveURL('/auth');
  await page.getByRole('button', { name: 'Войти и открыть голосование' }).click();
  await expect(page).toHaveURL('/vote');
});

test('loads admin settings through validated API contracts', async ({ page }) => {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: null } }));
  await page.route('**/api/admin', (route) => route.fulfill({ json: { settings: ballot.settings, nominations: [], members: [], suggestions: [] } }));
  let saved = false;
  await page.route('**/api/admin/settings', async (route) => { saved = true; await route.fulfill({ json: { ok: true } }); });
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Админ-панель' })).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Настройки голосования сохранены.')).toBeVisible();
  expect(saved).toBe(true);
});
