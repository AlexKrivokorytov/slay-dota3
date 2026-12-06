export function isConfiguredGuild(interactionGuildId: string | null, configuredGuildId: string): boolean {
  return interactionGuildId !== null && interactionGuildId === configuredGuildId;
}
