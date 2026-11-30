import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { Layout } from './components/Layout';
import { RecoveryConfirmModal } from './components/RecoveryConfirmModal';
import { AboutPage } from './pages/AboutPage';
import { DashboardPage } from './pages/DashboardPage';
import { FilePreviewPage } from './pages/FilePreviewPage';
import { HistoryPage } from './pages/HistoryPage';
import { ScanResultsPage } from './pages/ScanResultsPage';
import { ScanningPage } from './pages/ScanningPage';
import { SettingsPage } from './pages/SettingsPage';
import { StartRecoveryPage } from './pages/StartRecoveryPage';
import {
  addRecoveryHistoryRecord,
  clearRecoveryHistory,
  computeRecoveryStats,
  deleteRecoveryHistoryRecord,
  loadRecoveryHistory,
  loadScanSettings,
  resetScanSettings,
  saveScanSettings,
} from './services/storageService';
import {
  AppPage,
  HistoryRecord,
  RecoverableFileType,
  RecoveredFileEntry,
  ScanMode,
  ScanProgress,
  ScanSettings,
} from './types/recovery';
import { sanitizeFilename } from './utils/formatters';

const IDLE_PROGRESS: ScanProgress = {
  status: 'idle',
  mode: 'disk-image',
  sourceName: '',
  sourceSize: 0,
  bytesScanned: 0,
  percent: 0,
  currentOffset: 0,
  speedBytesPerSec: 0,
  elapsedMs: 0,
  etaMs: null,
  detectedCount: 0,
  reconstructedCount: 0,
  countsByType: { JPG: 0, PNG: 0, PDF: 0, TXT: 0, ZIP: 0, DOCX: 0 },
};

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('dashboard');
  const [preferredStartMode, setPreferredStartMode] = useState<ScanMode>('disk-image');

  const [settings, setSettings] = useState<ScanSettings>(() => loadScanSettings());
  const [history, setHistory] = useState<HistoryRecord[]>(() => loadRecoveryHistory());

  const [sourceFiles, setSourceFiles] = useState<File[]>([]);
  const [scanProgress, setScanProgress] = useState<ScanProgress>(IDLE_PROGRESS);
  const [results, setResults] = useState<RecoveredFileEntry[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewEntry, setPreviewEntry] = useState<RecoveredFileEntry | null>(null);

  const [pendingRecoverEntries, setPendingRecoverEntries] = useState<RecoveredFileEntry[] | null>(
    null
  );
  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const pendingFindingsRef = useRef<RecoveredFileEntry[]>([]);
  const flushTimerRef = useRef<number | null>(null);

  const stats = useMemo(() => computeRecoveryStats(history), [history]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const flushFindings = useCallback(() => {
    if (pendingFindingsRef.current.length > 0) {
      const batch = pendingFindingsRef.current;
      pendingFindingsRef.current = [];
      setResults((prev) => [...prev, ...batch]);
    }
  }, []);

  const terminateWorker = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearInterval(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      terminateWorker();
    };
  }, [terminateWorker]);

  const startWorkerScan = useCallback(
    (mode: ScanMode, files: File[]) => {
      terminateWorker();
      pendingFindingsRef.current = [];
      setResults([]);
      setSelectedIds(new Set());
      setPreviewEntry(null);
      setSourceFiles(files);

      const totalSize = files.reduce((acc, f) => acc + f.size, 0);
      const sourceName =
        mode === 'disk-image' ? files[0].name : `${files.length} accessible file(s)`;

      setScanProgress({
        ...IDLE_PROGRESS,
        status: 'scanning',
        mode,
        sourceName,
        sourceSize: totalSize,
      });
      setCurrentPage('scanning');

      const worker = new Worker(new URL('./workers/scanner.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      flushTimerRef.current = window.setInterval(flushFindings, 120);

      worker.onmessage = (event: MessageEvent) => {
        const data = event.data as
          | { type: 'progress'; progress: ScanProgress }
          | { type: 'finding'; entry: RecoveredFileEntry }
          | { type: 'done'; progress: ScanProgress };

        if (data.type === 'finding') {
          pendingFindingsRef.current.push(data.entry);
        } else if (data.type === 'progress') {
          setScanProgress(data.progress);
        } else if (data.type === 'done') {
          flushFindings();
          setScanProgress(data.progress);
          terminateWorker();

          const breakdown: Partial<Record<RecoverableFileType, number>> = {};
          (Object.keys(data.progress.countsByType) as RecoverableFileType[]).forEach((k) => {
            if (data.progress.countsByType[k] > 0) {
              breakdown[k] = data.progress.countsByType[k];
            }
          });

          const statusLabel: HistoryRecord['status'] =
            data.progress.status === 'completed'
              ? 'Completed'
              : data.progress.status === 'cancelled'
              ? 'Cancelled'
              : 'Error';

          const record: HistoryRecord = {
            id: `scan-${Date.now()}`,
            timestamp: new Date().toISOString(),
            imageName: data.progress.sourceName,
            imageSize: data.progress.sourceSize,
            scanMode: data.progress.mode,
            detectedCount: data.progress.detectedCount,
            reconstructedCount: data.progress.reconstructedCount,
            durationMs: data.progress.elapsedMs,
            status: statusLabel,
            typeBreakdown: breakdown,
          };

          setHistory(addRecoveryHistoryRecord(record));
        }
      };

      worker.onerror = (err) => {
        flushFindings();
        terminateWorker();
        setScanProgress((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: err.message || 'Web Worker encountered an unexpected error.',
        }));
      };

      if (mode === 'disk-image') {
        worker.postMessage({
          action: 'scan-disk-image',
          file: files[0],
          settings,
        });
      } else {
        worker.postMessage({
          action: 'scan-accessible-files',
          files,
          settings,
        });
      }
    },
    [flushFindings, settings, terminateWorker]
  );

  const handlePauseScan = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({ action: 'pause' });
    }
  }, []);

  const handleResumeScan = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({ action: 'resume' });
    }
  }, []);

  const handleCancelScan = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({ action: 'cancel' });
    }
  }, []);

  const performExport = useCallback(
    async (entries: RecoveredFileEntry[]) => {
      if (entries.length === 0) return;
      setIsExporting(true);
      let exportedCount = 0;

      try {
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const srcFile = sourceFiles[entry.sourceFileIndex];
          if (!srcFile) continue;

          const blob = srcFile.slice(entry.startOffset, entry.sliceEndOffset, entry.mimeType);
          const url = URL.createObjectURL(blob);
          const safeName = sanitizeFilename(entry.originalName || entry.name);

          const link = document.createElement('a');
          link.href = url;
          link.download = safeName;
          link.rel = 'noopener noreferrer';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);

          window.setTimeout(() => URL.revokeObjectURL(url), 4000);
          exportedCount++;

          if (i < entries.length - 1) {
            await new Promise((resolve) => window.setTimeout(resolve, 180));
          }
        }

        showToast(
          `Exported ${exportedCount} file${exportedCount === 1 ? '' : 's'} to your downloads folder.`
        );
      } finally {
        setIsExporting(false);
        setPendingRecoverEntries(null);
      }
    },
    [showToast, sourceFiles]
  );

  const handleRequestRecover = useCallback(
    (entries: RecoveredFileEntry[]) => {
      if (entries.length === 0) return;
      if (settings.confirmBeforeRecovery) {
        setPendingRecoverEntries(entries);
      } else {
        performExport(entries);
      }
    },
    [performExport, settings.confirmBeforeRecovery]
  );

  const handleStartModeFromDashboard = (mode: ScanMode) => {
    setPreferredStartMode(mode);
    setCurrentPage('start-recovery');
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = (ids: string[]) => {
    setSelectedIds(new Set(ids));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handlePreviewFile = (entry: RecoveredFileEntry) => {
    setPreviewEntry(entry);
    setCurrentPage('file-preview');
  };

  const handleUpdateSettings = (next: ScanSettings) => {
    setSettings(next);
    saveScanSettings(next);
  };

  const handleResetSettings = () => {
    setSettings(resetScanSettings());
  };

  const handleDeleteHistory = (id: string) => {
    setHistory(deleteRecoveryHistoryRecord(id));
  };

  const handleClearHistory = () => {
    setHistory(clearRecoveryHistory());
  };

  return (
    <Layout
      currentPage={currentPage}
      onNavigate={setCurrentPage}
      isScanning={scanProgress.status === 'scanning' || scanProgress.status === 'paused'}
      resultsCount={results.length}
      hasSelectedPreview={previewEntry !== null}
    >
      {currentPage === 'dashboard' && (
        <DashboardPage
          stats={stats}
          history={history}
          latestResultsCount={results.length}
          onStartMode={handleStartModeFromDashboard}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'start-recovery' && (
        <StartRecoveryPage
          initialMode={preferredStartMode}
          settings={settings}
          onStartDiskImageScan={(file) => startWorkerScan('disk-image', [file])}
          onStartAccessibleFilesScan={(files) => startWorkerScan('accessible-files', files)}
          onOpenSettings={() => setCurrentPage('settings')}
        />
      )}

      {currentPage === 'scanning' && (
        <ScanningPage
          progress={scanProgress}
          onPauseScan={handlePauseScan}
          onResumeScan={handleResumeScan}
          onCancelScan={handleCancelScan}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'scan-results' && (
        <ScanResultsPage
          results={results}
          sourceName={scanProgress.sourceName || 'Active Session'}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onSelectAll={handleSelectAll}
          onClearSelection={handleClearSelection}
          onPreviewFile={handlePreviewFile}
          onRequestRecover={handleRequestRecover}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'file-preview' && (
        <FilePreviewPage
          entry={previewEntry}
          allResults={results}
          sourceFiles={sourceFiles}
          onSelectEntry={setPreviewEntry}
          onRequestRecover={handleRequestRecover}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'history' && (
        <HistoryPage
          history={history}
          onDeleteRecord={handleDeleteHistory}
          onClearHistory={handleClearHistory}
          onNavigate={setCurrentPage}
        />
      )}

      {currentPage === 'settings' && (
        <SettingsPage
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResetDefaults={handleResetSettings}
        />
      )}

      {currentPage === 'about' && <AboutPage onNavigate={setCurrentPage} />}

      {pendingRecoverEntries && (
        <RecoveryConfirmModal
          files={pendingRecoverEntries}
          sourceName={scanProgress.sourceName || 'Source Image'}
          isExporting={isExporting}
          onConfirm={() => performExport(pendingRecoverEntries)}
          onCancel={() => setPendingRecoverEntries(null)}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-3 rounded-lg border border-emerald-500/40 bg-[#0C1424] px-4 py-3 text-xs font-medium text-emerald-200 shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="ml-1 text-slate-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </Layout>
  );
}
