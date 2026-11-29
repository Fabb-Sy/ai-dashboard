import type { Store } from '../store.js';
import { formatDuration, resolveAllProviderStatuses } from '../providers/index.js';
import { sendDiscordWebhook } from './discord.js';
import { sendTelegramMessage } from './telegram.js';

export async function dispatchAlert(
  store: Store,
  opts: {
    title: string;
    message: string;
    color: number;
    fields?: Array<{ name: string; value: string; inline?: boolean }>;
  },
): Promise<{ telegram: boolean; discord: boolean; errors: string[] }> {
  const settings = store.getSettings();
  const errors: string[] = [];
  let telegram = false;
  let discord = false;

  if (settings.telegramBotToken && settings.telegramChatId) {
    try {
      const tgText = `<b>${opts.title}</b>\n${opts.message}`;
      await sendTelegramMessage(settings.telegramBotToken, settings.telegramChatId, tgText);
      telegram = true;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Telegram error');
    }
  }

  if (settings.discordWebhookUrl) {
    try {
      await sendDiscordWebhook(settings.discordWebhookUrl, {
        title: opts.title,
        description: opts.message,
        color: opts.color,
        fields: opts.fields,
      });
      discord = true;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Discord error');
    }
  }

  return { telegram, discord, errors };
}

export async function runSchedulerTick(store: Store, nowMs = Date.now()): Promise<void> {
  const settings = store.getSettings();
  const statuses = await resolveAllProviderStatuses(store);
  const notifState = store.getNotificationState();

  for (const provider of statuses) {
    for (const win of provider.windows) {
      const alertKey = `${provider.id}:${win.key}`;
      const prev = notifState.sentAlerts[alertKey] ?? {
        lastTier: 'none' as const,
        lastResetNotifiedAt: null,
      };

      // 1. Check reset completion for timer/window
      if (settings.alertThresholds.onReset && win.resetsAt !== null && nowMs >= win.resetsAt) {
        if (!prev.lastResetNotifiedAt || prev.lastResetNotifiedAt < win.resetsAt) {
          await dispatchAlert(store, {
            title: `🔄 ${provider.name} — Kuota Reset!`,
            message: `Window <b>${win.label}</b> sudah reset dan siap digunakan kembali.`,
            color: 0x3b82f6,
          });
          store.setNotificationAlert(alertKey, {
            lastTier: 'none',
            lastResetNotifiedAt: nowMs,
          });
          continue;
        }
      }

      // 2. Check usage thresholds (95% and 80%)
      if (win.usedPercent !== null) {
        const resetEta = win.resetsAt ? formatDuration(win.resetsAt - nowMs) : 'N/A';

        if (settings.alertThresholds.warn95 && win.usedPercent >= 95 && prev.lastTier !== '95') {
          await dispatchAlert(store, {
            title: `🚨 ${provider.name} — Hampir Habis (${win.usedPercent}%)`,
            message: `${win.label} mencapai ${win.usedPercent}%. Reset dalam ${resetEta}.`,
            color: 0xef4444,
          });
          store.setNotificationAlert(alertKey, {
            lastTier: '95',
            lastResetNotifiedAt: prev.lastResetNotifiedAt,
          });
        } else if (
          settings.alertThresholds.warn80 &&
          win.usedPercent >= 80 &&
          win.usedPercent < 95 &&
          prev.lastTier === 'none'
        ) {
          await dispatchAlert(store, {
            title: `⚠️ ${provider.name} — Peringatan Kuota (${win.usedPercent}%)`,
            message: `${win.label} sudah terpakai ${win.usedPercent}%. Reset dalam ${resetEta}.`,
            color: 0xf59e0b,
          });
          store.setNotificationAlert(alertKey, {
            lastTier: '80',
            lastResetNotifiedAt: prev.lastResetNotifiedAt,
          });
        } else if (win.usedPercent < 50 && prev.lastTier !== 'none') {
          // Window reset externally (e.g. Codex rolled over) -> reset alert tier
          store.setNotificationAlert(alertKey, {
            lastTier: 'none',
            lastResetNotifiedAt: prev.lastResetNotifiedAt,
          });
        }
      }
    }
  }
}

export class AlertScheduler {
  private store: Store;
  private timer: NodeJS.Timeout | null = null;

  constructor(store: Store) {
    this.store = store;
  }

  start(): void {
    this.stop();
    const intervalMs = Math.max(15, this.store.getSettings().pollingIntervalSec || 60) * 1000;
    this.timer = setInterval(() => {
      runSchedulerTick(this.store).catch((err) => {
        console.error('[Scheduler] Tick failed:', err);
      });
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  restart(): void {
    this.start();
  }
}
