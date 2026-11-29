import type { ProviderConfig, ProviderStatus } from '../types.js';

export function getCustomProviderStatus(config: ProviderConfig, nowMs = Date.now()): ProviderStatus {
  const durationMin = config.timerDurationMinutes ?? 300;
  const durationMs = durationMin * 60 * 1000;
  const used = config.manualUsedPercent ?? null;

  let resetsAt: number | null = null;
  let detailText = 'Timer idle — click Start to track reset';

  if (config.timerStartedAt) {
    const candidate = config.timerStartedAt + durationMs;
    if (nowMs < candidate) {
      resetsAt = candidate;
      detailText = `Active (${Math.round(durationMin / 60)}h window)`;
    } else {
      detailText = 'Reset complete — ready';
    }
  }

  return {
    id: config.id,
    name: config.name,
    type: config.type,
    enabled: config.enabled,
    planType: 'Custom',
    status: used !== null ? (used >= 95 ? 'critical' : used >= 80 ? 'warning' : 'ok') : resetsAt ? 'ok' : 'idle',
    windows: [
      {
        key: 'custom_timer',
        label: `${Math.round(durationMin / 60)}h Reset Window`,
        usedPercent: used,
        resetsAt,
        windowMinutes: durationMin,
        detailText,
      },
    ],
    lastUpdatedAt: config.timerStartedAt ?? nowMs,
  };
}
