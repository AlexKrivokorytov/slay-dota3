type PollStatus = 'upcoming' | 'open' | 'ended' | 'closed';

type CountdownParts = { days: number; hours: number; minutes: number; seconds: number };

export function getCountdownParts(target: string | Date, now = new Date()): CountdownParts {
  const remainingSeconds = Math.max(0, Math.floor((new Date(target).getTime() - now.getTime()) / 1000));
  const days = Math.floor(remainingSeconds / 86400);
  const hours = Math.floor((remainingSeconds % 86400) / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;
  return { days, hours, minutes, seconds };
}

type PollWindow = {
  opensAt: string | Date | null;
  closesAt: string | Date | null;
};

export function getPollStatus(window: PollWindow, now = new Date()): PollStatus {
  if (!window.opensAt || !window.closesAt) return 'closed';

  const opensAt = new Date(window.opensAt).getTime();
  const closesAt = new Date(window.closesAt).getTime();
  const timestamp = now.getTime();

  if (!Number.isFinite(opensAt) || !Number.isFinite(closesAt) || closesAt <= opensAt) return 'closed';
  if (timestamp < opensAt) return 'upcoming';
  if (timestamp >= closesAt) return 'ended';
  return 'open';
}

export function isCompleteBallot(
  choices: Record<string, string>,
  nominationIds: string[],
  activeMemberIds: string[],
): boolean {
  if (nominationIds.length === 0 || Object.keys(choices).length !== nominationIds.length) return false;

  const members = new Set(activeMemberIds);
  return nominationIds.every((id) => {
    const choice = choices[id];
    return choice !== undefined && members.has(choice);
  });
}

export function getBallotProgress(choices: Record<string, string>, nominationIds: string[], activeMemberIds?: string[]) {
  const total = nominationIds.length;
  const activeMembers = activeMemberIds ? new Set(activeMemberIds) : null;
  const completed = nominationIds.filter((id) => {
    const choice = choices[id];
    return Boolean(choice) && choice !== undefined && (!activeMembers || activeMembers.has(choice));
  }).length;
  return { completed, total, percent: total ? Math.round((completed / total) * 100) : 0 };
}
