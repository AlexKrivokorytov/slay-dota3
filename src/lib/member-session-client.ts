import { requestApi } from './api-client';
import { currentUserSchema, type User } from './api-contracts';

const changes = new EventTarget();
let pending: { controller: AbortController; result: Promise<User | null> } | undefined;

export function readMemberSession() {
  if (pending) return pending.result;

  const controller = new AbortController();
  const result = requestApi('/api/auth/me', currentUserSchema, {
    cache: 'no-store', signal: controller.signal,
  }).then(({ user }) => {
    controller.signal.throwIfAborted();
    return user;
  }).finally(() => {
    if (pending?.controller === controller) pending = undefined;
  });
  pending = { controller, result };
  return result;
}

export function subscribeToMemberSession(listener: () => void) {
  changes.addEventListener('change', listener);
  return () => changes.removeEventListener('change', listener);
}

export function memberSessionChanged() {
  const previous = pending;
  pending = undefined;
  previous?.controller.abort();
  changes.dispatchEvent(new Event('change'));
}
