#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const args = process.argv.slice(2);
const targetArg = args.find((a) => !a.startsWith('--'));
const force = args.includes('--force');

if (!targetArg) {
  console.error('❌ Укажите путь: node scaffold.js /путь/к/проекту [--force]');
  process.exit(1);
}

const ROOT = path.resolve(targetArg);
const PROJECT_NAME = path.basename(ROOT);
const SCRIPT_DIR = __dirname;
const SOURCE_CERTS = path.join(SCRIPT_DIR, 'certs');

const DIRS = [
  'certs',
  'data',
  'logs',
  'migrations',
  'seeds',
  'scripts',
  'src',
  'src/db',
  'src/bot',
  'src/bot/commands',
  'src/bot/actions',
  'src/bot/dialogs',
  'src/mini-app',
  'src/services',
  'src/utils',
];

const FILES = {
  '.gitignore': `node_modules/
.env
*.log
data/
certs/*.cer
certs/*.crt
`,

  'logs/error.log': '',
  'logs/out.log': '',
  'data/.gitkeep': '',

  '.env': `# Окружение
NODE_ENV=development

# Токен бота
BOT_TOKEN=

# Webhook
BOT_WEBHOOK_SECRET=
DOMAIN=
WEBHOOK_PORT=3001

# Express (Mini App / health-check)
PORT=3000

# SQLite (встроенный node:sqlite)
SQLITE_PATH=./data/bot.db
`,

  'package.json': JSON.stringify(
    {
      name: PROJECT_NAME,
      version: '0.1.0',
      description: 'Шаблон проекта для бота (node:sqlite + webhook)',
      type: 'module',
      main: 'src/index.js',
      engines: {
        node: '>=22.5.0',
      },
      scripts: {
        start: 'node src/index.js',
        migrate: 'node scripts/migrate.js',
        seed: 'node seeds/seed.js',
      },
      dependencies: {
        '@maxhub/max-bot-api': 'latest',
        dotenv: 'latest',
        express: 'latest',
      },
    },
    null,
    2
  ) + '\n',

  'ecosystem.config.cjs': `module.exports = {
  apps: [
    {
      name: '${PROJECT_NAME}',
      script: 'src/index.js',
      cwd: __dirname,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '300M',
      env: {
        NODE_EXTRA_CA_CERTS: __dirname + '/certs/bundle.crt',
      },
      error_file: 'logs/error.log',
      out_file: 'logs/out.log',
      merge_logs: true,
      time: true,
    },
  ],
};
`,

  'README.md': `# ${PROJECT_NAME}

Шаблон проекта для бота (node:sqlite + webhook).

> **Требование к Node.js:** \`>=22.5.0\` (встроенный модуль \`node:sqlite\`).
> В ветке Node 22.x модуль помечен как экспериментальный, при запуске будет выведено предупреждение; в Node 24+ — Release Candidate.

## Структура

\`\`\`text
${PROJECT_NAME}/
├── certs/
│   ├── bundle.crt
│   ├── Russian_Trusted_Root_CA.cer
│   ├── Russian_Trusted_Sub_CA.cer
│   └── Russian_Trusted_Sub_CA_2024.cer
├── data/
│   └── bot.db          # создаётся автоматически
├── logs/
│   ├── error.log
│   └── out.log
├── migrations/
│   └── 01_create_sessions.sql
├── seeds/
│   └── seed.js
├── scripts/
│   └── migrate.js
├── src/
│   ├── index.js
│   ├── config.js
│   ├── db/
│   │   ├── db.js
│   │   └── session-store.js
│   ├── bot/
│   │   ├── index.js
│   │   ├── commands/
│   │   │   ├── index.js
│   │   │   ├── start.js
│   │   │   └── help.js
│   │   ├── actions/
│   │   │   ├── index.js
│   │   │   └── example.js
│   │   └── dialogs/
│   │       ├── index.js
│   │       └── example.js
│   ├── mini-app/
│   │   └── routes.js
│   ├── services/
│   └── utils/
├── .env
├── .gitignore
├── ecosystem.config.cjs
├── package.json
├── SETUP.md
└── README.md
\`\`\`

## Запуск

См. \`SETUP.md\`.
`,

  'SETUP.md': `# Установка бота

Пошагово: от пустого файла базы до работающего бота в MAX. Команды выполняются в папке проекта.

## 0. Что нужно

- Node.js **22.5+** (\`node -v\`) — нужен встроенный модуль \`node:sqlite\`
- Домен с HTTPS на 443 (MAX не доставляет вебхуки на http и на нестандартные порты)
- Токен бота: business.max.ru → **Чат-боты** → бот → ⋮ → **Настройки**

> **Важно про Node.js.** \`node:sqlite\` появился в Node 22.5.0. В ветке 22.x он помечен как экспериментальный — при старте Node печатает \`ExperimentalWarning: SQLite is an experimental feature\`. Это нормально, на работу не влияет. В Node 24+ модуль стабилен. Если у вас Node 20 или ниже — шаблон не запустится, обновите Node.

---

## 1. База данных

Отдельный сервер не нужен. SQLite — это файл. Скрипт уже создал пустую папку \`data/\`; файл \`data/bot.db\` появится при первой миграции.

Если хотите положить базу в другое место — поменяйте \`SQLITE_PATH\` в \`.env\` (раздел 2). Относительный путь считается от корня проекта, абсолютный — как есть.

---

## 2. \`.env\`

\`scaffold.js\` уже создал \`.env\`. Обязательные переменные:

| Переменная | Что это |
|---|---|
| \`BOT_TOKEN\` | токен бота из business.max.ru |
| \`BOT_WEBHOOK_SECRET\` | 5–256 символов \`[A-Za-z0-9_-]\`: \`openssl rand -hex 24\` |
| \`DOMAIN\` | голый домен, без схемы и слэша: \`bot.example.com\` |
| \`WEBHOOK_PORT\` | порт, который слушает вебхук MAX (по умолчанию \`3001\`) |

Необязательные:

| Переменная | По умолчанию | Зачем |
|---|---|---|
| \`SQLITE_PATH\` | \`./data/bot.db\` | путь к файлу базы |
| \`PORT\` | \`3000\` | порт Express (health-check / Mini App) |
| \`NODE_ENV\` | \`development\` | \`production\` для PM2 |

\`PORT\` и \`WEBHOOK_PORT\` **не должны совпадать** — \`config.js\` упадёт с ошибкой при старте.

Секрет вебхука проверяется на каждом запросе: при неверном значении \`/webhook\`
отвечает **404**, и MAX просто ретраит доставку.

---

## 3. Корневой сертификат Минцифры

\`platform-api2.max.ru\` подписан Russian Trusted Root CA, которого нет в хранилище Node.
Без него бот падает на первом же запросе к Bot API.

\`scaffold.js\` уже скопировал сертификаты в \`certs/\`. Если их нет — скачайте:

\`\`\`bash
curl -fsSL https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt \\
  -o certs/russian_trusted_root_ca.crt
\`\`\`

Переменная \`NODE_EXTRA_CA_CERTS\` уже прописана в \`ecosystem.config.cjs\` (для PM2).
Для ручного запуска задавайте её явно (см. раздел 5).

---

## 4. Зависимости и схема

\`\`\`bash
npm install
npm run migrate    # создаёт bot_sessions и _migrations
npm run seed       # заглушка, можно не запускать
\`\`\`

Миграции применяются один раз, каждая в своей транзакции; факт применения — в таблице
\`_migrations\`. Повторный \`npm run migrate\` безопасен.

После миграции в \`data/\` появятся три файла:

- \`bot.db\` — сама база;
- \`bot.db-wal\` — журнал WAL (см. раздел 10);
- \`bot.db-shm\` — разделяемая память WAL.

Все три — рабочие. Удалять \`-wal\` и \`-shm\` при остановленном процессе **нельзя**,
это приведёт к потере последних транзакций.

---

## 5. Локальная проверка

\`\`\`bash
NODE_EXTRA_CA_CERTS=certs/russian_trusted_root_ca.crt npm start
\`\`\`

Ожидаемый вывод:

\`\`\`
🚀 Запуск (development)
✅ node:sqlite подключён: /путь/к/проекту/data/bot.db
[Bot] Webhook: https://bot.example.com/webhook (port 3001)
[Express] http://127.0.0.1:3000 (заглушка под Mini App)
\`\`\`

Проверить health-check:

\`\`\`bash
curl -s http://127.0.0.1:3000/health
# {"status":"ok","db":"ok"}
\`\`\`

---

## 6. nginx + HTTPS

Два порта: Express (3000) и вебхук MAX (3001). nginx проксирует их по путям:

\`\`\`nginx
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
\`\`\`

Caddy-эквивалент:

\`\`\`
bot.example.com {
  reverse_proxy /webhook* 127.0.0.1:3001
  reverse_proxy 127.0.0.1:3000
}
\`\`\`

Проверка, что снаружи всё доступно:

\`\`\`bash
curl -s https://bot.example.com/health
\`\`\`

---

## 7. Запуск в production (PM2)

\`\`\`bash
pm2 start ecosystem.config.cjs
pm2 status
pm2 logs __PROJECT_NAME__
\`\`\`

\`ecosystem.config.cjs\` уже задаёт \`NODE_EXTRA_CA_CERTS\`.
После правки \`.env\`:

\`\`\`bash
pm2 restart ecosystem.config.cjs --update-env
\`\`\`

> Имя процесса — имя папки проекта.

---

## 8. Проверка в MAX

1. Найдите бота по нику, нажмите «Начать».
2. \`/start\` → приветствие.
3. \`/help\` → список команд.
4. \`/example\` → диалог-заглушка (см. \`src/bot/dialogs/example.js\`).

Регистрация вебхука происходит при каждом старте: бот сам вызывает \`POST /subscriptions\`
на \`https://<DOMAIN><WEBHOOK_PATH>\`.

---

## 9. Mini App (если нужна)

1. Статика: положите файлы в \`src/mini-app/public/\`, они будут доступны по \`https://<DOMAIN>/mini/\`.
2. В business.max.ru: **Чат-боты** → бот → ⋮ → **Настройки** → URL мини-приложения
   \`https://<DOMAIN>/mini/\`.
3. API: добавьте маршруты в \`src/mini-app/routes.js\`.

---

## 10. Особенности SQLite, о которых надо знать

- **Один процесс — один писатель.** SQLite не масштабируется горизонтально. Если
  запустите несколько инстансов бота через PM2 cluster mode — они будут конкурировать
  за файл, ловить \`SQLITE_BUSY\` и терять сессии. PM2 должен работать в режиме
  \`fork\` (по умолчанию), не \`cluster\`.
- **WAL-режим** включён в \`db.js\`. Он даёт параллельное чтение при записи и
  \`busy_timeout=5000\` — пятисекундное ожидание при блокировке. Этого достаточно для
  одного бота.
- **Бэкапы.** Пока процесс работает — копировать \`bot.db\` \`cp\` **нельзя**: получите
  битую базу. Правильно:

  \`\`\`bash
  sqlite3 data/bot.db ".backup data/backup-$(date +%F).db"
  \`\`\`

  или остановите бота и копируйте все три файла (\`bot.db\`, \`-wal\`, \`-shm\`).
- **Восстановление.** Положите файл бэкапа на место \`data/bot.db\`, удалите
  \`bot.db-wal\` и \`bot.db-shm\`, запустите бота.

---

## 11. Если что-то пошло не так

**\`Cannot find module 'node:sqlite'\`** — Node.js старее 22.5. Обновите Node.

**\`ExperimentalWarning: SQLite is an experimental feature\`** — норма для Node 22.x,
не ошибка. Убрать предупреждение можно флагом \`NODE_NO_WARNINGS=1\`, но лучше не надо.

**\`NODE_EXTRA_CA_CERTS не задан\`** — скачайте корневой сертификат (раздел 3) или
запускайте вручную с переменной (раздел 5).

**\`UNABLE_TO_GET_ISSUER_CERT_LOCALLY\` / \`unable to get local issuer certificate\`** — то же:
не подхватился CA. Проверьте, что файл существует и это PEM.

**\`Не заданы обязательные переменные: ...\`** — заполните \`.env\` (раздел 2).

**\`PORT ... и WEBHOOK_PORT ... совпадают\`** — разведите их в \`.env\`.

**\`SQLITE_BUSY: database is locked\`** — второй процесс пишет в тот же файл. Проверьте,
не запущен ли бот дважды (\`pm2 status\`, \`ps aux | grep node\`). Если используете PM2 —
переключите на \`fork\`-режим.

**\`no such table: bot_sessions\`** — не применены миграции: \`npm run migrate\`.

**Бот не отвечает на \`/start\`:**

- \`pm2 logs <имя>\` — есть ли \`[Bot] Webhook: ...\`;
- \`curl -s https://<DOMAIN>/health\` — отвечает ли сервис;
- nginx проксирует \`/webhook\` на \`127.0.0.1:3001\`;
- \`BOT_WEBHOOK_SECRET\` в \`.env\` и в MAX совпадают (иначе 404);
- домен и сертификат валидны: MAX не доставляет на самоподписанные и на http.

**\`Webhook registration failed\` / ошибка 401 при старте** — неверный \`BOT_TOKEN\` либо
\`DOMAIN\` недоступен извне. Проверьте \`curl https://<DOMAIN>/health\` с другой машины.

---

## 12. Что дальше

- Команда → \`src/bot/commands/\` + \`commands/index.js\`
- Кнопка → \`src/bot/actions/\` + \`actions/index.js\`
- Состояние диалога → \`ctx.session\` (уже в SQLite)
- Таблица → новый \`.sql\` в \`migrations/\` + \`npm run migrate\`
- Mini App → \`src/mini-app/routes.js\`
`,

  'migrations/01_create_sessions.sql': `CREATE TABLE IF NOT EXISTS bot_sessions (
  session_key TEXT NOT NULL PRIMARY KEY,
  session_data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bot_sessions_updated_at
  ON bot_sessions (updated_at);
`,

  'seeds/seed.js': `// seeds/seed.js
// Заглушка: здесь будет логика заполнения БД начальными данными.
// Пример:
// import db from '../src/db/db.js';
// db.prepare('INSERT INTO ...').run(...);
`,

  'scripts/migrate.js': `// scripts/migrate.js
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');
const DB_PATH = process.env.SQLITE_PATH || path.join(__dirname, '..', 'data', 'bot.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(\`
  CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT NOT NULL PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
\`);

const applied = new Set(
  db.prepare('SELECT name FROM _migrations').all().map((r) => r.name)
);

const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();

const insertMigration = db.prepare('INSERT INTO _migrations (name) VALUES (?)');

function runInTransaction(fn) {
  db.exec('BEGIN');
  try {
    fn();
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
}

for (const file of files) {
  if (applied.has(file)) {
    console.log(\`⏭  уже применена: \${file}\`);
    continue;
  }
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
  console.log(\`📄 применяю: \${file}\`);
  runInTransaction(() => {
    db.exec(sql);
    insertMigration.run(file);
  });
  console.log(\`✅ применена: \${file}\`);
}

db.close();
console.log('\\n✅ Миграции завершены');
`,

  'src/config.js': `// src/config.js
import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const required = ['BOT_TOKEN', 'BOT_WEBHOOK_SECRET', 'DOMAIN', 'WEBHOOK_PORT'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error('❌ Missing required env variables:', missing.join(', '));
  process.exit(1);
}

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  domain: process.env.DOMAIN,

  bot: {
    token: process.env.BOT_TOKEN,
    secret: process.env.BOT_WEBHOOK_SECRET,
    webhookPort: Number(process.env.WEBHOOK_PORT) || 3001,
    webhookPath: '/webhook',
  },

  db: {
    path: process.env.SQLITE_PATH
      ? path.resolve(path.join(__dirname, '..'), process.env.SQLITE_PATH)
      : path.join(__dirname, '..', 'data', 'bot.db'),
  },
};

if (config.port === config.bot.webhookPort) {
  console.error(
    \`❌ PORT (\${config.port}) и WEBHOOK_PORT (\${config.bot.webhookPort}) совпадают. Разведите их в .env.\`
  );
  process.exit(1);
}

export default config;
`,

  'src/db/db.js': `// src/db/db.js
import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import config from '../config.js';

fs.mkdirSync(path.dirname(config.db.path), { recursive: true });

const db = new DatabaseSync(config.db.path);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

/**
 * Для SELECT возвращает массив строк,
 * для INSERT/UPDATE/DELETE — { changes, lastInsertRowid }.
 */
export function query(sql, params = []) {
  const stmt = db.prepare(sql);
  if (stmt.reader) {
    return stmt.all(...params);
  }
  return stmt.run(...params);
}

export function close() {
  db.close();
}

export default db;
`,

  'src/db/session-store.js': `// src/db/session-store.js
import db from './db.js';

const getStmt = db.prepare(
  'SELECT session_data FROM bot_sessions WHERE session_key = ?'
);
const setStmt = db.prepare(\`
  INSERT INTO bot_sessions (session_key, session_data, updated_at)
  VALUES (?, ?, datetime('now'))
  ON CONFLICT (session_key) DO UPDATE SET
    session_data = excluded.session_data,
    updated_at = datetime('now')
\`);
const deleteStmt = db.prepare('DELETE FROM bot_sessions WHERE session_key = ?');

export class SqliteSessionStore {
  async get(key) {
    const row = getStmt.get(key);
    return row ? JSON.parse(row.session_data) : undefined;
  }

  async set(key, value) {
    setStmt.run(key, JSON.stringify(value));
  }

  async delete(key) {
    deleteStmt.run(key);
  }
}

export const sessionStore = new SqliteSessionStore();
`,

  'src/bot/index.js': `// src/bot/index.js
import { Bot, session } from '@maxhub/max-bot-api';
import config from '../config.js';
import { sessionStore } from '../db/session-store.js';
import { registerCommands } from './commands/index.js';
import { registerActions } from './actions/index.js';
import { registerDialogs } from './dialogs/index.js';

let bot = null;

export async function startBot() {
  bot = new Bot(config.bot.token);

  bot.use(session({ store: sessionStore }));

  registerCommands(bot);
  registerActions(bot);
  registerDialogs(bot);

  await bot.api.setMyCommands([
    { name: 'start', description: 'Запустить бота' },
    { name: 'help', description: 'Справка' },
  ]);

  bot.on('bot_started', async (ctx) => {
    await ctx.reply('Добро пожаловать! 👋\\nЯ готов к работе. Напишите /help, чтобы узнать, что я умею.');
  });

  await bot.start({
    mode: 'webhook',
    options: {
      domain: config.domain,
      port: config.bot.webhookPort,
      path: config.bot.webhookPath,
      secret: config.bot.secret,
      allowedUpdates: ['message_created', 'bot_started', 'message_callback'],
    },
  });

  console.log(
    \`[Bot] Webhook: \${config.domain}\${config.bot.webhookPath} (port \${config.bot.webhookPort})\`
  );

  return bot;
}

export function getBot() {
  return bot;
}
`,

  'src/bot/commands/index.js': `// src/bot/commands/index.js
import { startCommand } from './start.js';
import { helpCommand } from './help.js';

export function registerCommands(bot) {
  bot.command('start', startCommand);
  bot.command('help', helpCommand);
}
`,

  'src/bot/commands/start.js': `// src/bot/commands/start.js
export async function startCommand(ctx) {
  await ctx.reply('Hello World 👋');
}
`,

  'src/bot/commands/help.js': `// src/bot/commands/help.js
export async function helpCommand(ctx) {
  await ctx.reply(
    'Доступные команды:\\n' +
      '/start — приветствие\\n' +
      '/help — эта справка'
  );
}
`,

  'src/bot/actions/index.js': `// src/bot/actions/index.js
import { exampleAction } from './example.js';

export function registerActions(bot) {
  bot.action('example', exampleAction);
}
`,

  'src/bot/actions/example.js': `// src/bot/actions/example.js
export async function exampleAction(ctx) {
  await ctx.answerOnCallback({ notification: 'Кнопка нажата' });
}
`,

  'src/bot/dialogs/index.js': `// src/bot/dialogs/index.js
import { registerExampleDialog } from './example.js';

export function registerDialogs(bot) {
  registerExampleDialog(bot);
}
`,

  'src/bot/dialogs/example.js': `// src/bot/dialogs/example.js
export function registerExampleDialog(bot) {
  bot.command('example', async (ctx) => {
    await ctx.reply('Как вас зовут?');
  });
}
`,

  'src/mini-app/routes.js': `// src/mini-app/routes.js
import { Router } from 'express';

const router = Router();

router.get('/', (req, res) => {
  res.send('Mini App (заглушка).');
});

export default router;
`,

  'src/index.js': `// src/index.js
import express from 'express';
import config from './config.js';
import db, { close as closeDb } from './db/db.js';
import { startBot } from './bot/index.js';
import miniAppRoutes from './mini-app/routes.js';

async function main() {
  console.log(\`🚀 Запуск (\${config.nodeEnv})\`);

  try {
    db.prepare('SELECT 1').get();
    console.log(\`✅ node:sqlite подключён: \${config.db.path}\`);
  } catch (err) {
    console.error('❌ Ошибка подключения к SQLite:', err.message);
    process.exit(1);
  }

  const bot = await startBot();

  const app = express();
  app.use(express.json());

  app.get('/health', (req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ status: 'ok', db: 'ok' });
    } catch (err) {
      res.status(503).json({ status: 'error', db: err.message });
    }
  });

  app.use('/mini', miniAppRoutes);
  app.use((req, res) => res.status(404).send('Not Found'));

  const server = app.listen(config.port, '127.0.0.1', () => {
    console.log(\`[Express] http://127.0.0.1:\${config.port} (заглушка под Mini App)\`);
  });

  const shutdown = async (signal) => {
    console.log(\`\\n\${signal} получен, останавливаем...\`);
    try { await bot.stop(); } catch (err) { console.error(err.message); }
    server.close();
    try { closeDb(); } catch (err) { console.error(err.message); }
    console.log('✅ Остановлено');
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('❌ Фатальная ошибка:', err);
  process.exit(1);
});
`,
};

