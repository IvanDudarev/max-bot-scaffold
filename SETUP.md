# Установка бота (SQLite + webhook)

Пошагово: от пустого файла базы до работающего бота в MAX. Команды выполняются в папке проекта.

## 0. Что нужно

- Node.js **22.5+** (`node -v`) — нужен встроенный модуль `node:sqlite`
- Домен с HTTPS на 443 (MAX не доставляет вебхуки на http и на нестандартные порты)
- Токен бота: business.max.ru → **Чат-боты** → бот → ⋮ → **Настройки**

> **Важно про Node.js.** `node:sqlite` появился в Node 22.5.0. В ветке 22.x он помечен как экспериментальный — при старте Node печатает `ExperimentalWarning: SQLite is an experimental feature`. Это нормально, на работу не влияет. В Node 24+ модуль стабилен. Если у вас Node 20 или ниже — шаблон не запустится, обновите Node.

---

## 1. База данных

Отдельный сервер не нужен. SQLite — это файл. Скрипт уже создал пустую папку `data/`; файл `data/bot.db` появится при первой миграции.

Если хотите положить базу в другое место — поменяйте `SQLITE_PATH` в `.env` (раздел 2). Относительный путь считается от корня проекта, абсолютный — как есть.

> 💡 В отличие от PostgreSQL, здесь не нужно создавать пользователя, базу и выдавать права. Файл базы создаётся автоматически с правами текущего пользователя. Если бот запускается под другим пользователем (например, `www-data` через PM2) — убедитесь, что у него есть доступ на запись в `data/`.

---

## 2. `.env`

`scaffold.js` уже создал `.env`. Обязательные переменные:

| Переменная | Что это |
|---|---|
| `BOT_TOKEN` | токен бота из business.max.ru |
| `BOT_WEBHOOK_SECRET` | 5–256 символов `[A-Za-z0-9_-]`: `openssl rand -hex 24` |
| `DOMAIN` | голый домен, без схемы и слэша: `bot.example.com` |
| `WEBHOOK_PORT` | порт, который слушает вебхук MAX (по умолчанию `3001`) |

Необязательные:

| Переменная | По умолчанию | Зачем |
|---|---|---|
| `SQLITE_PATH` | `./data/bot.db` | путь к файлу базы |
| `PORT` | `3000` | порт Express (health-check / Mini App) |
| `NODE_ENV` | `development` | `production` для PM2 |

`PORT` и `WEBHOOK_PORT` **не должны совпадать** — `config.js` упадёт с ошибкой при старте.

Секрет вебхука проверяется на каждом запросе: при неверном значении `/webhook` отвечает **404**, и MAX просто ретраит доставку.

---

## 3. Корневой сертификат Минцифры

`platform-api2.max.ru` подписан Russian Trusted Root CA, которого нет в хранилище Node. Без него бот падает на первом же запросе к Bot API.

`scaffold.js` уже скопировал сертификаты в `certs/`. Если их нет — скачайте:

```bash
curl -fsSL https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt \
  -o certs/russian_trusted_root_ca.crt
```

Переменная `NODE_EXTRA_CA_CERTS` уже прописана в `ecosystem.config.cjs` (для PM2). Для ручного запуска задавайте её явно (см. раздел 5).

---

## 4. Зависимости и схема

```bash
npm install
npm run migrate    # создаёт bot_sessions и _migrations
npm run seed       # заглушка, можно не запускать
```

Миграции применяются один раз, каждая в своей транзакции; факт применения — в таблице `_migrations`. Повторный `npm run migrate` безопасен.

После миграции в `data/` появятся три файла:

- `bot.db` — сама база;
- `bot.db-wal` — журнал WAL (см. раздел 10);
- `bot.db-shm` — разделяемая память WAL.

Все три — рабочие. Удалять `-wal` и `-shm` при остановленном процессе **нельзя**, это приведёт к потере последних транзакций.

---

## 5. Локальная проверка

```bash
NODE_EXTRA_CA_CERTS=certs/russian_trusted_root_ca.crt npm start
```

Ожидаемый вывод:

```
🚀 Запуск (development)
✅ node:sqlite подключён: /путь/к/проекту/data/bot.db
[Bot] Webhook: https://bot.example.com/webhook (port 3001)
[Express] http://127.0.0.1:3000 (заглушка под Mini App)
```

Проверить health-check:

```bash
curl -s http://127.0.0.1:3000/health
# {"status":"ok","db":"ok"}
```

---

## 6. nginx + HTTPS

Два порта: Express (3000) и вебхук MAX (3001). nginx проксирует их по путям:

