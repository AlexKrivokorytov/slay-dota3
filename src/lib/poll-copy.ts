export const DEFAULT_POLL_TITLE = 'Итоги года: выбираем своих';
export const DEFAULT_POLL_DESCRIPTION = 'Номинанты — участники нашего сервера: геймеры и не только. Выберите, кто заслужил награду в этом году.';

// Earlier defaults may still be stored in the database. They are replaced on read, never rewritten.
const LEGACY_TITLE = 'Игры года выбирает сообщество';
const LEGACY_DESCRIPTION = 'Лучшая игра, лучший сюжет, лучший мультиплеер — решать вам. Голосуйте за любимые игры этой зимой.';

export function presentPollCopy<T extends { title: string; description: string }>(settings: T): T {
  return {
    ...settings,
    title: settings.title === LEGACY_TITLE ? DEFAULT_POLL_TITLE : settings.title,
    description: settings.description === LEGACY_DESCRIPTION ? DEFAULT_POLL_DESCRIPTION : settings.description,
  };
}
