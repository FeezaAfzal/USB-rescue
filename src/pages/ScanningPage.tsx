import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  HardDrive,
  OctagonX,
  Pause,
  Play,
} from 'lucide-react';
import { AppPage, RecoverableFileType, ScanProgress } from '../types/recovery';
import { formatBytes, formatDuration, formatHexOffset } from '../utils/formatters';

interface ScanningPageProps {
  progress: ScanProgress;
  onPauseScan: () => void;
  onResumeScan: () => void;
  onCancelScan: () => void;
  onNavigate: (page: AppPage) => void;
}

const TYPE_ORDER: RecoverableFileType[] = ['JPG', 'PNG', 'PDF', 'DOCX', 'ZIP', 'TXT'];

export function ScanningPage({
  progress,
  onPauseScan,
  onResumeScan,
  onCancelScan,
  onNavigate,
}: ScanningPageProps) {
  if (progress.status === 'idle') {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-12 text-center">
        <Activity className="mx-auto h-10 w-10 text-slate-600" aria-hidden="true" />
        <h1 className="mt-4 font-display text-xl font-semibold text-white">
          No Scan Currently Running
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Select a raw disk image (.img, .dd, .raw) or accessible USB files to start the local Web
          Worker scanning engine.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('start-recovery')}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500"
        >
          Go to Start Recovery
        </button>
      </div>
    );
  }

  const isRunning = progress.status === 'scanning';
  const isPaused = progress.status === 'paused';
  const isDone = progress.status === 'completed';
  const isCancelled = progress.status === 'cancelled';
  const isError = progress.status === 'error';

  const statusLabel = isRunning
    ? 'Scanning'
    : isPaused
    ? 'Paused'
    : isDone
    ? 'Completed'
    : isCancelled
    ? 'Cancelled'
    : 'Error';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            {isRunning
              ? 'Scanning Storage Image'
              : isPaused
              ? 'Scan Paused'
              : isDone
              ? 'Scan Completed'
              : isCancelled
              ? 'Scan Cancelled'
              : 'Scan Interrupted'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Target: <span className="font-mono text-slate-200">{progress.sourceName}</span>
            <span className="mx-2 text-slate-600">·</span>
            <span className="tabular-nums">Total: {formatBytes(progress.sourceSize)}</span>
            <span className="mx-2 text-slate-600">·</span>
            <span>Status: {statusLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isRunning && (
            <button
              type="button"
              onClick={onPauseScan}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0C1424] px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white"
            >
              <Pause className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Pause
            </button>
          )}
          {isPaused && (
            <button
              type="button"
              onClick={onResumeScan}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-cyan-500"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Resume
            </button>
          )}
          {isRunning || isPaused ? (
            <button
              type="button"
              onClick={onCancelScan}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
            >
              <OctagonX className="h-4 w-4" aria-hidden="true" />
              Cancel Scan
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('scan-results')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
            >
              Inspect Results ({progress.detectedCount})
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {isError && progress.errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <div>{progress.errorMessage}</div>
        </div>
      )}

      {/* Progress Panel */}
      <section className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {isRunning ? (
              <HardDrive className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            ) : isPaused ? (
              <Pause className="h-5 w-5 text-amber-400" aria-hidden="true" />
            ) : isDone ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-400" aria-hidden="true" />
            )}
            <span className="text-sm font-medium text-slate-100">
              {progress.mode === 'disk-image'
                ? 'Raw Binary Signature & Boundary Carving'
                : 'Accessible File Header Inspection'}
            </span>
          </div>
          <span className="font-mono text-lg font-semibold text-cyan-300 tabular-nums">
            {progress.percent.toFixed(1)}%
          </span>
        </div>

        {/* Clean Progress Track */}
        <div
          className="relative h-3 w-full overflow-hidden rounded-full bg-slate-900 border border-slate-800"
          role="progressbar"
          aria-valuenow={Math.round(progress.percent)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-150 ${
              isPaused ? 'bg-amber-500' : 'bg-blue-600'
            }`}
            style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
          />
          {isRunning && (
            <div className="animate-scan-beam pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-cyan-300/40 to-transparent" />
          )}
        </div>

        {/* Telemetry Row */}
        <div className="grid grid-cols-2 gap-4 pt-1 sm:grid-cols-5">
          <div className="rounded-lg border border-slate-800/80 bg-[#060B14] p-3.5">
            <div className="text-xs text-slate-400">Processed / Total</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {formatBytes(progress.bytesScanned)} / {formatBytes(progress.sourceSize)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#060B14] p-3.5">
            <div className="text-xs text-slate-400">Current Offset</div>
            <div className="mt-1 font-mono text-sm font-semibold text-cyan-300 tabular-nums">
              {formatHexOffset(progress.currentOffset)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#060B14] p-3.5">
            <div className="text-xs text-slate-400">Throughput</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {progress.elapsedMs >= 50 ? `${formatBytes(progress.speedBytesPerSec)}/s` : 'Measuring...'}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#060B14] p-3.5">
            <div className="text-xs text-slate-400">Elapsed Time</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {formatDuration(progress.elapsedMs)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#060B14] p-3.5">
            <div className="text-xs text-slate-400">Est. Remaining</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {isDone
                ? '0s'
                : progress.etaMs !== null
                ? formatDuration(progress.etaMs)
                : isRunning || isPaused
                ? 'Measuring...'
                : '—'}
            </div>
          </div>
        </div>
      </section>

      {/* Live Detection vs Reconstruction Breakdown */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-100">Detection vs. Reconstruction</h2>
          <p className="mt-1 text-xs text-slate-400">
            Detected signatures represent validated file headers; reconstructed files have verified
            end boundaries and can be previewed or exported intact.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-800 bg-[#060B14] p-4">
              <div className="text-xs text-slate-400">Total Detected</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                {progress.detectedCount}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#060B14] p-4">
              <div className="text-xs text-slate-400">Reconstructed</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
                {progress.reconstructedCount}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 lg:col-span-7">
          <h2 className="text-sm font-semibold text-slate-100">Detected Signatures by Type</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {TYPE_ORDER.map((type) => (
              <div
                key={type}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#060B14] px-4 py-3"
              >
                <span className="font-mono text-xs font-medium text-slate-300">{type}</span>
                <span className="font-mono text-base font-semibold text-cyan-300 tabular-nums">
                  {progress.countsByType[type] ?? 0}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
