export type AppPage =
  | 'dashboard'
  | 'start-recovery'
  | 'scanning'
  | 'scan-results'
  | 'file-preview'
  | 'history'
  | 'settings'
  | 'about';

export type RecoverableFileType = 'JPG' | 'PNG' | 'PDF' | 'TXT' | 'ZIP' | 'DOCX';

export type FileCategory = 'images' | 'documents' | 'archives' | 'other';

export type RecoveryStatus = 'reconstructed' | 'detected_only';

export type ValidationStatus =
  | 'Valid Structure'
  | 'Incomplete / Truncated'
  | 'Text Candidate'
  | 'Invalid';

export type RecoveryConfidence = 'High' | 'Medium' | 'Low' | 'Candidate';

export type ScanMode = 'disk-image' | 'accessible-files';

export interface BinarySource {
  name: string;
  size: number;
  slice(start: number, end: number): Promise<ArrayBuffer>;
}

export interface BoundaryDetectionResult {
  endOffset: number | null;
  sliceEndOffset: number;
  estimatedSize: number | null;
  isComplete: boolean;
  validationStatus: ValidationStatus;
  confidence: RecoveryConfidence;
  reason: string;
  detectedSubtype?: RecoverableFileType;
  archiveEntriesCount?: number;
  textSnippet?: string;
}

export interface RecoveredFileEntry {
  id: string;
  name: string;
  originalName?: string;
  type: RecoverableFileType;
  category: FileCategory;
  mimeType: string;
  extension: string;
  startOffset: number;
  endOffset: number | null;
  sliceEndOffset: number;
  size: number | null;
  estimatedSize: number | null;
  signatureHex: string;
  status: RecoveryStatus;
  validationStatus: ValidationStatus;
  confidence: RecoveryConfidence;
  statusReason: string;
  previewAvailable: boolean;
  sourceFileIndex: number;
  sourceFileName: string;
  textSnippet?: string;
  archiveEntriesCount?: number;
}

export interface ScanProgress {
  status: 'idle' | 'scanning' | 'paused' | 'completed' | 'cancelled' | 'error';
  mode: ScanMode;
  sourceName: string;
  sourceSize: number;
  bytesScanned: number;
  percent: number;
  currentOffset: number;
  speedBytesPerSec: number;
  elapsedMs: number;
  etaMs: number | null;
  detectedCount: number;
  reconstructedCount: number;
  countsByType: Record<RecoverableFileType, number>;
  errorMessage?: string;
}

export interface ScanSettings {
  enabledTypes: Record<RecoverableFileType, boolean>;
  chunkSizeMB: 2 | 4 | 8;
  maxCarveSizeMB: 10 | 25 | 50;
  sectorAlignedOnly: boolean;
  minTextLengthBytes: 128 | 256 | 512;
  confirmBeforeRecovery: boolean;
}

export interface HistoryRecord {
  id: string;
  timestamp: string;
  imageName: string;
  imageSize: number;
  scanMode: ScanMode;
  detectedCount: number;
  reconstructedCount: number;
  durationMs: number;
  status: 'Completed' | 'Cancelled' | 'Error';
  typeBreakdown: Partial<Record<RecoverableFileType, number>>;
}

export interface SignatureSpec {
  type: RecoverableFileType;
  label: string;
  category: FileCategory;
  extensions: string[];
  headerHex: string;
  footerHex: string;
  carvingMethod: string;
  previewSupported: boolean;
}
