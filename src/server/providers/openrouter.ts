import type { ProviderConfig, ProviderStatus, QuotaWindow } from '../types.js';

interface OpenRouterKeyResponse {
  data?: {
    label?: string;
    limit?: number | null;
    limit_remaining?: number | null;
    limit_reset?: string | number | null;
    usage?: number;
    usage_daily?: number;
    usage_weekly?: number;
    usage_monthly?: number;
    is_free_tier?: boolean;
  };
}

const cache = new Map<string, { status: ProviderStatus; fetchedAt: number }>();
const CACHE_TTL_MS = 30_000;

export async function getOpenRouterStatus(config: ProviderConfig, force = false): Promise<ProviderStatus> {
  if (!config.apiKey) {
    return {
      id: config.id,
      name: config.name,
      type: config.type,
      enabled: config.enabled,
      status: 'idle',
      windows: [
        {
          key: 'credit',
          label: 'Credit Limit',
          usedPercent: null,
          resetsAt: null,
          windowMinutes: null,
          detailText: 'Add OpenRouter API Key in provider settings',
        },
      ],
      lastUpdatedAt: null,
    };
  }

  const cached = cache.get(config.id);
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.status;
  }

  try {
    const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const body = (await res.json()) as OpenRouterKeyResponse;
    const d = body.data;
    if (!d) throw new Error('Empty response payload');

    const limit = typeof d.limit === 'number' ? d.limit : null;
    const remaining = typeof d.limit_remaining === 'number' ? d.limit_remaining : null;
    const used = typeof d.usage === 'number' ? d.usage : 0;

    let usedPercent: number | null = null;
    if (limit && limit > 0 && remaining !== null) {
      usedPercent = Math.min(100, Math.max(0, Math.round(((limit - remaining) / limit) * 1000) / 10));
    }

    let resetsAt: number | null = null;
    if (typeof d.limit_reset === 'number') {
      resetsAt = d.limit_reset < 1e12 ? d.limit_reset * 1000 : d.limit_reset;
    }

    const windows: QuotaWindow[] = [
      {
        key: 'credit',
        label: limit ? `Key Limit ($${limit.toFixed(2)})` : 'Total Usage',
        usedPercent,
        resetsAt,
        windowMinutes: null,
        detailText:
          remaining !== null && limit !== null
            ? `$${remaining.toFixed(2)} remaining · Today: $${(d.usage_daily ?? 0).toFixed(3)}`
            : `Total: $${used.toFixed(2)} · Today: $${(d.usage_daily ?? 0).toFixed(3)}`,
      },
    ];

    const statusLevel =
      usedPercent !== null
        ? usedPercent >= 95
          ? 'critical'
          : usedPercent >= 80
            ? 'warning'
            : 'ok'
        : 'ok';

    const result: ProviderStatus = {
      id: config.id,
      name: config.name,
      type: config.type,
      enabled: config.enabled,
      planType: d.is_free_tier ? 'Free Tier' : d.label || 'OpenRouter',
      status: statusLevel,
      windows,
      lastUpdatedAt: Date.now(),
    };

    cache.set(config.id, { status: result, fetchedAt: Date.now() });
    return result;
  } catch (err) {
    return {
      id: config.id,
      name: config.name,
      type: config.type,
      enabled: config.enabled,
      status: 'error',
      windows: [],
      lastUpdatedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Failed to fetch OpenRouter status',
    };
  }
}
