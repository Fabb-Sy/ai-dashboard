#!/usr/bin/env node
/**
 * Lightweight Codex Session Push Sync for Laptop -> Android/Docker Dashboard.
 * Zero external dependencies — uses only Node.js built-ins.
 *
 * Usage:
 *   node scripts/codex-sync.mjs --url "http://100.x.y.z:3000/api/sync/codex" --secret "<SYNC_SECRET>" --watch
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
function getArg(name, fallback = '') {
  const idx = args.indexOf(`--${name}`);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const targetUrl = getArg('url', process.env.SYNC_URL || '');
const secret = getArg('secret', process.env.SYNC_SECRET || '');
const sessionsDir = getArg('dir', path.join(os.homedir(), '.codex', 'sessions'));
const watchMode = args.includes('--watch');
const intervalSec = Number(getArg('interval', '30'));

if (!targetUrl || !secret) {
  console.error('Usage: node scripts/codex-sync.mjs --url "<URL>" --secret "<SECRET>" [--watch]');
  process.exit(1);
}

function collectJsonl(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsonl(full, out);
    else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      out.push({ file: full, mtimeMs: fs.statSync(full).mtimeMs });
    }
  }
  return out;
}

function normalizeMs(ts) {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return null;
  return ts < 1e12 ? ts * 1000 : ts;
}

function extractLatestSnapshot() {
  const files = collectJsonl(sessionsDir).sort((a, b) => b.mtimeMs - a.mtimeMs);
  for (const { file } of files.slice(0, 5)) {
    const lines = fs.readFileSync(file, 'utf-8').split(/\r?\n/);
    let latest = null;
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed.type !== 'event_msg' || parsed.payload?.type !== 'token_count') continue;
        const rl = parsed.payload.rate_limits;
        const usage = parsed.payload.info?.total_token_usage;
        const pReset = normalizeMs(rl?.primary?.resets_at);
        const sReset = normalizeMs(rl?.secondary?.resets_at);

        latest = {
          planType: rl?.plan_type || latest?.planType,
          primary: rl?.primary && pReset
            ? {
                usedPercent: Number(rl.primary.used_percent ?? 0),
                windowMinutes: Number(rl.primary.window_minutes ?? 300),
                resetsAt: pReset,
              }
            : latest?.primary ?? null,
          secondary: rl?.secondary && sReset
            ? {
                usedPercent: Number(rl.secondary.used_percent ?? 0),
                windowMinutes: Number(rl.secondary.window_minutes ?? 10080),
                resetsAt: sReset,
              }
            : latest?.secondary ?? null,
          tokens: usage
            ? {
                input: Number(usage.input_tokens ?? 0),
                output: Number(usage.output_tokens ?? 0),
                total: Number(usage.total_tokens ?? 0),
                contextWindow: parsed.payload.info?.model_context_window,
              }
            : latest?.tokens,
        };
      } catch {
        // skip malformed lines
      }
    }
    if (latest && (latest.primary || latest.secondary || latest.tokens)) return latest;
  }
  return null;
}

let lastPayloadHash = '';

async function syncOnce() {
  const snapshot = extractLatestSnapshot();
  if (!snapshot) {
    console.log('[codex-sync] No Codex session logs found in', sessionsDir);
    return;
  }

  const hash = JSON.stringify(snapshot);
  if (watchMode && hash === lastPayloadHash) return;

  const res = await fetch(targetUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secret}`,
    },
    body: hash,
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    console.error(`[codex-sync] Push failed: HTTP ${res.status}`);
    return;
  }

  lastPayloadHash = hash;
  console.log(
    `[codex-sync] Synced (${new Date().toLocaleTimeString()}) — 5h: ${snapshot.primary?.usedPercent ?? 'N/A'}%`,
  );
}

await syncOnce();
if (watchMode) {
  console.log(`[codex-sync] Watching ${sessionsDir} every ${intervalSec}s...`);
  setInterval(() => {
    syncOnce().catch((err) => console.error('[codex-sync] Error:', err.message));
  }, intervalSec * 1000);
}
