import type { Store } from '../store.js';
import { formatDuration, resolveAllProviderStatuses } from '../providers/index.js';

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
): Promise<void> {
  if (!botToken.trim() || !chatId.trim()) return;

  const url = `https://api.telegram.org/bot${botToken.trim()}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId.trim(),
      text,
      parse_mode: 'HTML',
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Telegram sendMessage failed (${res.status}): ${errText.slice(0, 120)}`);
  }
}

export class TelegramBotRunner {
  private store: Store;
  private running = false;
  private offset = 0;
  private abortController: AbortController | null = null;
  private activeToken = '';

  constructor(store: Store) {
    this.store = store;
  }

  restart(): void {
    this.stop();
    const token = this.store.getSettings().telegramBotToken.trim();
    if (token) {
      this.start(token);
    }
  }

  start(token?: string): void {
    const resolvedToken = (token ?? this.store.getSettings().telegramBotToken).trim();
    if (!resolvedToken) return;
    if (this.running && this.activeToken === resolvedToken) return;

    this.stop();
    this.running = true;
    this.activeToken = resolvedToken;
    this.pollLoop(resolvedToken).catch((err) => {
      console.error('[Telegram] Poll loop exited:', err);
    });
  }

  stop(): void {
    this.running = false;
    this.activeToken = '';
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  private async pollLoop(token: string): Promise<void> {
    console.log('[Telegram] Long-polling started.');
    while (this.running && this.activeToken === token) {
      try {
        this.abortController = new AbortController();
        const url = `https://api.telegram.org/bot${token}/getUpdates?offset=${this.offset}&timeout=25`;
        const res = await fetch(url, { signal: this.abortController.signal });
        if (!res.ok) {
          await new Promise((r) => setTimeout(r, 5000));
          continue;
        }
        const data = (await res.json()) as {
          ok: boolean;
          result?: Array<{
            update_id: number;
            message?: { chat: { id: number }; text?: string };
          }>;
        };

        if (data.ok && Array.isArray(data.result)) {
          for (const update of data.result) {
            this.offset = update.update_id + 1;
            const msg = update.message;
            if (msg?.text && msg.chat?.id) {
              await this.handleCommand(token, String(msg.chat.id), msg.text.trim());
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') break;
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }

  private async handleCommand(token: string, chatId: string, text: string): Promise<void> {
    const cmd = text.split(/\s+/)[0].toLowerCase();
    const arg = text.slice(cmd.length).trim().toLowerCase();

    if (cmd === '/chatid') {
      await sendTelegramMessage(token, chatId, `Your Chat ID is: <code>${chatId}</code>`);
      return;
    }

    // Only allow authorized chatId if configured
    const configuredChatId = this.store.getSettings().telegramChatId.trim();
    if (configuredChatId && configuredChatId !== chatId) {
      await sendTelegramMessage(token, chatId, 'Unauthorized chat ID. Check dashboard Settings.');
      return;
    }

    if (cmd === '/start' && !arg) {
      await sendTelegramMessage(
        token,
        chatId,
        [
          '<b>AI Usage Dashboard Bot</b>',
          '',
          'Commands:',
          '• <code>/status</code> — Cek sisa limit & jadwal reset semua provider',
          '• <code>/start gemini</code> — Mulai timer 5 jam Gemini (AGY/Pro)',
          '• <code>/reset gemini</code> — Reset timer Gemini sekarang',
          '• <code>/chatid</code> — Lihat Chat ID kamu',
        ].join('\n'),
      );
      return;
    }

    if (cmd === '/status') {
      const statuses = await resolveAllProviderStatuses(this.store, true);
      const now = Date.now();
      const lines = ['<b>📊 AI Usage Status</b>', ''];
      for (const s of statuses) {
        lines.push(`<b>${s.name}</b>${s.planType ? ` (${s.planType})` : ''}`);
        for (const w of s.windows) {
          const pct = w.usedPercent !== null ? `${w.usedPercent}%` : '—';
          const resetStr = w.resetsAt ? `reset in ${formatDuration(w.resetsAt - now)}` : (w.detailText || 'idle');
          lines.push(`  • ${w.label}: <b>${pct}</b> (${resetStr})`);
        }
        if (s.tokens) {
          lines.push(`  • Tokens: ${s.tokens.total.toLocaleString()}`);
        }
        lines.push('');
      }
      await sendTelegramMessage(token, chatId, lines.join('\n'));
      return;
    }

    if (cmd === '/start' && arg.includes('gemini')) {
      const gemini = this.store.getProviders().find((p) => p.type === 'gemini');
      if (!gemini) {
        await sendTelegramMessage(token, chatId, 'Provider Gemini belum ada di dashboard.');
        return;
      }
      this.store.updateProvider(gemini.id, { timerStartedAt: Date.now(), manualUsedPercent: undefined });
      await sendTelegramMessage(
        token,
        chatId,
        '⏱️ <b>Gemini 5-Hour Timer dimulai!</b> Aku akan mengingatkan saat waktunya reset.',
      );
      return;
    }

    if (cmd === '/reset' && arg.includes('gemini')) {
      const gemini = this.store.getProviders().find((p) => p.type === 'gemini');
      if (gemini) {
        this.store.updateProvider(gemini.id, { timerStartedAt: null, manualUsedPercent: 0 });
      }
      await sendTelegramMessage(token, chatId, '✅ Timer Gemini di-reset.');
      return;
    }

    if (cmd === '/help') {
      await sendTelegramMessage(
        token,
        chatId,
        'Gunakan <code>/status</code>, <code>/start gemini</code>, <code>/reset gemini</code>, atau <code>/chatid</code>.',
      );
    }
  }
}
