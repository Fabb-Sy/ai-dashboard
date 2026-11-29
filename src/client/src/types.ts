export type ProviderType = 'codex' | 'gemini' | 'copilot' | 'openrouter' | 'custom';

export interface QuotaWindow {
  key: string;
  label: string;
  usedPercent: number | null;
  resetsAt: number | null;
  windowMinutes: number | null;
  detailText?: string;
}

export interface TokenSummary {
  input: number;
  output: number;
  total: number;
  contextWindow?: number;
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

export interface AppSettings {
  telegramBotToken: string;
  telegramChatId: string;
  discordWebhookUrl: string;
  syncSecret: string;
  codexSessionsDir: string;
  alertThresholds: {
    warn80: boolean;
    warn95: boolean;
    onReset: boolean;
  };
  pollingIntervalSec: number;
}
