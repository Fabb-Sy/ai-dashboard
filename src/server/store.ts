import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DatabaseSchema, ProviderConfig, AppSettings } from './types.js';

const DEFAULT_DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DEFAULT_DATA_DIR, 'db.json');

function createDefaultDb(): DatabaseSchema {
  return {
    settings: {
      telegramBotToken: '',
      telegramChatId: '',
      discordWebhookUrl: '',
      syncSecret: crypto.randomBytes(16).toString('hex'),
      codexSessionsDir: path.join(os.homedir(), '.codex', 'sessions'),
      alertThresholds: {
        warn80: true,
        warn95: true,
        onReset: true,
      },
      pollingIntervalSec: 60,
    },
    providers: [
      {
        id: 'codex-default',
        name: 'OpenAI Codex',
        type: 'codex',
        enabled: true,
      },
      {
        id: 'gemini-default',
        name: 'Gemini (AGY / Pro)',
        type: 'gemini',
        enabled: true,
        timerDurationMinutes: 300, // 5-hour rolling window
        timerStartedAt: null,
        dailyResetTimezone: 'America/Los_Angeles',
      },
      {
        id: 'copilot-default',
        name: 'GitHub Copilot',
        type: 'copilot',
        enabled: true,
        monthlyResetDay: 1,
        manualUsedPercent: 0,
      },
    ],
    codexSnapshot: null,
    notifications: {
      sentAlerts: {},
    },
  };
}

export class Store {
  private data: DatabaseSchema;
  private filePath: string;

  constructor(filePath = DB_FILE) {
    this.filePath = filePath;
    this.data = this.load();
  }

  private load(): DatabaseSchema {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
        const defaults = createDefaultDb();
        return {
          settings: {
            ...defaults.settings,
            ...(parsed.settings || {}),
            alertThresholds: {
              ...defaults.settings.alertThresholds,
              ...(parsed.settings?.alertThresholds || {}),
            },
          },
          providers: Array.isArray(parsed.providers) && parsed.providers.length > 0
            ? parsed.providers
            : defaults.providers,
          codexSnapshot: parsed.codexSnapshot ?? null,
          notifications: parsed.notifications ?? defaults.notifications,
        };
      }
    } catch (err) {
      console.error('[Store] Failed to load db.json, using defaults:', err);
    }
    const fresh = createDefaultDb();
    this.saveData(fresh);
    return fresh;
  }

  private saveData(data: DatabaseSchema): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  private commit(): void {
    this.saveData(this.data);
  }

  getAll(): DatabaseSchema {
    return this.data;
  }

  getSettings(): AppSettings {
    return this.data.settings;
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.data.settings = {
      ...this.data.settings,
      ...patch,
      alertThresholds: {
        ...this.data.settings.alertThresholds,
        ...(patch.alertThresholds || {}),
      },
    };
    this.commit();
    return this.data.settings;
  }

  getProviders(): ProviderConfig[] {
    return this.data.providers;
  }

  getProvider(id: string): ProviderConfig | undefined {
    return this.data.providers.find((p) => p.id === id);
  }

  addProvider(provider: Omit<ProviderConfig, 'id'> & { id?: string }): ProviderConfig {
    const id = provider.id || `${provider.type}-${crypto.randomBytes(4).toString('hex')}`;
    const created: ProviderConfig = { ...provider, id };
    this.data.providers.push(created);
    this.commit();
    return created;
  }

  updateProvider(id: string, patch: Partial<ProviderConfig>): ProviderConfig | null {
    const idx = this.data.providers.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    this.data.providers[idx] = { ...this.data.providers[idx], ...patch, id };
    this.commit();
    return this.data.providers[idx];
  }

  deleteProvider(id: string): boolean {
    const before = this.data.providers.length;
    this.data.providers = this.data.providers.filter((p) => p.id !== id);
    if (this.data.providers.length !== before) {
      this.commit();
      return true;
    }
    return false;
  }

  getCodexSnapshot() {
    return this.data.codexSnapshot;
  }

  setCodexSnapshot(snapshot: DatabaseSchema['codexSnapshot']): void {
    this.data.codexSnapshot = snapshot;
    this.commit();
  }

  getNotificationState() {
    return this.data.notifications;
  }

  setNotificationAlert(
    key: string,
    state: { lastTier: 'none' | '80' | '95'; lastResetNotifiedAt: number | null },
  ): void {
    this.data.notifications.sentAlerts[key] = state;
    this.commit();
  }
}
