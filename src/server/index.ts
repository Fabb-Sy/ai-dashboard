import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { AlertScheduler } from './notifier/scheduler.js';
import { TelegramBotRunner } from './notifier/telegram.js';
import { createApiRouter } from './routes/api.js';
import { Store } from './store.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const store = new Store();
const telegramBot = new TelegramBotRunner(store);
const scheduler = new AlertScheduler(store);

const app = new Hono();
app.use('/api/*', cors());

app.route('/api', createApiRouter(store, telegramBot, scheduler));

// Serve built React static UI in production
const clientDistDir = path.resolve(process.cwd(), 'dist', 'client');
if (fs.existsSync(clientDistDir)) {
  app.use('/*', serveStatic({ root: './dist/client' }));
  app.get('*', (c) => {
    const indexHtml = fs.readFileSync(path.join(clientDistDir, 'index.html'), 'utf-8');
    return c.html(indexHtml);
  });
} else {
  app.get('/', (c) =>
    c.text('AI Usage Dashboard API is running. Run `npm run build` to serve the Web UI.'),
  );
}

telegramBot.start();
scheduler.start();

serve({ fetch: app.fetch, port: PORT, hostname: HOST }, (info) => {
  console.log(`🚀 AI Usage Dashboard listening on http://${HOST}:${info.port}`);
});
