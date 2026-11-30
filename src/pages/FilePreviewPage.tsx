import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  ShieldCheck,
} from 'lucide-react';
import { FileTypeIcon } from '../components/FileTypeIcon';
import { AppPage, RecoveredFileEntry } from '../types/recovery';
import { formatBytes, formatHexOffset } from '../utils/formatters';
import { inspectZipBuffer, ZipEntryInfo } from '../utils/zipInspector';

interface FilePreviewPageProps {
  entry: RecoveredFileEntry | null;
  allResults: RecoveredFileEntry[];
  sourceFiles: File[];
  onSelectEntry: (entry: RecoveredFileEntry) => void;
  onRequestRecover: (entries: RecoveredFileEntry[]) => void;
  onNavigate: (page: AppPage) => void;
}

export function FilePreviewPage({
  entry,
  allResults,
  sourceFiles,
  onSelectEntry,
  onRequestRecover,
  onNavigate,
}: FilePreviewPageProps) {
  const [loading, setLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [zipEntries, setZipEntries] = useState<ZipEntryInfo[] | null>(null);
  const [hexHeader, setHexHeader] = useState<string>('');
  const [imageDimensions, setImageDimensions] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;

    setPreviewError(null);
    setObjectUrl(null);
    setTextContent(null);
    setZipEntries(null);
    setHexHeader('');
    setImageDimensions(null);

    if (!entry) return;

    const sourceFile = sourceFiles[entry.sourceFileIndex];
    if (!sourceFile) {
      setPreviewError('Source disk image handle is no longer loaded in this session.');
      return;
    }

    const loadPreview = async () => {
      setLoading(true);
      try {
        const slicedBlob = sourceFile.slice(
          entry.startOffset,
          entry.sliceEndOffset,
          entry.mimeType
        );
        const headBuf = new Uint8Array(
          await sourceFile
            .slice(entry.startOffset, Math.min(entry.sliceEndOffset, entry.startOffset + 64))
            .arrayBuffer()
        );
        if (cancelled) return;

        const hex = Array.from(headBuf.slice(0, 32))
          .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
          .join(' ');
        setHexHeader(hex);

        if (!entry.previewAvailable) {
          setLoading(false);
          return;
        }

        const sliceLen = Math.max(0, entry.sliceEndOffset - entry.startOffset);

        if (entry.type === 'JPG' || entry.type === 'PNG' || entry.type === 'PDF') {
          activeUrl = URL.createObjectURL(slicedBlob);
          setObjectUrl(activeUrl);
        } else if (entry.type === 'TXT') {
          const maxTextBytes = Math.min(sliceLen, 65536);
          const buf = await sourceFile
            .slice(entry.startOffset, entry.startOffset + maxTextBytes)
            .arrayBuffer();
          if (cancelled) return;
          const decoded = new TextDecoder('utf-8', { fatal: false }).decode(buf);
          setTextContent(
            sliceLen > 65536
              ? `${decoded}\n\n[Preview truncated at 64 KB — full ${formatBytes(
                  sliceLen
                )} candidate slice will be exported on recovery]`
              : decoded
          );
        } else if (entry.type === 'ZIP' || entry.type === 'DOCX') {
          const maxInspect = Math.min(sliceLen, 15 * 1024 * 1024);
          const buf = await sourceFile
            .slice(entry.startOffset, entry.startOffset + maxInspect)
            .arrayBuffer();
          if (cancelled) return;
          const info = inspectZipBuffer(buf);
          setZipEntries(info.entries);
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err instanceof Error ? err.message : 'Unable to slice bytes for preview.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadPreview();

    return () => {
      cancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [entry, sourceFiles]);

  if (!entry) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-12 text-center">
        <Eye className="mx-auto h-10 w-10 text-slate-600" aria-hidden="true" />
        <h1 className="mt-4 font-display text-xl font-semibold text-white">
          No File Selected for Preview
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          {allResults.length > 0
            ? 'Choose a detected file from Scan Results to inspect its metadata and read-only preview.'
            : 'Scan a disk image or accessible USB files first, then select any item to preview it locally.'}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          {allResults.length > 0 ? (
            <button
              type="button"
              onClick={() => onNavigate('scan-results')}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
            >
              Browse Scan Results ({allResults.length})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('start-recovery')}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
            >
              Start Recovery
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('scan-results')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0C1424] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Results
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-mono text-lg font-semibold text-white">{entry.name}</h1>
            <p className="text-xs text-slate-400 tabular-nums">
              {entry.type} ·{' '}
              {entry.size !== null
                ? formatBytes(entry.size)
                : entry.estimatedSize !== null
                ? `~${formatBytes(entry.estimatedSize)} candidate`
                : 'Size unknown'}{' '}
              · Offset {formatHexOffset(entry.startOffset)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {allResults.length > 1 && (
            <select
              aria-label="Switch preview file"
              value={entry.id}
              onChange={(e) => {
                const next = allResults.find((r) => r.id === e.target.value);
                if (next) onSelectEntry(next);
              }}
              className="max-w-[200px] rounded-lg border border-slate-700 bg-[#0C1424] px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              {allResults.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => onRequestRecover([entry])}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Recover File
          </button>
        </div>
      </div>

      {/* Main Split: Preview Canvas + Metadata Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Preview Pane */}
        <section className="flex flex-col rounded-xl border border-slate-800 bg-[#0C1424] lg:col-span-8 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <FileTypeIcon type={entry.type} className="h-4 w-4" />
              <span>Read-Only File Preview</span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              Inspected safely in memory · Never executed
            </span>
          </div>

          <div className="flex min-h-[380px] flex-1 items-center justify-center bg-[#060B14] p-6">
            {loading ? (
              <div className="text-xs text-slate-400">Reading byte range from local file...</div>
            ) : previewError ? (
              <div className="max-w-md text-center text-xs text-rose-300">{previewError}</div>
            ) : !entry.previewAvailable ? (
              <div className="max-w-md space-y-2 text-center">
                <AlertCircle className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-200">
                  Visual Preview Unavailable (Incomplete Trailer)
                </p>
                <p className="text-xs leading-relaxed text-slate-400">{entry.statusReason}</p>
              </div>
            ) : (entry.type === 'JPG' || entry.type === 'PNG') && objectUrl ? (
              <div className="flex flex-col items-center gap-3">
                <img
                  src={objectUrl}
                  alt={`Preview of ${entry.name}`}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setImageDimensions({ w: img.naturalWidth, h: img.naturalHeight });
                  }}
                  className="max-h-[460px] max-w-full rounded-lg border border-slate-800 object-contain"
                />
                {imageDimensions && (
                  <p className="font-mono text-xs text-slate-400 tabular-nums">
                    Dimensions: {imageDimensions.w} × {imageDimensions.h} px
                  </p>
                )}
              </div>
            ) : entry.type === 'TXT' && textContent !== null ? (
              <pre className="max-h-[460px] w-full overflow-auto rounded-lg border border-slate-800 bg-[#080F1D] p-4 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
                {textContent}
              </pre>
            ) : entry.type === 'PDF' && objectUrl ? (
              <div className="flex h-[480px] w-full flex-col gap-3">
                <iframe
                  src={objectUrl}
                  title={`PDF preview of ${entry.name}`}
                  className="h-full w-full rounded-lg border border-slate-800 bg-white"
                />
                <p className="text-center text-[11px] text-slate-500">
                  If your browser blocks inline PDF rendering, use Recover File above to save and
                  open locally.
                </p>
              </div>
            ) : (entry.type === 'ZIP' || entry.type === 'DOCX') && zipEntries ? (
              <div className="w-full self-start space-y-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <FileArchive className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  <span>
                    Container Contents ({zipEntries.length} entry
                    {zipEntries.length === 1 ? '' : 'ies'} inspected read-only)
                  </span>
                </div>
                <div className="max-h-[380px] overflow-auto rounded-lg border border-slate-800 bg-[#080F1D]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="px-4 py-2.5 font-medium">Internal Path</th>
                        <th className="px-4 py-2.5 font-medium text-right">Uncompressed</th>
                        <th className="px-4 py-2.5 font-medium text-right">Compressed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {zipEntries.map((ze, idx) => (
                        <tr key={`${ze.filename}-${idx}`}>
                          <td className="px-4 py-2 font-mono text-slate-200 break-all">
                            {ze.filename}
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                            {formatBytes(ze.uncompressedSize)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                            {formatBytes(ze.compressedSize)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* Metadata Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-100">Forensic Metadata</h2>

            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-slate-400">Validation &amp; Confidence</dt>
                <dd className="mt-1 flex items-center justify-between gap-2">
                  {entry.status === 'reconstructed' ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {entry.validationStatus}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 font-medium text-amber-400">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {entry.validationStatus}
                    </span>
                  )}
                  <span className="font-mono text-slate-300">{entry.confidence}</span>
                </dd>
              </div>

              <div>
                <dt className="text-slate-400">Validation Notes</dt>
                <dd className="mt-1 leading-relaxed text-slate-200">{entry.statusReason}</dd>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <dt className="text-slate-400">File Type</dt>
                  <dd className="mt-0.5 font-mono text-slate-100">{entry.type}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Estimated Size</dt>
                  <dd className="mt-0.5 font-mono text-slate-100 tabular-nums">
                    {entry.size !== null
                      ? formatBytes(entry.size)
                      : entry.estimatedSize !== null
                      ? `~${formatBytes(entry.estimatedSize)} (Candidate)`
                      : 'Unknown'}
                  </dd>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-slate-400">Start Offset</dt>
                  <dd className="mt-0.5 font-mono text-cyan-300 tabular-nums">
                    {formatHexOffset(entry.startOffset)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">End Offset</dt>
                  <dd className="mt-0.5 font-mono text-cyan-300 tabular-nums">
                    {entry.endOffset !== null ? formatHexOffset(entry.endOffset) : 'Unknown'}
                  </dd>
                </div>
              </div>

              <div>
                <dt className="text-slate-400">Matched Signature</dt>
                <dd className="mt-0.5 font-mono text-slate-200">{entry.signatureHex}</dd>
              </div>

              <div>
                <dt className="text-slate-400">Source Media</dt>
                <dd className="mt-0.5 truncate font-mono text-slate-300">
                  {entry.sourceFileName}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#080F1D] p-5 space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">Leading Header Bytes (Hex)</h3>
            <p className="break-all font-mono text-[11px] leading-relaxed text-cyan-300/90">
              {hexHeader || 'Reading...'}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
