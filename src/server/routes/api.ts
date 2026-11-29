import { Hono } from 'hono';
import type { AlertScheduler } from '../notifier/scheduler.js';
import { dispatchAlert, runSchedulerTick } from '../notifier/scheduler.js';
import type { TelegramBotRunner } from '../notifier/telegram.js';
import { resolveAllProviderStatuses } from '../providers/index.js';
import type { Store } from '../store.js';
import type { AppSettings, CodexSyncSnapshot, ProviderConfig } from '../types.js';

export function createApiRouter(
  store: Store,
  telegramBot: TelegramBotRunner,
  scheduler: AlertScheduler,
): Hono {
  const api = new Hono();

  api.get('/health', (c) => c.json({ ok: true, time: Date.now() }));

  api.get('/dashboard', async (c) => {
    const force = c.req.query('force') === '1' || c.req.query('force') === 'true';
    const providers = await resolveAllProviderStatuses(store, force);
    const codexSnap = store.getCodexSnapshot();
    return c.json({
      providers,
      codexLastSyncedAt: codexSnap?.syncedAt ?? null,
      codexSource: codexSnap?.source ?? null,
      serverTime: Date.now(),
    });
  });

  api.get('/providers', (c) => {
    const list = store.getProviders().map((p) => ({
      ...p,
      apiKey: p.apiKey ? `${p.apiKey.slice(0, 6)}...${p.apiKey.slice(-4)}` : '',
      hasApiKey: Boolean(p.apiKey),
    }));
    return c.json({ providers: list });
  });

  api.post('/providers', async (c) => {
    const body = (await c.req.json()) as Partial<ProviderConfig>;
    if (!body.name || !body.type) {
      return c.json({ error: 'name and type are required' }, 400);
    }
    const created = store.addProvider({
      name: body.name.trim(),
      type: body.type,
      enabled: body.enabled ?? true,
      apiKey: body.apiKey?.trim() || undefined,
      timerDurationMinutes: body.timerDurationMinutes ?? 300,
      timerStartedAt: body.timerStartedAt ?? null,
      dailyResetTimezone: body.dailyResetTimezone || 'America/Los_Angeles',
      monthlyResetDay: body.monthlyResetDay ?? 1,
      manualUsedPercent: body.manualUsedPercent,
    });
    return c.json({ provider: created }, 201);
  });

  api.patch('/providers/:id', async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Partial<ProviderConfig>;
    const updated = store.updateProvider(id, body);
    if (!updated) return c.json({ error: 'Provider not found' }, 404);
    return c.json({ provider: updated });
  });

  api.post('/providers/:id/timer/start', (c) => {
    const id = c.req.param('id');
    const updated = store.updateProvider(id, {
      timerStartedAt: Date.now(),
      manualUsedPercent: undefined,
    });
    if (!updated) return c.json({ error: 'Provider not found' }, 404);
    return c.json({ provider: updated });
  });

  api.post('/providers/:id/timer/reset', (c) => {
    const id = c.req.param('id');
    const updated = store.updateProvider(id, {
      timerStartedAt: null,
      manualUsedPercent: 0,
    });
    if (!updated) return c.json({ error: 'Provider not found' }, 404);
    return c.json({ provider: updated });
  });

  api.delete('/providers/:id', (c) => {
    const id = c.req.param('id');
    const ok = store.deleteProvider(id);
    if (!ok) return c.json({ error: 'Provider not found' }, 404);
    return c.json({ ok: true });
  });

  api.get('/settings', (c) => {
    return c.json({ settings: store.getSettings() });
  });

  api.put('/settings', async (c) => {
    const body = (await c.req.json()) as Partial<AppSettings>;
    const updated = store.updateSettings(body);
    telegramBot.restart();
    scheduler.restart();
    return c.json({ settings: updated });
  });

  api.post('/settings/test-notification', async (c) => {
    const result = await dispatchAlert(store, {
      title: '🔔 Test Notifikasi — AI Usage Dashboard',
      message: 'Koneksi notifikasi berhasil! Kamu akan menerima pengingat saat kuota hampir habis atau reset.',
      color: 0x22c55e,
    });
    return c.json(result);
  });

  api.post('/sync/codex', async (c) => {
    const settings = store.getSettings();
    const authHeader = c.req.header('authorization') || '';
    const tokenHeader = c.req.header('x-sync-secret') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : tokenHeader.trim();

    if (!settings.syncSecret || token !== settings.syncSecret) {
      return c.json({ error: 'Unauthorized sync secret' }, 401);
    }

    const body = (await c.req.json()) as Partial<CodexSyncSnapshot>;
    const snapshot: CodexSyncSnapshot = {
      planType: body.planType,
      primary: body.primary ?? null,
      secondary: body.secondary ?? null,
      tokens: body.tokens,
      source: 'push-sync',
      syncedAt: Date.now(),
    };

    store.setCodexSnapshot(snapshot);
    await runSchedulerTick(store).catch(() => {});
    return c.json({ ok: true, syncedAt: snapshot.syncedAt });
  });

  return api;
}
