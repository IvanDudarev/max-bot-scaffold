# MAX Bot Template (SQLite + Webhook)

[![Node.js Version](https://img.shields.io/badge/node-%3E%3D22.5.0-brightgreen)](https://nodejs.org/)
[![MAX Bot API](https://img.shields.io/badge/MAX-Bot%20API-blue)](https://dev.max.ru/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-blue)](https://nodejs.org/api/sqlite.html)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Универсальный шаблон для создания ботов в мессенджере **MAX**. Работает на встроенном в Node.js модуле `node:sqlite` — без отдельного сервера БД, без нативных зависимостей, без `npm install` для базы. Webhook, сессии в SQLite, разделение портов для бота и Express (Mini App).

## ✨ Возможности

- 🚀 **Webhook из коробки**: быстрый запуск без Long Polling, готовность к production.
- 🗄️ **SQLite + сессии**: состояния диалогов сохраняются в `bot_sessions`. База — файл `data/bot.db`, режим WAL, `busy_timeout=5000`.
- 🧩 **Ноль нативных зависимостей**: `node:sqlite` встроен в Node.js, не нужно компилировать `better-sqlite3` или ставить PostgreSQL.
- 🛡️ **Безопасность**: проверка `BOT_WEBHOOK_SECRET`, поддержка российских сертификатов (Минцифры).
- 📦 **Модульная структура**: команды, кнопки и диалоги разделены по папкам.
- 🖥️ **Mini App Ready**: Express-заглушка на отдельном порту для лендинга или Mini App.
- ⚙️ **PM2 + Scaffold**: генератор структуры проектов и конфиг для продакшн-сервера.

## 📋 Требования

- Node.js **22.5+** (`node:sqlite`). В Node 22.x модуль экспериментальный — при старте печатается `ExperimentalWarning`, это нормально. В Node 24+ — Release Candidate.
- Nginx (для проксирования HTTPS на Webhook)
- PM2 (`npm install -g pm2`)

> Отдельный сервер БД не нужен. База — файл на диске.

## 🚀 Быстрый старт

### 1. Клонирование репозитория и запуск

```bash
git clone https://github.com/ваш-аккаунт/ваш-репозиторий.git
cd ваш-репозиторий
node scaffold.js /путь/к/новому/проекту
cd /путь/к/новому/проекту
```

### 2. Установка зависимостей

```bash
npm install
```

Зависимостей три: `@maxhub/max-bot-api`, `dotenv`, `express`. `node:sqlite` ставить не нужно — он встроен в Node.

### 3. Настройка окружения

`.env` создаётся автоматически. Заполните:

```env
NODE_ENV=production

# Токен бота (получить у @MasterBot в MAX)
BOT_TOKEN=ваш_токен

# Webhook
BOT_WEBHOOK_SECRET=случайная_строка_для_проверки_запросов
DOMAIN=ваш-домен.ru
WEBHOOK_PORT=3001

# Express (Mini App / health-check)
PORT=3000

# SQLite
SQLITE_PATH=./data/bot.db
```

`DOMAIN` — голый домен, без `https://` и слэша. `PORT` и `WEBHOOK_PORT` не должны совпадать — `config.js` упадёт при старте.

### 4. Настройка базы данных

Отдельный сервер не нужен — файл `data/bot.db` создаётся автоматически при первой миграции.

```bash
npm run migrate
```

Миграции применяются один раз, каждая в своей транзакции. Факт применения — в таблице `_migrations`. Повторный запуск безопасен.

### 5. Запуск

Для разработки (в терминале):

```bash
NODE_EXTRA_CA_CERTS=certs/russian_trusted_root_ca.crt npm start
```

Для production (через PM2):

```bash
pm2 start ecosystem.config.cjs
pm2 save
```

`ecosystem.config.cjs` уже задаёт `NODE_EXTRA_CA_CERTS` и `cwd`. PM2 работает в `fork`-режиме — `cluster` использовать нельзя, SQLite не поддерживает несколько писателей.

### 6. Настройка Nginx (Webhook)

MAX требует HTTPS и стандартный порт 443. nginx проксирует пути на два порта — вебхук на 3001, всё остальное на 3000:

```nginx
location ^~ /webhook {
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
```

## 📁 Структура проекта

```text
bot/
├── certs/                     # Сертификаты Минцифры (bundle.crt и др.)
├── data/                      # SQLite: bot.db, bot.db-wal, bot.db-shm
├── logs/                      # Логи PM2 (error.log, out.log)
├── migrations/                # SQL-миграции (01_create_sessions.sql)
├── scripts/                   # Скрипты (migrate.js)
├── seeds/                     # Начальные данные (seed.js)
├── src/
│   ├── index.js               # Точка входа (запуск бота и Express)
│   ├── config.js              # Загрузка .env и проверка переменных
│   ├── db/
│   │   ├── db.js              # Подключение к SQLite (node:sqlite)
│   │   └── session-store.js   # Хранилище сессий в БД
│   ├── bot/
│   │   ├── index.js           # Создание бота, сессии, запуск Webhook
│   │   ├── commands/          # Команды (index.js, start.js, help.js)
│   │   ├── actions/           # Кнопки (index.js, example.js)
│   │   └── dialogs/           # Диалоги (index.js, example.js)
│   ├── mini-app/              # Express-заглушка (routes.js)
│   ├── services/              # (пусто) Бизнес-логика, интеграции
│   └── utils/                 # (пусто) Вспомогательные функции
├── .env                       # Переменные окружения
├── .gitignore
├── ecosystem.config.cjs       # Конфиг PM2
├── package.json
├── README.md
└── SETUP.md                   # Инструкция по настройке и деплою
```

## 🛠 Как добавить новое

**Новая команда:**
1. Создайте файл в `src/bot/commands/` (например, `profile.js`).
2. Экспортируйте функцию `async (ctx) => { ... }`.
3. Добавьте строку в `src/bot/commands/index.js`: `bot.command('profile', profileCommand)`.

**Новая кнопка (callback):**
1. Создайте файл в `src/bot/actions/`.
2. Добавьте обработчик в `src/bot/actions/index.js`: `bot.action('callback_data', handler)`.

**Новая таблица в БД:**
1. Создайте файл в `migrations/` (например, `02_add_users.sql`). Диалект — SQLite: `TEXT`/`INTEGER`/`REAL`, без `JSONB`, `TIMESTAMPTZ`, `SERIAL`.
2. Запустите `npm run migrate`.

**Бэкап базы:**
```bash
sqlite3 data/bot.db ".backup data/backup-$(date +%F).db"
```
`cp data/bot.db` на работающем процессе делать нельзя — получите битую базу.

## 🔒 Безопасность

- Никогда не коммитьте `.env` в Git (он уже в `.gitignore`). Папка `data/` с базой тоже в `.gitignore`.
- Используйте `BOT_WEBHOOK_SECRET` для проверки подлинности запросов от MAX.
- Для работы с API MAX на серверах в РФ может потребоваться установка сертификатов Минцифры (см. `SETUP.md`).

## ⚠️ Ограничения SQLite

- **Один писатель.** SQLite не масштабируется горизонтально. PM2 — только `fork`, не `cluster`. Несколько инстансов на одном файле → `SQLITE_BUSY` и потеря сессий.
- **Экспериментальный статус в Node 22.x.** При старте — `ExperimentalWarning`. На работу не влияет. В Node 24+ предупреждение уходит.
- **WAL-файлы.** `data/` содержит `bot.db`, `bot.db-wal`, `bot.db-shm`. Удалять `-wal` и `-shm` при остановленном процессе нельзя — потеряете последние транзакции.

## 📄 Лицензия

Этот проект распространяется под лицензией MIT.