```nginx
server {
  listen 443 ssl;
  server_name bot.example.com;

  ssl_certificate     /etc/letsencrypt/live/bot.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/bot.example.com/privkey.pem;

  location /webhook {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}

server {
  listen 80;
  server_name bot.example.com;
  return 301 https://$host$request_uri;
}
```

Caddy-эквивалент:

```
bot.example.com {
  reverse_proxy /webhook* 127.0.0.1:3001
  reverse_proxy 127.0.0.1:3000
}
```

Проверка, что снаружи всё доступно:

```bash
curl -s https://bot.example.com/health
```

---

## 7. Запуск в production (PM2)

```bash
pm2 start ecosystem.config.cjs
pm2 status
pm2 logs __PROJECT_NAME__
```

`ecosystem.config.cjs` уже задаёт `NODE_EXTRA_CA_CERTS`. После правки `.env`:

```bash
pm2 restart ecosystem.config.cjs --update-env
```

> Имя процесса — имя папки проекта.

**Важно:** PM2 должен работать в режиме `fork` (по умолчанию), **не `cluster`**. SQLite не поддерживает несколько писателей на один файл — cluster-режим гарантированно приведёт к `SQLITE_BUSY` и потере сессий.

---

## 8. Проверка в MAX

1. Найдите бота по нику, нажмите «Начать».
2. `/start` → приветствие.
3. `/help` → список команд.
4. `/example` → диалог-заглушка (см. `src/bot/dialogs/example.js`).

Регистрация вебхука происходит при каждом старте: бот сам вызывает `POST /subscriptions` на `https://<DOMAIN><WEBHOOK_PATH>`.

---

## 9. Mini App (если нужна)

1. Статика: положите файлы в `src/mini-app/public/`, они будут доступны по `https://<DOMAIN>/mini/`.
2. В business.max.ru: **Чат-боты** → бот → ⋮ → **Настройки** → URL мини-приложения `https://<DOMAIN>/mini/`.
3. API: добавьте маршруты в `src/mini-app/routes.js`.

---

## 10. Особенности SQLite, о которых надо знать

- **Один процесс — один писатель.** SQLite не масштабируется горизонтально. Если запустите несколько инстансов бота через PM2 cluster mode — они будут конкурировать за файл, ловить `SQLITE_BUSY` и терять сессии. PM2 должен работать в режиме `fork` (по умолчанию), не `cluster`.
- **WAL-режим** включён в `db.js`. Он даёт параллельное чтение при записи и `busy_timeout=5000` — пятисекундное ожидание при блокировке. Этого достаточно для одного бота.
- **Бэкапы.** Пока процесс работает — копировать `bot.db` `cp` **нельзя**: получите битую базу. Правильно:

  ```bash
  sqlite3 data/bot.db ".backup data/backup-$(date +%F).db"
  ```

  или остановите бота и копируйте все три файла (`bot.db`, `-wal`, `-shm`).
- **Восстановление.** Положите файл бэкапа на место `data/bot.db`, удалите `bot.db-wal` и `bot.db-shm`, запустите бота.

---

## 11. Если что-то пошло не так

**`Cannot find module 'node:sqlite'`** — Node.js старее 22.5. Обновите Node.

**`ExperimentalWarning: SQLite is an experimental feature`** — норма для Node 22.x, не ошибка. Убрать предупреждение можно флагом `NODE_NO_WARNINGS=1`, но лучше не надо.

**`NODE_EXTRA_CA_CERTS не задан`** — скачайте корневой сертификат (раздел 3) или запускайте вручную с переменной (раздел 5).

**`UNABLE_TO_GET_ISSUER_CERT_LOCALLY` / `unable to get local issuer certificate`** — то же: не подхватился CA. Проверьте, что файл существует и это PEM.

**`Не заданы обязательные переменные: ...`** — заполните `.env` (раздел 2).

**`PORT ... и WEBHOOK_PORT ... совпадают`** — разведите их в `.env`.

**`SQLITE_BUSY: database is locked`** — второй процесс пишет в тот же файл. Проверьте, не запущен ли бот дважды (`pm2 status`, `ps aux | grep node`). Если используете PM2 — переключите на `fork`-режим.

**`SQLITE_CANTOPEN: unable to open database file`** — нет прав на запись в `data/` или путь `SQLITE_PATH` указывает в несуществующую папку. Проверьте владельца каталога и что процесс запущен под нужным пользователем.

**`no such table: bot_sessions`** — не применены миграции: `npm run migrate`.

**Бот не отвечает на `/start`:**

- `pm2 logs <имя>` — есть ли `[Bot] Webhook: ...`;
- `curl -s https://<DOMAIN>/health` — отвечает ли сервис;
- nginx проксирует `/webhook` на `127.0.0.1:3001`;
- `BOT_WEBHOOK_SECRET` в `.env` и в MAX совпадают (иначе 404);
- домен и сертификат валидны: MAX не доставляет на самоподписанные и на http.

