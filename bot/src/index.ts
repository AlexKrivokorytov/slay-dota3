import { parseApiResponse } from '../../src/lib/api-client';
import { issueCodeSchema, okSchema } from '../../src/lib/api-contracts';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import {
  Client,
  GatewayIntentBits,
  Events,
  MessageFlags,
  Routes,
  SlashCommandBuilder,
} from 'discord.js';
import { isConfiguredGuild } from '../../src/lib/discord-member';
import { botFailureDetails, createSerialQueue, normalizeBotAppUrl, retryTransientRequest, startBotServices } from '../../src/lib/bot-operations';

const token = process.env.DISCORD_BOT_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
const guildId = process.env.DISCORD_GUILD_ID;
const apiKey = process.env.BOT_API_KEY;
const appUrl = normalizeBotAppUrl(process.env.APP_URL ?? 'http://localhost:3000');
const port = Number(process.env.PORT ?? process.env.BOT_PORT ?? 3001);

if (!token || !clientId || !guildId || !apiKey) {
  throw new Error('Set DISCORD_BOT_TOKEN, DISCORD_CLIENT_ID, DISCORD_GUILD_ID, and BOT_API_KEY.');
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });
const command = new SlashCommandBuilder().setName('vote').setDescription('Получить код для входа и голосования');
const enqueueRosterOperation = createSerialQueue();
let fullSyncPending = false;
let setupRunning = false;
let commandRegistered = false;
let lastFullSyncAt: string | null = null;
let lastFullSyncSucceeded: boolean | null = null;
let lastMemberEventAt: string | null = null;
let lastMemberEventSucceeded: boolean | null = null;
let syncInterval: NodeJS.Timeout | undefined;

// Free web hosting suspends an idle site; a small static request every 10 minutes keeps it awake without touching the database.
const keepAliveInterval = appUrl.startsWith('https://')
  ? setInterval(() => void fetch(`${appUrl}/winter-night-640.avif`, { method: 'HEAD', signal: AbortSignal.timeout(90_000) }).catch(() => undefined), 10 * 60_000)
  : undefined;

async function performMemberSync() {
  let stage: 'discord_guild' | 'discord_members' | 'website_api' = 'discord_guild';
  try {
    const guild = await client.guilds.fetch(guildId!);
    stage = 'discord_members';
    const roster = await guild.members.fetch();
    const members = [...roster.values()].filter((member) => !member.user.bot).map((member) => ({
      discordId: member.id,
      nickname: member.displayName,
      username: member.user.username,
      avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 128 }),
    }));
    const syncId = randomUUID();
    const batchSize = 250;
    const batches = Array.from({ length: Math.max(1, Math.ceil(members.length / batchSize)) }, (_, index) => members.slice(index * batchSize, (index + 1) * batchSize));
    stage = 'website_api';
    for (const [index, batch] of batches.entries()) {
      const response = await retryTransientRequest(() => fetch(`${appUrl}/api/public/discord/sync`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, syncId, complete: index === batches.length - 1, members: batch }),
        signal: AbortSignal.timeout(30_000),
      }));
      await parseApiResponse(response, okSchema);
    }
    lastFullSyncAt = new Date().toISOString();
    lastFullSyncSucceeded = true;
    console.info(`Synced ${members.length} Discord members.`);
    return true;
  } catch (error) {
    lastFullSyncAt = new Date().toISOString();
    lastFullSyncSucceeded = false;
    console.error({ code: 'BOT_FULL_SYNC_FAILED', stage, ...botFailureDetails(error) });
    return false;
  }
}

function syncMembers() {
  if (fullSyncPending) return Promise.resolve(false);
  fullSyncPending = true;
  return enqueueRosterOperation(async () => {
    try {
      return await performMemberSync();
    } finally {
      fullSyncPending = false;
    }
  });
}

async function updateMemberStatus(payload: Record<string, unknown>) {
  const response = await retryTransientRequest(() => fetch(`${appUrl}/api/public/discord/member-status`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  }));
  await parseApiResponse(response, okSchema);
}

