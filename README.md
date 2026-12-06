# Slay Dota3 — developer guide

Private winter gaming awards for a Discord community. The app uses Next.js App Router, TypeScript, MongoDB Atlas with Mongoose, and a separate Discord.js bot. There is no Supabase dependency.

## Architecture

- `src/app`: public pages and Route Handlers.
- `src/components`: landing, authentication, voting, countdown, and admin UI.
- `src/lib`: MongoDB models, sessions, voting rules, request limits, and cache.
- `VotingService` owns draft/submission rules; `MongoVotingRepository` serializes writes through the account document inside transactions. Factories wire production dependencies, while tests use typed ports.
- Browser and bot responses are checked with shared Zod contracts before use. Voting UI state lives in `useVoting`; reusable panels and admin forms contain presentation logic.
- `bot/src/index.ts`: Discord `/vote`, member sync, and a small health endpoint.
- `docs/ROADMAP.md`: product principles and planned features.

The site owns the database connection. The bot calls the site's private API with `BOT_API_KEY`, checks the invoking guild member, issues one-time login codes, applies join/leave events, and periodically reconciles the roster. MongoDB stores members, codes, accounts, sessions, nominations, drafts, votes, suggestions, and poll settings.

## Requirements

- Node.js 20.9+ (Node 22 LTS recommended).
- MongoDB Atlas database and database user.
- MongoDB must support transactions (Atlas replica set, or a local replica set); standalone MongoDB servers are not supported for voting writes.
- Discord application and bot added to the community server.
- Enable **Server Members Intent** in the Discord Developer Portal.

## Local setup

```powershell
npm ci
Copy-Item .env.example .env.local
```

Fill `.env.local`:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Atlas connection string, with a database name in the path |
| `APP_URL` | Site URL; locally `http://localhost:3000` |
| `BOT_API_KEY` | Shared secret for site ↔ bot; use URL-safe random text |
| `ADMIN_PASSWORD_HASH` | bcrypt hash of the admin password, not the password itself |
| `DISCORD_BOT_TOKEN` | Bot token; keep private |
| `DISCORD_CLIENT_ID` | Discord application ID |
| `DISCORD_GUILD_ID` | Community server ID |
| `NEXT_PUBLIC_DISCORD_INVITE_URL` | Optional public server invite link |
| `BOT_PORT` | Local bot health port, defaults to `3001` |
| `TRUSTED_PROXY_HEADER` | Trusted client IP header; leave empty locally, set to `cf-connecting-ip` on Render |

Generate a bot API key:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Generate a bcrypt hash (replace the sample password and save the output in `ADMIN_PASSWORD_HASH`):

```powershell
node -e "require('bcryptjs').hash('choose-a-password', 12).then(console.log)"
```

Start the site and bot in separate terminals:

```powershell
npm run dev
npm run bot
```

Open `http://localhost:3000`. Bot health is at `http://localhost:3001/health`; it reports Discord/command readiness plus the timestamps and results of the latest full member sync and member event update.

## Discord login flow

1. A member runs `/vote` in the configured guild.
2. The bot verifies guild membership and asks the site for a one-time code.
3. The site stores only the code hash; the code expires after 10 minutes and can be redeemed once. The bot link puts the code in the URL fragment, and the form removes it from the address bar immediately.
4. The site sets an HttpOnly session cookie. Drafts autosave to MongoDB and the browser.
5. A complete ballot can be submitted once and remains private in MongoDB; the site does not send individual choices to Discord.

If a member leaves the configured server, the bot reports the event and the site deactivates the member and revokes their member sessions. Rejoining updates the profile but requires a new `/vote` code.

## Admin and moderation

Open `/admin` and enter the original password whose bcrypt hash is in `ADMIN_PASSWORD_HASH`. Configure the poll period, nominations, five featured members per nomination, and suggestions. Individual ballot choices are not returned by the admin API.

## Security and operations