**`Webhook registration failed` / ошибка 401 при старте** — неверный `BOT_TOKEN` либо `DOMAIN` недоступен извне. Проверьте `curl https://<DOMAIN>/health` с другой машины.

---

## 12. Что дальше

- Команда → `src/bot/commands/` + `commands/index.js`
- Кнопка → `src/bot/actions/` + `actions/index.js`
- Состояние диалога → `ctx.session` (уже в SQLite)
- Таблица → новый `.sql` в `migrations/` + `npm run migrate`
- Mini App → `src/mini-app/routes.js`

---

## Настройка проекта (SQLite + webhook)

Пошаговая инструкция: от создания файла базы до запуска бота. Предполагается, что `scaffold.js` уже развернул структуру проекта, и вы находитесь в папке проекта.

---

### 1. Создание файла базы данных SQLite

Отдельный сервер и пользователь не нужны. SQLite — это файл на диске, который создаётся автоматически при первой миграции.

Папка `data/` уже создана `scaffold.js`. Файл `data/bot.db` появится после `npm run migrate` (раздел 4).

Если хотите положить базу в другое место — поменяйте `SQLITE_PATH` в `.env`:

```env
SQLITE_PATH=/var/lib/mybot/bot.db
```

Относительный путь считается от корня проекта, абсолютный — как есть. Убедитесь, что у пользователя, под которым запускается бот, есть права на запись в эту папку.

> 💡 В отличие от PostgreSQL, здесь **нет** шагов «создать пользователя», «создать базу», «выдать права на schema public». Всё делает SQLite при открытии файла.

---

### 2. Заполнение `.env`

Откройте `.env` в корне проекта и заполните:

```env
# Окружение
NODE_ENV=development

# Токен бота (получить у @MasterBot в MAX)
BOT_TOKEN=ваш_токен

# Webhook (обязательно для production)
BOT_WEBHOOK_SECRET=случайная_строка
DOMAIN=bot.example.com
WEBHOOK_PORT=3001

# Express (Mini App / health-check)
PORT=3000

# SQLite
SQLITE_PATH=./data/bot.db
```

**Пояснения:**

- `BOT_WEBHOOK_SECRET` — секретная строка, которую MAX присылает в заголовке для проверки, что запрос действительно от MAX. Придумайте случайную строку (например, `openssl rand -hex 32`).
- `DOMAIN` — публичный домен **без схемы и слэша**, например `bot.example.com`. Именно сюда MAX будет отправлять обновления. `config.js` собирает URL сам: `https://<DOMAIN><WEBHOOK_PATH>`.
- `PORT` — порт Express-заглушки (Mini App, health-check). Webhook слушает **свой порт** (`WEBHOOK_PORT`, по умолчанию `3001`), он задан в `src/config.js`.

> Если `BOT_TOKEN`, `BOT_WEBHOOK_SECRET`, `DOMAIN` или `WEBHOOK_PORT` пустые — `src/config.js` упадёт с понятной ошибкой при запуске. Если `PORT` и `WEBHOOK_PORT` совпадают — тоже упадёт.

---

### 3. Установка зависимостей

```bash
npm install
```

Установятся: `@maxhub/max-bot-api`, `dotenv`, `express`. `node:sqlite` ставить не нужно — он встроен в Node.js.

---

### 4. Применение миграций

```bash
npm run migrate
```

Скрипт:

- Открывает файл `data/bot.db` (создаёт, если нет).
- Включает WAL и `foreign_keys`.
- Создаёт служебную таблицу `_migrations`.
- Читает `migrations/*.sql` по алфавиту.
- Применяет только новые, каждую в отдельной транзакции.
- Записывает факт применения в `_migrations`.

После первого запуска появятся:

- таблица `bot_sessions` (для сессий);
- индекс по `updated_at`.

> 💡 В отличие от PostgreSQL-версии, триггера `update_updated_at_column()` нет — `updated_at` обновляется прямо в `ON CONFLICT` выражении в `session-store.js`. Это проще и не требует `plpgsql`.

---

### 5. Заполнение БД начальными данными (опционально)

```bash
npm run seed
```

Сейчас `seeds/seed.js` — заглушка. Если нужны начальные данные (тарифы, справочники, лимиты) — добавьте логику туда:

```javascript
import db from '../src/db/db.js';
db.prepare('INSERT INTO ...').run(...);
```

---

### 6. HTTPS для webhook

MAX требует HTTPS. Бот запускает webhook-сервер на порту `3001` (внутренний), а снаружи должен быть HTTPS-прокси.

