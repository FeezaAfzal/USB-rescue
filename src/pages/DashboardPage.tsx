import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FolderSearch,
  HardDrive,
  Shield,
  Usb,
} from 'lucide-react';
import { UsbRescueLogo } from '../components/Layout';
import { FileTypeIcon } from '../components/FileTypeIcon';
import { AppPage, HistoryRecord, ScanMode } from '../types/recovery';
import { RecoveryStatsSummary } from '../services/storageService';
import {
  formatBytes,
  formatDuration,
  formatTimestamp,
  SUPPORTED_SIGNATURES,
} from '../utils/formatters';

interface DashboardPageProps {
  stats: RecoveryStatsSummary;
  history: HistoryRecord[];
  latestResultsCount: number;
  onStartMode: (mode: ScanMode) => void;
  onNavigate: (page: AppPage) => void;
}

export function DashboardPage({
  stats,
  history,
  latestResultsCount,
  onStartMode,
  onNavigate,
}: DashboardPageProps) {
  const recentHistory = history.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Welcome & Primary Actions */}
      <section className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="flex items-center gap-3">
              <UsbRescueLogo className="h-9 w-9 shrink-0" />
              <h1
                className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                USB Rescue AI
              </h1>
            </div>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Inspect raw disk images and accessible storage media locally inside your browser.
              Identify file signatures, validate boundaries, preview recoverable items, and export
              reconstructed files without modifying your original USB drive.
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Shield className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                100% Local Processing
              </span>
              <span aria-hidden="true">·</span>
              <span>Non-Destructive Read-Only Engine</span>
              <span aria-hidden="true">·</span>
              <span>Zero Cloud Uploads</span>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row shrink-0">
            <button
              type="button"
              onClick={() => onStartMode('disk-image')}
              className="inline-flex items-center justify-center gap-2.5 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <HardDrive className="h-4 w-4" aria-hidden="true" />
              Select Disk Image
            </button>
            <button
              type="button"
              onClick={() => onStartMode('accessible-files')}
              className="inline-flex items-center justify-center gap-2.5 rounded-lg border border-slate-700 bg-[#080F1D] px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:border-cyan-500/50 hover:bg-slate-800/80 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <Usb className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Scan USB Drive
            </button>
          </div>
        </div>
      </section>

      {/* Recovery Statistics (100% real local history metrics) */}
      <section aria-labelledby="stats-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="stats-heading" className="text-base font-semibold text-slate-100">
            Recovery Statistics
          </h2>
          {latestResultsCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('scan-results')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Open active session ({latestResultsCount} items)
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5">
            <div className="text-xs font-medium text-slate-400">Images &amp; Batches Scanned</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {stats.totalScans}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.completedScans} completed locally
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5">
            <div className="text-xs font-medium text-slate-400">Detected Signatures</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
              {stats.totalDetectedFiles}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Headers matched across scans
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5">
            <div className="text-xs font-medium text-slate-400">Reconstructed Files</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
              {stats.totalReconstructedFiles}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Verified boundary &amp; exportable
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5">
            <div className="text-xs font-medium text-slate-400">Total Volume Inspected</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
              {formatBytes(stats.totalVolumeScannedBytes)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Processed in browser worker
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Operational Overview: Supported Formats + Recent Scanning Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Supported File Formats */}
        <section
          aria-labelledby="formats-heading"
          className="rounded-xl border border-slate-800 bg-[#0C1424] lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
            <div>
              <h2 id="formats-heading" className="text-base font-semibold text-slate-100">
                Supported File Signatures
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Binary header detection and boundary carving rules active in the local engine
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
            >
              Configure
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/80 text-slate-400">
                  <th className="px-6 py-3 font-medium">Format</th>
                  <th className="px-4 py-3 font-medium">Magic Header</th>
                  <th className="px-4 py-3 font-medium">Carving Method</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {SUPPORTED_SIGNATURES.map((sig) => (
                  <tr key={sig.type} className="hover:bg-slate-800/30">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2.5">
                        <FileTypeIcon type={sig.type} className="h-4 w-4 shrink-0" />
                        <div>
                          <div className="font-medium text-slate-100">{sig.type}</div>
                          <div className="text-[11px] text-slate-500">
                            {sig.extensions.join(', ')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-cyan-300 whitespace-nowrap">
                      {sig.headerHex}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{sig.carvingMethod}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Scanning Activity / Recovery History */}
        <section
          aria-labelledby="recent-heading"
          className="flex flex-col rounded-xl border border-slate-800 bg-[#0C1424] lg:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
            <div>
              <h2 id="recent-heading" className="text-base font-semibold text-slate-100">
                Recent Scanning Activity
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Stored locally in browser storage
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
            >
              View All
            </button>
          </div>

          <div className="flex-1 p-6">
            {recentHistory.length === 0 ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
                <FolderSearch className="h-9 w-9 text-slate-600" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-slate-300">
                  No scans recorded yet
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                  Select a raw disk image (.img, .dd, .raw) or accessible USB files to run your
                  first local signature recovery scan.
                </p>
                <button
                  type="button"
                  onClick={() => onStartMode('disk-image')}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white"
                >
                  Start First Scan
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/70">
                {recentHistory.map((item) => (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-100">
                          {item.imageName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                          {formatTimestamp(item.timestamp)} · {formatBytes(item.imageSize)} ·{' '}
                          {formatDuration(item.durationMs)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                          item.status === 'Completed'
                            ? 'text-emerald-400'
                            : item.status === 'Cancelled'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {item.status === 'Completed' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {item.status}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-400 tabular-nums">
                      <span>Detected: {item.detectedCount}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-cyan-300">
                        Reconstructed: {item.reconstructedCount}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Browser Architecture & USB Safety Notice */}
      <section className="rounded-xl border border-slate-800 bg-[#080F1D] px-6 py-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-200">
              Physical USB Access &amp; Non-Destructive Recovery Guidance
            </h2>
            <p className="text-xs leading-relaxed text-slate-400 max-w-3xl">
              Web browsers run inside a security sandbox and cannot directly read raw physical USB
              sectors. For sector-level recovery of deleted or formatted partitions, capture a raw
              disk image (.img, .dd, .raw) first and scan it here. Never save recovered files back
              onto the affected USB drive.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('about')}
            className="shrink-0 text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
          >
            Read Technical Guide
          </button>
        </div>
      </section>
    </div>
  );
}
