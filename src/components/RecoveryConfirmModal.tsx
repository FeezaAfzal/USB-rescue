import { AlertTriangle, Download, ShieldCheck, X } from 'lucide-react';
import { RecoveredFileEntry } from '../types/recovery';
import { formatBytes } from '../utils/formatters';

interface RecoveryConfirmModalProps {
  files: RecoveredFileEntry[];
  sourceName: string;
  isExporting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function RecoveryConfirmModal({
  files,
  sourceName,
  isExporting,
  onConfirm,
  onCancel,
}: RecoveryConfirmModalProps) {
  const totalBytes = files.reduce(
    (sum, f) => sum + (f.size ?? f.estimatedSize ?? Math.max(0, f.sliceEndOffset - f.startOffset)),
    0
  );
  const partialCount = files.filter((f) => f.status === 'detected_only').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-confirm-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-700/70 bg-[#0C1424] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h2 id="recovery-confirm-title" className="text-base font-semibold text-slate-100">
              Confirm Safe File Recovery
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isExporting}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50"
            aria-label="Close confirmation modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5 text-sm">
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-800 bg-[#060B14] p-4">
            <div>
              <div className="text-xs text-slate-400">Selected Files</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                {files.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Total Export Size</div>
              <div className="mt-1 font-mono text-lg font-semibold text-cyan-300 tabular-nums">
                {formatBytes(totalBytes)}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <div>
                <p className="font-semibold text-amber-100">
                  Save to a separate drive — never the original USB device
                </p>
                <p className="mt-1 text-amber-200/90">
                  Writing recovered files back to the source USB drive overwrites unallocated
                  clusters and can permanently destroy other recoverable data. Source image{' '}
                  <span className="font-mono text-amber-100">{sourceName}</span> will not be
                  modified.
                </p>
              </div>
            </div>
          </div>

          {partialCount > 0 && (
            <p className="text-xs text-slate-400">
              Note: {partialCount} selected item(s) have incomplete file trailers (Detected Only)
              and may only open partially in external viewers.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-800 px-6 py-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={isExporting}
            className="rounded-lg border border-slate-700 bg-transparent px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {isExporting ? 'Preparing Download...' : `Export ${files.length} File${files.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </div>
  );
}
