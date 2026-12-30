import { expect, it } from 'vitest';
import { DEFAULT_POLL_DESCRIPTION, DEFAULT_POLL_TITLE, presentPollCopy } from './poll-copy';

it('replaces only the old game-themed defaults', () => {
  expect(presentPollCopy({ title: 'Игры года выбирает сообщество', description: 'Лучшая игра, лучший сюжет, лучший мультиплеер — решать вам. Голосуйте за любимые игры этой зимой.' }))
    .toEqual({ title: DEFAULT_POLL_TITLE, description: DEFAULT_POLL_DESCRIPTION });
  expect(presentPollCopy({ title: 'Свой заголовок', description: '' })).toEqual({ title: 'Свой заголовок', description: '' });
});