- Never commit `.env`, `.env.local`, Discord tokens, or database credentials.
- Set the same `BOT_API_KEY` and `DISCORD_GUILD_ID` for the site and bot.
- Restrict MongoDB Atlas Network Access to the deployment's outbound IPs where possible.
- Public ballot data is cached briefly with bounded stale fallback. Rate-limit counters are shared in MongoDB Atlas, expire through a TTL index, and store hashed keys. Production startup requires `TRUSTED_PROXY_HEADER=cf-connecting-ip` on Render so IP-based limits use its trusted Cloudflare client-IP header; forwarded-for lists are ignored. Requests missing the trusted header fail closed instead of sharing a global rate-limit bucket.
- Admin mutation limits are applied after the admin session check, so unauthenticated requests cannot consume the administrator's write quota.
- Cookie-authenticated mutations require a matching `Origin` header or `Sec-Fetch-Site: same-origin`. Private API responses use `Cache-Control: private, no-store`.
- HTML responses use a per-request CSP nonce for scripts; production pages are dynamically rendered so the nonce cannot be reused from a static cache.
- The hero image is AVIF to keep transfer size small.

## Render deployment

Deploy the site as a Node Web Service (not a static export):

```text
Build: npm ci --include=dev && npm run build
Start: npm run start
```

The build creates the standalone server and copies its static assets into `.next/standalone`; the start command launches that server directly.

Set the production site URL in `APP_URL`, set `TRUSTED_PROXY_HEADER=cf-connecting-ip`, configure the other environment variables in Render, and allow Atlas connections from the service. Before release, verify that ingress overwrites or validates this header and that callers cannot spoof it, including through a direct origin URL. The environment variable alone does not establish trust. The bot is a separate service/process and must use the site's public URL. Its health server reads `PORT` when provided by the host.

### Бесплатный деплой сайта и бота

