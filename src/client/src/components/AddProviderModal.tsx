import { X } from 'lucide-react';
import { useState } from 'react';
import type { ProviderType } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onAdd: (payload: {
    name: string;
    type: ProviderType;
    apiKey?: string;
    timerDurationMinutes?: number;
    monthlyResetDay?: number;
  }) => Promise<void>;
}

const PRESETS: Array<{ label: string; type: ProviderType; defaultName: string; hours?: number }> = [
  { label: 'OpenRouter (API Key)', type: 'openrouter', defaultName: 'OpenRouter' },
  { label: 'GitHub Copilot (Monthly)', type: 'copilot', defaultName: 'GitHub Copilot' },
  { label: 'Gemini / AGY (5h + Daily)', type: 'gemini', defaultName: 'Gemini Pro', hours: 5 },
  { label: 'OpenAI Codex (Sync)', type: 'codex', defaultName: 'OpenAI Codex' },
  { label: 'Custom (Claude, Cursor, DeepSeek, etc.)', type: 'custom', defaultName: 'Claude Pro', hours: 5 },
];

export function AddProviderModal({ open, onClose, onAdd }: Props) {
  const [type, setType] = useState<ProviderType>('openrouter');
  const [name, setName] = useState('OpenRouter');
  const [apiKey, setApiKey] = useState('');
  const [hours, setHours] = useState(5);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  function handlePresetChange(newType: ProviderType) {
    setType(newType);
    const preset = PRESETS.find((p) => p.type === newType);
    if (preset) {
      setName(preset.defaultName);
      if (preset.hours) setHours(preset.hours);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onAdd({
        name: name.trim(),
        type,
        apiKey: type === 'openrouter' ? apiKey.trim() : undefined,
        timerDurationMinutes: type === 'gemini' || type === 'custom' ? hours * 60 : undefined,
        monthlyResetDay: type === 'copilot' ? 1 : undefined,
      });
      setApiKey('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-100">Add AI Provider</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Provider Type</label>
            <select
              value={type}
              onChange={(e) => handlePresetChange(e.target.value as ProviderType)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {PRESETS.map((p) => (
                <option key={p.type} value={p.type}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {type === 'openrouter' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                OpenRouter API Key
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-or-v1-..."
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {(type === 'gemini' || type === 'custom') && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Reset Window (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={720}
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Adding...' : 'Add Provider'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
