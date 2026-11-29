import type { Store } from '../store.js';
import type { ProviderConfig, ProviderStatus } from '../types.js';
import { getCodexStatus } from './codex.js';
import { getCopilotStatus } from './copilot.js';
import { getCustomProviderStatus } from './custom.js';
import { getGeminiStatus } from './gemini.js';
import { getOpenRouterStatus } from './openrouter.js';

export async function resolveProviderStatus(
  provider: ProviderConfig,
  store: Store,
  force = false,
): Promise<ProviderStatus> {
  const settings = store.getSettings();

  switch (provider.type) {
    case 'codex':
      return getCodexStatus(provider, settings.codexSessionsDir, store.getCodexSnapshot());
    case 'gemini':
      return getGeminiStatus(provider);
    case 'copilot':
      return getCopilotStatus(provider);
    case 'openrouter':
      return getOpenRouterStatus(provider, force);
    case 'custom':
    default:
      return getCustomProviderStatus(provider);
  }
}

export async function resolveAllProviderStatuses(store: Store, force = false): Promise<ProviderStatus[]> {
  const providers = store.getProviders().filter((p) => p.enabled);
  return Promise.all(providers.map((p) => resolveProviderStatus(p, store, force)));
}

export function formatDuration(ms: number): string {
  if (ms <= 0) return 'now';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}
