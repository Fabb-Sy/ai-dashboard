import type { ProviderConfig, ProviderStatus } from '../types.js';

export function getNextMonthlyResetUtc(resetDay = 1, nowMs = Date.now()): number {
  const now = new Date(nowMs);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();

  const candidate = Date.UTC(year, month, resetDay, 0, 0, 0, 0);
  if (candidate > nowMs) return candidate;
  return Date.UTC(year, month + 1, resetDay, 0, 0, 0, 0);
}

export function getCopilotStatus(config: ProviderConfig, nowMs = Date.now()): ProviderStatus {
  const resetDay = config.monthlyResetDay ?? 1;
  const resetsAt = getNextMonthlyResetUtc(resetDay, nowMs);
  const used = config.manualUsedPercent ?? 0;

  return {
    id: config.id,
    name: config.name,
    type: config.type,
    enabled: config.enabled,
    planType: 'Individual / Pro',
    status: used >= 95 ? 'critical' : used >= 80 ? 'warning' : 'ok',
    windows: [
      {
        key: 'monthly',
        label: 'Monthly Quota Reset',
        usedPercent: used,
        resetsAt,
        windowMinutes: 43200,
        detailText: `Resets monthly on day ${resetDay} (00:00 UTC)`,
      },
    ],
    lastUpdatedAt: nowMs,
  };
}