// Создание папок
for (const dir of DIRS) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) {
    fs.mkdirSync(full, { recursive: true });
    console.log(`📁 создана папка: ${dir}`);
  } else {
    console.log(`⏭  папка уже есть: ${dir}`);
  }
}

// Создание файлов
for (const [rel, content] of Object.entries(FILES)) {
  const full = path.join(ROOT, rel);
  const dir = path.dirname(full);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(full) && !force) {
    console.log(`⏭  файл уже есть: ${rel}`);
    continue;
  }

  fs.writeFileSync(full, content, 'utf8');
  console.log(`📄 создан файл: ${rel}`);
}

// Копирование сертификатов
if (fs.existsSync(SOURCE_CERTS) && fs.statSync(SOURCE_CERTS).isDirectory()) {
  const targetCerts = path.join(ROOT, 'certs');
  if (!fs.existsSync(targetCerts)) fs.mkdirSync(targetCerts, { recursive: true });

  for (const entry of fs.readdirSync(SOURCE_CERTS)) {
    const src = path.join(SOURCE_CERTS, entry);
    const dest = path.join(targetCerts, entry);

    if (fs.statSync(src).isDirectory()) {
      fs.cpSync(src, dest, { recursive: true, force });
    } else {
      if (fs.existsSync(dest) && !force) {
        console.log(`⏭  сертификат уже есть: certs/${entry}`);
        continue;
      }
      fs.copyFileSync(src, dest);
    }
    console.log(`📎 скопирован сертификат: certs/${entry}`);
  }
}

console.log(`\n✅ Готово: ${ROOT}`);
console.log(`   Имя проекта: ${PROJECT_NAME}`);
console.log(`   Требуется Node.js >= 22.5.0 (встроенный node:sqlite)`);
