import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseCodexJsonlContent, getCodexStatus } from '../src/server/providers/codex.js';
import { getCopilotStatus, getNextMonthlyResetUtc } from '../src/server/providers/copilot.js';
import { getGeminiStatus, getNextMidnightInTimezone } from '../src/server/providers/gemini.js';
import { Store } from '../src/server/store.js';

test('parseCodexJsonlContent extracts primary, secondary, and token counts', () => {
  const sampleJsonl = [
    JSON.stringify({ type: 'session_meta', payload: { id: 'abc' } }),
    JSON.stringify({
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 14676, output_tokens: 412, total_tokens: 15088 },
          model_context_window: 258400,
        },
        rate_limits: {
          limit_id: 'codex',
          plan_type: 'pro',
          primary: { used_percent: 24.5, window_minutes: 300, resets_at: 1800000000 },
          secondary: { used_percent: 12.0, window_minutes: 10080, resets_at: 1800500000 },
        },
      },
    }),
  ].join('\n');

  const parsed = parseCodexJsonlContent(sampleJsonl);
  assert.ok(parsed);
  assert.equal(parsed.planType, 'pro');
  assert.equal(parsed.primary?.usedPercent, 24.5);
  assert.equal(parsed.primary?.resetsAt, 1800000000 * 1000);
  assert.equal(parsed.secondary?.usedPercent, 12.0);
  assert.equal(parsed.tokens?.total, 15088);
});

test('getCodexStatus marks expired window as 0% while preserving resetsAt', () => {
  const status = getCodexStatus(
    { id: 'codex-1', name: 'Codex', type: 'codex', enabled: true },
    '/nonexistent-dir',
    {
      planType: 'plus',
      primary: { usedPercent: 85, windowMinutes: 300, resetsAt: 1000 },
      secondary: null,
      syncedAt: 500,
    },
  );
  assert.equal(status.windows[0].usedPercent, 0);
  assert.equal(status.windows[0].resetsAt, 1000);
});

test('getGeminiStatus computes 5h countdown and PT midnight reset', () => {
  const now = Date.UTC(2026, 10, 29, 10, 0, 0);
  const status = getGeminiStatus(
    {
      id: 'gem-1',
      name: 'Gemini',
      type: 'gemini',
      enabled: true,
      timerDurationMinutes: 300,
      timerStartedAt: now - 60 * 60 * 1000, // started 1h ago -> 20% elapsed
      dailyResetTimezone: 'America/Los_Angeles',
    },
    now,
  );
  assert.equal(status.windows[0].usedPercent, 20);
  assert.equal(status.windows[0].resetsAt, now + 4 * 60 * 60 * 1000);
  const nextMidnight = getNextMidnightInTimezone('America/Los_Angeles', now);
  assert.ok(nextMidnight > now);
});

test('getCopilotStatus computes next monthly reset UTC', () => {
  const now = Date.UTC(2026, 10, 15, 12, 0, 0); // Nov 15, 2026
  const nextReset = getNextMonthlyResetUtc(1, now);
  assert.equal(nextReset, Date.UTC(2026, 11, 1, 0, 0, 0)); // Dec 1, 2026
  const status = getCopilotStatus(
    { id: 'cop-1', name: 'Copilot', type: 'copilot', enabled: true, monthlyResetDay: 1 },
    now,
  );
  assert.equal(status.windows[0].resetsAt, nextReset);
});

test('Store persists settings and providers without native dependencies', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-dash-test-'));
  const dbPath = path.join(tmpDir, 'db.json');
  const store = new Store(dbPath);
  store.updateSettings({ telegramChatId: '123456' });
  const reloaded = new Store(dbPath);
  assert.equal(reloaded.getSettings().telegramChatId, '123456');
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
