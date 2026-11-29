import type { ProviderConfig, ProviderStatus, QuotaWindow } from '../types.js';

/**
 * Computes the next midnight in a target IANA timezone (default: America/Los_Angeles for Gemini RPD).
 */
export function getNextMidnightInTimezone(timeZone = 'America/Los_Angeles', nowMs = Date.now()): number {
  const now = new Date(nowMs);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(now).map((p) => [p.type, p.value]),
  );

  const hour = Number(parts.hour === '24' ? '0' : parts.hour);
  const minute = Number(parts.minute);
  const second = Number(parts.second);

  const elapsedTodayMs = ((hour * 60 + minute) * 60 + second) * 1000;
  const msUntilMidnight = 24 * 60 * 60 * 1000 - elapsedTodayMs;
  return nowMs + msUntilMidnight;
}

export function getGeminiStatus(config: ProviderConfig, nowMs = Date.now()): ProviderStatus {
  const durationMin = config.timerDurationMinutes ?? 300;
  const durationMs = durationMin * 60 * 1000;
  const windows: QuotaWindow[] = [];

  let status: ProviderStatus['status'] = 'idle';

  if (config.timerStartedAt) {
    const resetsAt = config.timerStartedAt + durationMs;
    if (nowMs < resetsAt) {
      const elapsedPct = Math.min(100, Math.round(((nowMs - config.timerStartedAt) / durationMs) * 100));
      windows.push({
        key: 'session_5h',
        label: `${Math.round(durationMin / 60)}-Hour Session Timer`,
        usedPercent: config.manualUsedPercent ?? elapsedPct,
        resetsAt,
        windowMinutes: durationMin,
        detailText: config.manualUsedPercent !== undefined ? undefined : 'Elapsed window time',
      });
      status = (config.manualUsedPercent ?? 0) >= 95 ? 'critical' : (config.manualUsedPercent ?? 0) >= 80 ? 'warning' : 'ok';
    } else {
      windows.push({
        key: 'session_5h',
        label: `${Math.round(durationMin / 60)}-Hour Session Timer`,
        usedPercent: 0,
        resetsAt,
        windowMinutes: durationMin,
        detailText: 'Reset complete — click Start when you begin a session',
      });
      status = 'ok';
    }
  } else {
    windows.push({
      key: 'session_5h',
      label: `${Math.round(durationMin / 60)}-Hour Session Timer`,
      usedPercent: null,
      resetsAt: null,
      windowMinutes: durationMin,
      detailText: 'Timer idle — click Start or use /start gemini',
    });
  }

  const tz = config.dailyResetTimezone || 'America/Los_Angeles';
  windows.push({
    key: 'daily_pt',
    label: 'Daily Reset (Pacific Time)',
    usedPercent: null,
    resetsAt: getNextMidnightInTimezone(tz, nowMs),
    windowMinutes: 1440,
    detailText: 'Gemini RPD resets at 00:00 PT',
  });

  return {
    id: config.id,
    name: config.name,
    type: config.type,
    enabled: config.enabled,
    planType: 'Pro / AGY',
    status,
    windows,
    lastUpdatedAt: config.timerStartedAt ?? nowMs,
  };
}