**Nginx + Let's Encrypt**

```nginx
server {
  listen 443 ssl;
  server_name bot.example.com;

  ssl_certificate     /etc/letsencrypt/live/bot.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/bot.example.com/privkey.pem;

  # Webhook бота (порт 3001)
  location /webhook {
    proxy_pass http://127.0.0.1:3001/webhook;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }

  # Mini App / health-check (порт 3000)
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }
}
```

---

### 7. Запуск бота

#### Вариант А: для разработки (в терминале)

```bash
NODE_EXTRA_CA_CERTS=certs/russian_trusted_root_ca.crt npm start
```

Вы увидите:

```
🚀 Запуск (development)
✅ node:sqlite подключён: /путь/к/проекту/data/bot.db
[Bot] Webhook: https://bot.example.com/webhook (port 3001)
[Express] http://127.0.0.1:3000 (заглушка под Mini App)
```

Остановить — `Ctrl+C`.

#### Вариант Б: production (в фоне через PM2)

```bash
pm2 start ecosystem.config.cjs
```

PM2 запустит бота в фоне, будет перезапускать при падении и писать логи в `logs/out.log` и `logs/error.log`.

Проверить статус:

```bash
pm2 status
```

Смотреть логи:

```bash
pm2 logs <имя_проекта>
```

> Имя проекта = имя папки, куда развернули `scaffold.js`.

> ⚠️ PM2 должен работать в режиме `fork` (по умолчанию), **не `cluster`**. SQLite не поддерживает несколько писателей на один файл.

---

### 8. Проверка работы

В MAX найдите своего бота и отправьте:

```
/start
```

Бот должен ответить: `Hello World 👋`

```
/help
```

Бот должен показать список команд.

Если ответа нет — см. раздел 10.

---

### 9. Полезные команды PM2

```bash
pm2 start ecosystem.config.cjs                # запустить
pm2 restart ecosystem.config.cjs --update-env # перезапустить с обновлением env
pm2 stop <имя_проекта>                        # остановить
pm2 delete <имя_проекта>                      # удалить из PM2
pm2 logs <имя_проекта>                        # смотреть логи
pm2 status                                    # статус всех процессов
```

---

### 10. Если что-то пошло не так

**`Missing required env variables: BOT_TOKEN, BOT_WEBHOOK_SECRET, DOMAIN, WEBHOOK_PORT`** — заполните `.env` (шаг 2).

**`Cannot find module 'node:sqlite'`** — Node.js старее 22.5. Обновите Node.

**`SQLITE_CANTOPEN: unable to open database file`** — нет прав на запись в `data/` или путь `SQLITE_PATH` указывает в несуществующую папку. Проверьте владельца каталога и что процесс запущен под нужным пользователем.

**`SQLITE_BUSY: database is locked`** — второй процесс пишет в тот же файл. Проверьте, не запущен ли бот дважды (`pm2 status`, `ps aux | grep node`). Если используете PM2 — переключите на `fork`-режим.

**`no such table: bot_sessions`** — не применены миграции. Запустите `npm run migrate` (шаг 4).

**`ExperimentalWarning: SQLite is an experimental feature`** — норма для Node 22.x, не ошибка.

**Бот не отвечает на `/start`** — проверьте:

- `pm2 logs <имя_проекта>` (ошибки);
- что `DOMAIN` доступен извне (`curl https://bot.example.com/health`);
- что Nginx проксирует `/webhook` на порт `3001`;
- что `BOT_WEBHOOK_SECRET` в `.env` совпадает с тем, что MAX присылает (если секрет неверный, бот отвечает 404, и MAX ретраит доставку).

**`Webhook registration failed`** — `DOMAIN` недоступен извне или не HTTPS. Проверьте, что `https://bot.example.com/health` открывается (даже если отвечает 404 — главное, что HTTPS работает).

---

### 11. Что дальше

- **Новая команда** → `src/bot/commands/` + строка в `commands/index.js`.
- **Новая кнопка** → `src/bot/actions/` + строка в `actions/index.js`.
- **Новый диалог** → `src/bot/dialogs/` + вызов в `dialogs/index.js`.
- **Новая таблица** → новый `.sql` в `migrations/` (диалект SQLite: `TEXT`/`INTEGER`/`REAL`, без `JSONB`, `TIMESTAMPTZ`, `SERIAL`) + `npm run migrate`.
- **Запросы к БД** → `import db from './db/db.js'; db.prepare('...').get()/.all()/.run()`.
- **Mini App** → `src/mini-app/routes.js` (монтируется на `/mini`).

Структура сделана так, чтобы `src/index.js` не менялся при добавлении команд, кнопок и диалогов.