function reportMemberStatus(member: import('discord.js').GuildMember | import('discord.js').PartialGuildMember, active: boolean) {
  if (member.guild.id !== guildId || member.user.bot) return;
  const payload = active ? {
    guildId,
    discordId: member.id,
    active: true,
    nickname: member.displayName,
    username: member.user.username,
    avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 128 }),
  } : { guildId, discordId: member.id, active: false };
  void enqueueRosterOperation(async () => {
    lastMemberEventAt = new Date().toISOString();
    try {
      await updateMemberStatus(payload);
      lastMemberEventSucceeded = true;
    } catch (error) {
      lastMemberEventSucceeded = false;
      throw error;
    }
  })
    .catch(() => console.error({ code: 'BOT_MEMBER_SYNC_FAILED' }));
}

client.on(Events.ClientReady, async () => {
  if (setupRunning) return;
  setupRunning = true;
  console.info(`Discord bot ready as ${client.user?.tag}.`);
  try {
    commandRegistered = await startBotServices(() => {
      syncInterval ??= setInterval(() => void syncMembers(), 30 * 60_000);
      void syncMembers();
    }, () => fetch(`https://discord.com/api/v10${Routes.applicationGuildCommands(clientId!, guildId!)}`, {
      method: 'PUT',
      headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([command.toJSON()]),
      signal: AbortSignal.timeout(15_000),
    }));
    if (!commandRegistered) console.error({ code: 'BOT_COMMAND_REGISTRATION_FAILED' });
  } finally {
    setupRunning = false;
  }
});

client.on('guildMemberAdd', (member) => reportMemberStatus(member, true));
client.on('guildMemberRemove', (member) => reportMemberStatus(member, false));

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'vote') return;
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (!isConfiguredGuild(interaction.guildId, guildId!)) {
      await interaction.editReply('Запустите команду на сервере сообщества.');
      return;
    }
    const member = await interaction.guild?.members.fetch(interaction.user.id);
    if (!member) {
      await interaction.editReply('Не удалось проверить участие на сервере. Попробуйте ещё раз.');
      return;
    }
    const response = await fetch(`${appUrl}/api/public/discord/issue-code`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guildId: interaction.guildId,
        discordId: member.id,
        nickname: member.displayName,
        username: member.user.username,
        avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 128 }),
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) {
      console.error({ code: 'BOT_CODE_API_REJECTED', status: response.status });
      const message = response.status === 429
        ? 'Новый код можно запросить раз в минуту.'
        : response.status === 403
          ? 'Сначала присоединитесь к серверу сообщества.'
          : 'Не удалось получить код. Попробуйте позже.';
      await interaction.editReply(message);
      return;
    }
    const result = await parseApiResponse(response, issueCodeSchema);
    const link = `${appUrl}/auth#code=${encodeURIComponent(result.code)}`;
    try {
      await interaction.user.send(`Ваш одноразовый код для VOTE Winter: \`${result.code}\`\nВойти: ${link}\nКод действует 10 минут.`);
      await interaction.editReply('Код для входа отправлен вам в личные сообщения.');
    } catch {
      await interaction.editReply(`Не удалось отправить личное сообщение. Ваш одноразовый код: \`${result.code}\`\nВойти: ${link}\nНикому не пересылайте его; код действует 10 минут.`);
    }
  } catch {
    console.error({ code: 'BOT_CODE_FAILED' });
    if (interaction.deferred) {
      await interaction.editReply('Сервис входа временно недоступен. Попробуйте позже.').catch(() => undefined);
    }
  }
});

const healthServer = createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    const discordReady = client.isReady();
    response.writeHead(discordReady && commandRegistered ? 200 : 503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    response.end(JSON.stringify({
      ok: discordReady && commandRegistered,
      discordReady,
      commandRegistered,
      lastFullSyncAt,
      lastFullSyncSucceeded,
      lastMemberEventAt,
      lastMemberEventSucceeded,
    }));
    return;
  }
  response.writeHead(404);
  response.end();
}).listen(port, () => console.info(`Bot health endpoint listening on ${port}.`));

function shutdown() {
  if (syncInterval) clearInterval(syncInterval);
  if (keepAliveInterval) clearInterval(keepAliveInterval);
  client.destroy();
  healthServer.close();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

void client.login(token);
