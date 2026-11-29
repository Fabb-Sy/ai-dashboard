import { Clock, Play, RotateCcw, Trash2, AlertTriangle, CheckCircle2, Cpu } from 'lucide-react';
import type { ProviderStatus } from '../types';

interface Props {
  provider: ProviderStatus;
  nowMs: number;
  onStartTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onUpdateManualPercent: (id: string, pct: number) => void;
  onDelete: (id: string) => void;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = targetMs - nowMs;
  if (diff <= 0) return 'Reset ready';
  const totalSec = Math.floor(diff / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

function barColor(pct: number | null): string {
  if (pct === null) return 'bg-slate-600';
  if (pct >= 90) return 'bg-rose-500';
  if (pct >= 75) return 'bg-amber-500';
  return 'bg-emerald-500';
}

function statusBadge(status: ProviderStatus['status']) {
  switch (status) {
    case 'critical':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-400">
          <AlertTriangle className="h-3 w-3" /> Critical
        </span>
      );
    case 'warning':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-400">
          <AlertTriangle className="h-3 w-3" /> High
        </span>
      );
    case 'ok':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
          <CheckCircle2 className="h-3 w-3" /> Active
        </span>
      );
    case 'error':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-400">
          Error
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-400">
          Idle
        </span>
      );
  }
}

export function ProviderCard({
  provider,
  nowMs,
  onStartTimer,
  onResetTimer,
  onUpdateManualPercent,
  onDelete,
}: Props) {
  const supportsTimer = provider.type === 'gemini' || provider.type === 'custom';
  const supportsManualSlider = provider.type === 'copilot' || provider.type === 'custom';

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 shadow-lg transition hover:border-slate-700">
      <div>
        <div className="mb-4 flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-indigo-400" />
              <h3 className="text-base font-semibold text-slate-100">{provider.name}</h3>
            </div>
            {provider.planType && (
              <p className="mt-0.5 text-xs text-slate-400">{provider.planType}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {statusBadge(provider.status)}
            <button
              onClick={() => onDelete(provider.id)}
              title="Remove provider"
              className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-800 hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {provider.error && (
          <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {provider.error}
          </div>
        )}

        <div className="space-y-4">
          {provider.windows.map((win) => (
            <div key={win.key} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">{win.label}</span>
                <span className="font-mono text-slate-200">
                  {win.usedPercent !== null ? `${win.usedPercent}%` : '—'}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${barColor(win.usedPercent)}`}
                  style={{ width: `${Math.min(100, Math.max(0, win.usedPercent ?? 0))}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="truncate">{win.detailText || 'Tracking active'}</span>
                {win.resetsAt && (
                  <span className="ml-2 inline-flex shrink-0 items-center gap-1 font-mono text-indigo-300">
                    <Clock className="h-3 w-3" />
                    {formatCountdown(win.resetsAt, nowMs)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {provider.tokens && (
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5 text-center">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Input</div>
              <div className="font-mono text-xs font-semibold text-slate-200">
                {provider.tokens.input.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Output</div>
              <div className="font-mono text-xs font-semibold text-slate-200">
                {provider.tokens.output.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Total</div>
              <div className="font-mono text-xs font-semibold text-indigo-300">
                {provider.tokens.total.toLocaleString()}
              </div>
            </div>
          </div>
        )}
      </div>

      {(supportsTimer || supportsManualSlider) && (
        <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-3">
          {supportsTimer && (
            <div className="flex gap-2">
              <button
                onClick={() => onStartTimer(provider.id)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600/90 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
              >
                <Play className="h-3.5 w-3.5" /> Start Timer
              </button>
              <button
                onClick={() => onResetTimer(provider.id)}
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>
          )}

          {supportsManualSlider && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="shrink-0">Manual %:</span>
              <input
                type="range"
                min={0}
                max={100}
                value={provider.windows[0]?.usedPercent ?? 0}
                onChange={(e) => onUpdateManualPercent(provider.id, Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-indigo-500"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
