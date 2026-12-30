/** Drops choices for nominations that are no longer on the ballot, so an old draft cannot block submission. */
export function onlyCurrentChoices(choices: Record<string, string>, nominationIds: string[]): Record<string, string> {
  const current = new Set(nominationIds);
  return Object.fromEntries(Object.entries(choices).filter(([id]) => current.has(id)));
}