1. Создайте Web Service в Render из приватного репозитория, выберите Node и Free. Задайте команды сборки и запуска из блока выше. Используйте одинаковую поддерживаемую версию Node на обоих хостах, например 22.13+ из ветки 22.
2. В Environment сайта задайте `MONGODB_URI`, `APP_URL` (HTTPS, без завершающего слеша), `DISCORD_GUILD_ID`, `BOT_API_KEY`, `ADMIN_PASSWORD_HASH`, `TRUSTED_PROXY_HEADER=cf-connecting-ip`. При необходимости добавьте публичный `NEXT_PUBLIC_DISCORD_INVITE_URL` до сборки. В поле Render вставляйте bcrypt-хеш буквально, со знаками доллара. В локальном файле для Next.js экранируйте каждый доллар обратной косой чертой.
3. В Atlas добавьте исходящие диапазоны веб-сервиса Render в IP Access List. Дайте отдельному пользователю базы роль `readWrite` только в базе сайта. [Исходящие IP Render](https://render.com/docs/outbound-ip-addresses)
4. В домашнем регионе Oracle создайте VM с пометкой Always Free, Ubuntu и SSH-ключом. Разрешите входящий SSH со своего IP. Для работы Discord-бота достаточно исходящего HTTPS и соединения с Discord Gateway. Порт 3001 в правилах входящего трафика открывать не требуется. Oracle может вернуть простаивающую VM в пул ресурсов. Сайт на Render Free засыпает через 15 минут без входящего трафика, поэтому первый запрос может занять около минуты. [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [Render Free](https://render.com/docs/free)

На Ubuntu установите Git и Node.js с npm. Следующие команды предполагают пользователя `ubuntu`, доступ к приватному репозиторию по отдельному SSH deploy key с правом чтения и доступность Node и npm в системном PATH.

```bash
git clone git@github.com:YOUR_LOGIN/slay-dota3.git ~/slay-dota3
cd ~/slay-dota3
node --version
npm ci --omit=dev
umask 077
touch ~/.slay-dota3-bot.env
chmod 600 ~/.slay-dota3-bot.env
nano ~/.slay-dota3-bot.env
```

Заполните файл значениями `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_GUILD_ID`, `APP_URL` и `BOT_API_KEY`, по одному `KEY=value` на строку. Последние три должны совпадать с настройками сайта. Включите Server Members Intent в Discord и установите приложение на сервер со scopes `bot` и `applications.commands`.

```bash
sudo tee /etc/systemd/system/slay-dota3-bot.service >/dev/null <<'UNIT'
[Unit]
Description=Slay Dota3 Discord bot
After=network-online.target
Wants=network-online.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/slay-dota3
EnvironmentFile=/home/ubuntu/.slay-dota3-bot.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/env npm run bot:start
Restart=on-failure
RestartSec=10
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now slay-dota3-bot
sudo journalctl -u slay-dota3-bot -n 30 --no-pager
curl -sS http://127.0.0.1:3001/health
```

Перед открытием голосования проверьте `commandRegistered: true`, `lastFullSyncSucceeded: true` и свежий `lastFullSyncAt`. После исправления ошибки регистрации перезапустите сервис командой `sudo systemctl restart slay-dota3-bot`. На тестовом Discord-сервере пройдите путь от `/vote` до отправки, включая обновление страницы с черновиком, и отдельно проверьте вход в админку. На реальном ingress подтвердите гарантии доверенного IP для каждого доступного имени сайта. До такой проверки IP-лимит остаётся неподтверждённым. При откате выберите предыдущий успешный релиз в Render, на VM переключитесь на соответствующий коммит, повторите `npm ci --omit=dev` и перезапустите сервис. Голоса в Atlas сохраняются.

## Checks

```powershell
npm test
npm run lint
npx tsc --noEmit
npm run build
npm run test:browser
```

Tests cover voting services, typed API contracts, access roles, request limits, origin validation, body size limits, privacy and caching. Browser tests use a separate Next.js build directory. UI scenarios stub API responses; the HTTP integration scenarios use real sessions against the dedicated local `dota3_browser_test` database and clear it before/after testing. Neither suite calls Discord or Atlas. Start the replica-set container below before `npm run test:browser`. On Windows tests use installed Microsoft Edge; on other platforms run `npx playwright install chromium` first. The normal dev server can stay running.

### Transaction integration tests

Use only the dedicated local database below. The test suite rejects other database URIs and drops `dota3_test` after execution.

```powershell
docker run --detach --name dota3-security-test-mongo --publish 127.0.0.1:27019:27019 mongo:8 --replSet rs0 --bind_ip_all --port 27019
docker exec dota3-security-test-mongo mongosh --port 27019 --quiet --eval "rs.initiate()"
$env:TEST_MONGODB_URI='mongodb://127.0.0.1:27019/dota3_test?replicaSet=rs0&directConnection=true'
npm run test:integration
npm run test:browser
docker rm --force --volumes dota3-security-test-mongo
```

The four transaction scenarios verify concurrent revisions, draft/submission races, duplicate submission and rollback against real MongoDB transactions. Without `TEST_MONGODB_URI`, the normal unit suite explicitly skips these scenarios. Browser HTTP scenarios separately verify sessions, access roles, origin/body limits, submission and private state through a real Next.js server. Both database names are disposable local fixtures; never replace them with a production URI.

### Privacy and rollout

Individual selections are never sent to Discord or returned by the admin API. Database operators can still link votes to Discord accounts; this is private voting on the site, not anonymous storage. Submitted votes hide any legacy drafts in API responses. New submissions atomically remove their draft. Existing records are preserved.

Back up Atlas before release. `votingRevision` is an additive account field initialized by `$inc` on first write; no destructive migration is required. Roll back application code without deleting votes, noting that an older version loses the new transaction guarantees. Monitor safe error codes and rates of 401/403/409/429 responses; never log request bodies, session cookies, login codes or selections. A real Discord smoke test and ingress-header verification remain deployment checks.

Fonts are bundled locally through Fontsource with the application; no Google Fonts request is required at runtime.
