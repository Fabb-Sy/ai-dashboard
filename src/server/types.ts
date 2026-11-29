export type ProviderType = 'codex' | 'gemini' | 'copilot' | 'openrouter' | 'custom';

export interface QuotaWindow {
  key: string;
  label: string;
  usedPercent: number | null;
  resetsAt: number | null; // Unix timestamp in milliseconds
  windowMinutes: number | null;
  detailText?: string;
}

export interface TokenSummary {
  input: number;
  output: number;
  total: number;
  contextWindow?: number;
}

export interface ProviderConfig {
  id: string;
  name: string;
  type: ProviderType;
  enabled: boolean;
  apiKey?: string;
  timerDurationMinutes?: number;
  timerStartedAt?: number | null; // Unix ms
  dailyResetTimezone?: string;
  monthlyResetDay?: number;
  manualUsedPercent?: number;
}

export interface ProviderStatus {
  id: string;
  name: string;
  type: ProviderType;
  enabled: boolean;
  planType?: string;
  status: 'ok' | 'warning' | 'critical' | 'idle' | 'error';
  windows: QuotaWindow[];
  tokens?: TokenSummary;
  lastUpdatedAt: number | null;
  error?: string;
}

export interface CodexSyncSnapshot {
  planType?: string;
  primary: {
    usedPercent: number;
    windowMinutes: number;
    resetsAt: number; // Unix ms
  } | null;
  secondary: {
    usedPercent: number;
    windowMinutes: number;
    resetsAt: number; // Unix ms
  } | null;
  tokens?: TokenSummary;
  source?: 'local-logs' | 'push-sync';
  syncedAt: number;
}

export interface AlertThresholds {
  warn80: boolean;
  warn95: boolean;
  onReset: boolean;
}

export interface AppSettings {
  telegramBotToken: string;
  telegramChatId: string;
  discordWebhookUrl: string;
  syncSecret: string;
  codexSessionsDir: string;
  alertThresholds: AlertThresholds;
  pollingIntervalSec: number;
}

export interface NotificationState {
  // Maps `${providerId}:${windowKey}` -> last notified state to prevent duplicate spam
  sentAlerts: Record<string, { lastTier: 'none' | '80' | '95'; lastResetNotifiedAt: number | null }>;
}

export interface DatabaseSchema {
  settings: AppSettings;
  providers: ProviderConfig[];
  codexSnapshot: CodexSyncSnapshot | null;
  notifications: NotificationState;
}
