/**
 * Decides whether a finished full sync may mark unseen members inactive.
 * An empty or mostly missing roster is treated as a Discord hiccup, not as a mass leave.
 */
export function canDeactivateUnseen(seen: number, unseen: number) {
  return seen > 0 && unseen <= seen;
}
