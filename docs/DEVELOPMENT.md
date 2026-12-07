# Разработка Slay Dota3

Закрытое зимнее голосование для участников Discord. Сайт на Next.js хранит бюллетени в MongoDB Atlas. Discord-бот выдаёт одноразовые коды входа и синхронизирует участников сервера.

## Запуск локально

Установи Node.js 22.13+ из ветки 22 и выполни в PowerShell.

```powershell
npm ci
Copy-Item .env.example .env.local
```

Заполни `.env.local` по шаблону при первом запуске. Для сайта нужны `APP_URL=http://localhost:3000`, подключение к MongoDB, bcrypt-хеш пароля админа, `BOT_API_KEY` и `DISCORD_GUILD_ID`. Для бота добавь `DISCORD_BOT_TOKEN` и `DISCORD_CLIENT_ID`. Включи **Server Members Intent** в настройках Discord-приложения. В локальном файле для Next.js экранируй знаки доллара в bcrypt-хеше как `\$`.

Открой два терминала в корне проекта.

| Что запустить | Команда | Адрес |
| --- | --- | --- |
| Сайт | `npm run dev` | `http://localhost:3000` |
| Бот | `npm run bot` | `http://localhost:3001/health` |

В `/admin` введи пароль, по которому был создан хеш. Настрой период и номинации. Затем вызови `/vote` на нужном Discord-сервере, открой полученную ссылку и пройди голосование.

## Проверки перед изменениями

```powershell
npm test
npm run lint
npx tsc --noEmit
npm run build
```

GitHub Actions запускает линтер, unit-тесты, сборку сайта и TypeScript для pull request и коммитов в `main`.

Для тестов транзакций и браузера используй отдельный локальный MongoDB replica set. Тестовые базы очищаются при запуске или завершении сценариев.

```powershell
docker run --rm --detach --name dota3-test-mongo --publish 127.0.0.1:27019:27019 mongo:8 --replSet rs0 --bind_ip_all --port 27019
docker exec dota3-test-mongo mongosh --port 27019 --quiet --eval "rs.initiate()"
```

Дождись, пока `rs.status()` покажет `PRIMARY`. На Linux и macOS предварительно установи браузер командой `npx playwright install chromium`. На Windows используется Microsoft Edge.

```powershell
$env:TEST_MONGODB_URI='mongodb://127.0.0.1:27019/dota3_test?replicaSet=rs0&directConnection=true'
npm run test:integration
npm run test:browser
docker stop dota3-test-mongo
```

## Где искать код

- `src/app` — страницы и API сайта.
- `src/components` — формы, голосование и админка.
- `src/lib/voting-service.ts` — правила сохранения черновика и отправки голоса.
- `bot/src/index.ts` — команда `/vote` и синхронизация Discord.

## Релиз

Сайт запускается как Node Web Service. Сборка — `npm ci --include=dev && npm run build`, запуск — `npm start`. Бот запускается отдельным процессом через `npm run bot:start`. Укажи публичный адрес сайта в `APP_URL` обоих процессов и одинаковые `BOT_API_KEY` и `DISCORD_GUILD_ID`. Доступ к Atlas нужен сайту.

Выборы участников доступны операторам базы. Сайт и бот сохраняют приватность бюллетеней в пользовательских интерфейсах. Подробности и проверки перед выпуском собраны в [отчёте по безопасности](SECURITY-REVIEW.md).
