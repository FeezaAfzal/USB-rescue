import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Search,
  Trash2,
} from 'lucide-react';
import { AppPage, HistoryRecord } from '../types/recovery';
import { formatBytes, formatDuration, formatTimestamp } from '../utils/formatters';

interface HistoryPageProps {
  history: HistoryRecord[];
  onDeleteRecord: (id: string) => void;
  onClearHistory: () => void;
  onNavigate: (page: AppPage) => void;
}

export function HistoryPage({
  history,
  onDeleteRecord,
  onClearHistory,
  onNavigate,
}: HistoryPageProps) {
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.imageName.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q) ||
        item.scanMode.toLowerCase().includes(q)
    );
  }, [history, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Recovery History</h1>
          <p className="mt-1 text-sm text-slate-400">
            Local audit log of previous scans. Stored exclusively in your browser — never uploaded.
          </p>
        </div>

        {history.length > 0 && (
          <div className="flex items-center gap-3">
            {confirmClear ? (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs">
                <span className="text-rose-200">Clear all local history?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="font-semibold text-rose-300 hover:text-white"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0C1424] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/40 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear History
              </button>
            )}
          </div>
        )}
      </div>

      {history.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-12 text-center">
          <Clock className="mx-auto h-10 w-10 text-slate-600" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-semibold text-white">No Scan History Yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Completed, cancelled, or errored scans are automatically logged here locally for your
            reference without leaving your device.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('start-recovery')}
            className="mt-6 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
          >
            Start Your First Scan
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-4">
            <div className="relative w-full max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by image name or status..."
                className="w-full rounded-lg border border-slate-700 bg-[#0C1424] py-2 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <span className="text-xs text-slate-400 tabular-nums shrink-0">
              {filtered.length} record{filtered.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0C1424]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#080F1D] text-slate-400">
                    <th className="px-5 py-3 font-medium">Scan Date</th>
                    <th className="px-4 py-3 font-medium">Scanned Source</th>
                    <th className="px-4 py-3 font-medium">Mode</th>
                    <th className="px-4 py-3 font-medium text-right">Volume</th>
                    <th className="px-4 py-3 font-medium text-right">Detected</th>
                    <th className="px-4 py-3 font-medium text-right">Reconstructed</th>
                    <th className="px-4 py-3 font-medium text-right">Duration</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filtered.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3 text-slate-300 tabular-nums whitespace-nowrap">
                        {formatTimestamp(rec.timestamp)}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-100 max-w-[220px] truncate">
                        {rec.imageName}
                      </td>
                      <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                        {rec.scanMode === 'disk-image' ? 'Disk Image' : 'Accessible Files'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {formatBytes(rec.imageSize)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-200 tabular-nums">
                        {rec.detectedCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-cyan-300 tabular-nums">
                        {rec.reconstructedCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDuration(rec.durationMs)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${
                            rec.status === 'Completed'
                              ? 'text-emerald-400'
                              : rec.status === 'Cancelled'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {rec.status === 'Completed' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {rec.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          className="rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-rose-400"
                          aria-label={`Delete history record for ${rec.imageName}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
