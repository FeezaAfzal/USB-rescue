import { HistoryRecord, ScanSettings } from '../types/recovery';

const SETTINGS_KEY = 'usb_rescue_ai_settings_v1';
const HISTORY_KEY = 'usb_rescue_ai_history_v1';

export const DEFAULT_SCAN_SETTINGS: ScanSettings = {
  enabledTypes: {
    JPG: true,
    PNG: true,
    PDF: true,
    TXT: true,
    ZIP: true,
    DOCX: true,
  },
  chunkSizeMB: 4,
  maxCarveSizeMB: 25,
  sectorAlignedOnly: false,
  minTextLengthBytes: 128,
  confirmBeforeRecovery: true,
};

export function loadScanSettings(): ScanSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SCAN_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ScanSettings>;
    return {
      ...DEFAULT_SCAN_SETTINGS,
      ...parsed,
      enabledTypes: {
        ...DEFAULT_SCAN_SETTINGS.enabledTypes,
        ...(parsed.enabledTypes || {}),
      },
    };
  } catch {
    return DEFAULT_SCAN_SETTINGS;
  }
}

export function saveScanSettings(settings: ScanSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function resetScanSettings(): ScanSettings {
  saveScanSettings(DEFAULT_SCAN_SETTINGS);
  return DEFAULT_SCAN_SETTINGS;
}

export function loadRecoveryHistory(): HistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addRecoveryHistoryRecord(record: HistoryRecord): HistoryRecord[] {
  const existing = loadRecoveryHistory();
  const updated = [record, ...existing].slice(0, 100);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota failures
  }
  return updated;
}

export function deleteRecoveryHistoryRecord(id: string): HistoryRecord[] {
  const updated = loadRecoveryHistory().filter((item) => item.id !== id);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function clearRecoveryHistory(): HistoryRecord[] {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
  return [];
}

export interface RecoveryStatsSummary {
  totalScans: number;
  completedScans: number;
  totalDetectedFiles: number;
  totalReconstructedFiles: number;
  totalVolumeScannedBytes: number;
}

export function computeRecoveryStats(history: HistoryRecord[]): RecoveryStatsSummary {
  return history.reduce<RecoveryStatsSummary>(
    (acc, item) => {
      acc.totalScans += 1;
      if (item.status === 'Completed') acc.completedScans += 1;
      acc.totalDetectedFiles += item.detectedCount;
      acc.totalReconstructedFiles += item.reconstructedCount;
      acc.totalVolumeScannedBytes += item.imageSize;
      return acc;
    },
    {
      totalScans: 0,
      completedScans: 0,
      totalDetectedFiles: 0,
      totalReconstructedFiles: 0,
      totalVolumeScannedBytes: 0,
    }
  );
}
