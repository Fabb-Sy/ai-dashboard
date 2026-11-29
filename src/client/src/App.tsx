import { Activity, Plus, RefreshCw, Settings as SettingsIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AddProviderModal } from './components/AddProviderModal';
import { ProviderCard } from './components/ProviderCard';
import { SettingsPanel } from './components/SettingsPanel';
import type { AppSettings, ProviderStatus, ProviderType } from './types';

export default function App() {
  const [tab, setTab] = useState<'dashboard' | 'settings'>('dashboard');
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [codexLastSyncedAt, setCodexLastSyncedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);

  const fetchDashboard = useCallback(async (force = false) => {
    try {
      const res = await fetch(`/api/dashboard${force ? '?force=1' : ''}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        providers: ProviderStatus[];
        codexLastSyncedAt: number | null;
      };
      setProviders(data.providers);
      setCodexLastSyncedAt(data.codexLastSyncedAt);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    const res = await fetch('/api/settings');
    if (res.ok) {
      const data = (await res.json()) as { settings: AppSettings };
      setSettings(data.settings);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    fetchSettings();
    const pollId = setInterval(() => fetchDashboard(false), 30_000);
    const tickId = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(pollId);
      clearInterval(tickId);
    };
  }, [fetchDashboard, fetchSettings]);

  async function handleStartTimer(id: string) {
    await fetch(`/api/providers/${id}/timer/start`, { method: 'POST' });
    await fetchDashboard(true);
  }

  async function handleResetTimer(id: string) {
    await fetch(`/api/providers/${id}/timer/reset`, { method: 'POST' });
    await fetchDashboard(true);
  }

  async function handleUpdateManualPercent(id: string, pct: number) {
    await fetch(`/api/providers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ manualUsedPercent: pct }),
    });
    await fetchDashboard(false);
  }

  async function handleDeleteProvider(id: string) {
    await fetch(`/api/providers/${id}`, { method: 'DELETE' });
    await fetchDashboard(true);
  }

  async function handleAddProvider(payload: {
    name: string;
    type: ProviderType;
    apiKey?: string;
    timerDurationMinutes?: number;
    monthlyResetDay?: number;
  }) {
    await fetch('/api/providers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await fetchDashboard(true);
  }

  async function handleSaveSettings(updated: AppSettings) {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    if (res.ok) {
      const data = (await res.json()) as { settings: AppSettings };
      setSettings(data.settings);
    }
  }

  async function handleTestNotification() {
    const res = await fetch('/api/settings/test-notification', { method: 'POST' });
    return (await res.json()) as { telegram: boolean; discord: boolean; errors: string[] };
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-100 sm:text-lg">
                AI Usage Dashboard
              </h1>
              <p className="text-[11px] text-slate-400">
                {codexLastSyncedAt
                  ? `Last Codex sync: ${new Date(codexLastSyncedAt).toLocaleTimeString()}`
                  : 'Waiting for sync / local logs'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('dashboard')}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                tab === 'dashboard'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                tab === 'settings'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <SettingsIcon className="h-4 w-4" />
              Settings
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {tab === 'dashboard' ? (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-slate-400">
                {providers.length} Active Provider{providers.length === 1 ? '' : 's'}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => fetchDashboard(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh
                </button>
                <button
                  onClick={() => setAddOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Provider
                </button>
              </div>
            </div>

            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-56 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {providers.map((p) => (
                  <ProviderCard
                    key={p.id}
                    provider={p}
                    nowMs={nowMs}
                    onStartTimer={handleStartTimer}
                    onResetTimer={handleResetTimer}
                    onUpdateManualPercent={handleUpdateManualPercent}
                    onDelete={handleDeleteProvider}
                  />
                ))}
              </div>
            )}
          </>
        ) : settings ? (
          <SettingsPanel
            settings={settings}
            onSave={handleSaveSettings}
            onTestNotification={handleTestNotification}
          />
        ) : (
          <div className="text-sm text-slate-400">Loading settings...</div>
        )}
      </main>

      <AddProviderModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={handleAddProvider}
      />
    </div>
  );
}
