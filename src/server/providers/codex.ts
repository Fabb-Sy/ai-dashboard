import fs from 'node:fs';
import path from 'node:path';
import type { CodexSyncSnapshot, ProviderConfig, ProviderStatus, QuotaWindow } from '../types.js';

interface RawTokenCountPayload {
  type?: string;
  info?: {
    total_token_usage?: {
      input_tokens?: number;
      output_tokens?: number;
      total_tokens?: number;
    };
    model_context_window?: number;
  };
  rate_limits?: {
    limit_id?: string;
    plan_type?: string;
    primary?: {
      used_percent?: number;
      window_minutes?: number;
      resets_at?: number; // Unix seconds
    } | null;
    secondary?: {
      used_percent?: number;
      window_minutes?: number;
      resets_at?: number; // Unix seconds
    } | null;
  } | null;
}

function collectJsonlFiles(dir: string, out: Array<{ file: string; mtimeMs: number }> = []): Array<{ file: string; mtimeMs: number }> {
  if (!dir || !fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsonlFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      try {
        const stat = fs.statSync(full);
        out.push({ file: full, mtimeMs: stat.mtimeMs });
      } catch {
        // Ignore unreadable files
      }
    }
  }
  return out;
}

function normalizeResetMs(ts?: number | null): number | null {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return null;
  // Codex writes Unix seconds (~1.7e9); convert to ms if below 1e12
  return ts < 1e12 ? ts * 1000 : ts;
}

export function parseCodexJsonlContent(content: string): CodexSyncSnapshot | null {
  const lines = content.split(/\r?\n/);
  let latest = null as CodexSyncSnapshot | null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as { type?: string; payload?: RawTokenCountPayload };
      if (parsed.type !== 'event_msg' || parsed.payload?.type !== 'token_count') continue;

      const rl = parsed.payload.rate_limits;
      const usage = parsed.payload.info?.total_token_usage;
      const contextWindow = parsed.payload.info?.model_context_window;

      const primaryReset = normalizeResetMs(rl?.primary?.resets_at);
      const secondaryReset = normalizeResetMs(rl?.secondary?.resets_at);

      const hasRateLimits = Boolean(rl && (rl.primary || rl.secondary));
      const prev: CodexSyncSnapshot | null = latest;

      latest = {
        planType: rl?.plan_type || prev?.planType,
        primary: rl?.primary && primaryReset
          ? {
              usedPercent: Number(rl.primary.used_percent ?? 0),
              windowMinutes: Number(rl.primary.window_minutes ?? 300),
              resetsAt: primaryReset,
            }
          : hasRateLimits
            ? null
            : prev?.primary ?? null,
        secondary: rl?.secondary && secondaryReset
          ? {
              usedPercent: Number(rl.secondary.used_percent ?? 0),
              windowMinutes: Number(rl.secondary.window_minutes ?? 10080),
              resetsAt: secondaryReset,
            }
          : hasRateLimits
            ? null
            : prev?.secondary ?? null,
        tokens: usage
          ? {
              input: Number(usage.input_tokens ?? 0),
              output: Number(usage.output_tokens ?? 0),
              total: Number(usage.total_tokens ?? 0),
              contextWindow: typeof contextWindow === 'number' ? contextWindow : undefined,
            }
          : prev?.tokens,
        source: 'local-logs',
        syncedAt: Date.now(),
      };
    } catch {
      // Skip malformed JSONL lines
    }
  }

  return latest;
}

export function readLatestLocalCodexSnapshot(sessionsDir: string): CodexSyncSnapshot | null {
  const files = collectJsonlFiles(sessionsDir);
  if (files.length === 0) return null;

  files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  // Inspect up to 5 most recent session files until we find rate_limits
  for (const { file } of files.slice(0, 5)) {
    try {
      const content = fs.readFileSync(file, 'utf-8');
      const snapshot = parseCodexJsonlContent(content);
      if (snapshot && (snapshot.primary || snapshot.secondary || snapshot.tokens)) {
        return snapshot;
      }
    } catch {
      // Continue to next file
    }
  }
  return null;
}

export function getCodexStatus(
  config: ProviderConfig,
  sessionsDir: string,
  pushedSnapshot: CodexSyncSnapshot | null,
): ProviderStatus {
  const localSnapshot = readLatestLocalCodexSnapshot(sessionsDir);

  // Pick whichever snapshot is newer
  let snapshot: CodexSyncSnapshot | null = pushedSnapshot;
  if (localSnapshot && (!pushedSnapshot || localSnapshot.syncedAt >= pushedSnapshot.syncedAt)) {
    snapshot = localSnapshot;
  }

  if (!snapshot) {
    return {
      id: config.id,
      name: config.name,
      type: config.type,
      enabled: config.enabled,
      status: 'idle',
      windows: [
        {
          key: 'primary',
          label: '5-Hour Window',
          usedPercent: null,
          resetsAt: null,
          windowMinutes: 300,
          detailText: 'Waiting for laptop sync or local ~/.codex/sessions',
        },
      ],
      lastUpdatedAt: null,
    };
  }

  const now = Date.now();
  const windows: QuotaWindow[] = [];

  if (snapshot.primary) {
    const isExpired = now >= snapshot.primary.resetsAt;
    windows.push({
      key: 'primary',
      label: `${Math.round(snapshot.primary.windowMinutes / 60)}-Hour Window`,
      usedPercent: isExpired ? 0 : snapshot.primary.usedPercent,
      resetsAt: snapshot.primary.resetsAt,
      windowMinutes: snapshot.primary.windowMinutes,
      detailText: isExpired ? 'Window reset — ready' : undefined,
    });
  }

  if (snapshot.secondary) {
    const isExpired = now >= snapshot.secondary.resetsAt;
    const days = Math.round(snapshot.secondary.windowMinutes / (60 * 24));
    windows.push({
      key: 'secondary',
      label: days === 7 ? 'Weekly (7-Day)' : `${days}-Day Window`,
      usedPercent: isExpired ? 0 : snapshot.secondary.usedPercent,
      resetsAt: snapshot.secondary.resetsAt,
      windowMinutes: snapshot.secondary.windowMinutes,
      detailText: isExpired ? 'Weekly window reset — ready' : undefined,
    });
  }

  const maxUsed = Math.max(0, ...windows.map((w) => w.usedPercent ?? 0));
  const status = maxUsed >= 95 ? 'critical' : maxUsed >= 80 ? 'warning' : 'ok';

  return {
    id: config.id,
    name: config.name,
    type: config.type,
    enabled: config.enabled,
    planType: snapshot.planType,
    status,
    windows,
    tokens: snapshot.tokens,
    lastUpdatedAt: snapshot.syncedAt,
  };
}
