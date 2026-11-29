import { Bell, Check, Copy, Eye, EyeOff, Save, Send } from 'lucide-react';
import { useState } from 'react';
import type { AppSettings } from '../types';

interface Props {
  settings: AppSettings;
  onSave: (updated: AppSettings) => Promise<void>;
  onTestNotification: () => Promise<{ telegram: boolean; discord: boolean; errors: string[] }>;
}

export function SettingsPanel({ settings, onSave, onTestNotification }: Props) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [showSecrets, setShowSecrets] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [testResult, setTestResult] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const syncUrl = `${window.location.origin}/api/sync/codex`;
  const syncCommand = `node scripts/codex-sync.mjs --url "${syncUrl}" --secret "${form.syncSecret}" --watch`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      await onSave(form);
      setSavedMsg('Pengaturan berhasil disimpan & bot di-update!');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTestResult('Mengirim test notifikasi...');
    const res = await onTestNotification();
    if (res.errors.length > 0) {
      setTestResult(`Sebagian gagal: ${res.errors.join(', ')}`);
    } else if (!res.telegram && !res.discord) {
      setTestResult('Belum ada Telegram Token atau Discord Webhook yang diisi.');
    } else {
      const sent = [res.telegram && 'Telegram', res.discord && 'Discord'].filter(Boolean).join(' & ');
      setTestResult(`Berhasil terkirim ke ${sent}!`);
    }
  }

  function copySyncCommand() {
    navigator.clipboard.writeText(syncCommand);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Telegram Bot */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-100">Telegram Bot (Gratis)</h3>
            <p className="text-xs text-slate-400">
              Buat bot di <span className="font-mono text-indigo-300">@BotFather</span>, lalu kirim{' '}
              <span className="font-mono text-indigo-300">/chatid</span> ke bot untuk dapat Chat ID.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSecrets((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
          >
            {showSecrets ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showSecrets ? 'Hide' : 'Show'}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Bot Token</label>
            <input
              type={showSecrets ? 'text' : 'password'}
              value={form.telegramBotToken}
              onChange={(e) => setForm({ ...form, telegramBotToken: e.target.value })}
              placeholder="123456:ABC-DEF..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Chat ID</label>
            <input
              type="text"
              value={form.telegramChatId}
              onChange={(e) => setForm({ ...form, telegramChatId: e.target.value })}
              placeholder="e.g. 987654321"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Discord Webhook */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <h3 className="text-base font-semibold text-slate-100">Discord Webhook (Gratis)</h3>
        <p className="mb-3 text-xs text-slate-400">
          Buka Server Settings &rarr; Integrations &rarr; Webhooks &rarr; Copy Webhook URL.
        </p>
        <input
          type={showSecrets ? 'text' : 'password'}
          value={form.discordWebhookUrl}
          onChange={(e) => setForm({ ...form, discordWebhookUrl: e.target.value })}
          placeholder="https://discord.com/api/webhooks/..."
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {/* Alert Rules */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-3 flex items-center gap-2">
          <Bell className="h-4 w-4 text-indigo-400" />
          <h3 className="text-base font-semibold text-slate-100">Pengingat Otomatis</h3>
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-slate-300">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.alertThresholds.warn80}
              onChange={(e) =>
                setForm({
                  ...form,
                  alertThresholds: { ...form.alertThresholds, warn80: e.target.checked },
                })
              }
              className="rounded accent-indigo-500"
            />
            Peringatan di 80%
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.alertThresholds.warn95}
              onChange={(e) =>
                setForm({
                  ...form,
                  alertThresholds: { ...form.alertThresholds, warn95: e.target.checked },
                })
              }
              className="rounded accent-indigo-500"
            />
            Peringatan Kritis di 95%
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.alertThresholds.onReset}
              onChange={(e) =>
                setForm({
                  ...form,
                  alertThresholds: { ...form.alertThresholds, onReset: e.target.checked },
                })
              }
              className="rounded accent-indigo-500"
            />
            Notif saat Kuota Reset
          </label>
        </div>
      </div>

      {/* Laptop Push Sync */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <h3 className="text-base font-semibold text-slate-100">Laptop Codex Push Sync</h3>
        <p className="mb-3 text-xs text-slate-400">
          Jalankan command ini di laptopmu agar log <span className="font-mono">~/.codex/sessions</span> otomatis terkirim ke HP second via Tailscale (hanya ~500 byte JSON).
        </p>

        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Sync Secret</label>
            <input
              type={showSecrets ? 'text' : 'password'}
              value={form.syncSecret}
              onChange={(e) => setForm({ ...form, syncSecret: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Local Codex Sessions Path (jika satu device)
            </label>
            <input
              type="text"
              value={form.codexSessionsDir}
              onChange={(e) => setForm({ ...form, codexSessionsDir: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
          <code className="overflow-x-auto whitespace-nowrap font-mono text-xs text-emerald-300">
            {syncCommand}
          </code>
          <button
            type="button"
            onClick={copySyncCommand}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Menyimpan...' : 'Save & Apply'}
        </button>

        <button
          type="button"
          onClick={handleTest}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
        >
          <Send className="h-4 w-4" />
          Test Notifikasi
        </button>

        {savedMsg && <span className="text-xs text-emerald-400">{savedMsg}</span>}
        {testResult && <span className="text-xs text-indigo-300">{testResult}</span>}
      </div>
    </form>
  );
}
