import { FileCategory, RecoverableFileType, SignatureSpec } from '../types/recovery';

export const SUPPORTED_SIGNATURES: SignatureSpec[] = [
  {
    type: 'JPG',
    label: 'JPEG Image',
    category: 'images',
    extensions: ['.jpg', '.jpeg'],
    headerHex: 'FF D8 FF',
    footerHex: 'FF D9',
    carvingMethod: 'SOI header to EOI marker boundary scan',
    previewSupported: true,
  },
  {
    type: 'PNG',
    label: 'PNG Image',
    category: 'images',
    extensions: ['.png'],
    headerHex: '89 50 4E 47 0D 0A 1A 0A',
    footerHex: '49 45 4E 44 AE 42 60 82',
    carvingMethod: 'IHDR validation + deterministic chunk length walk to IEND',
    previewSupported: true,
  },
  {
    type: 'PDF',
    label: 'PDF Document',
    category: 'documents',
    extensions: ['.pdf'],
    headerHex: '25 50 44 46 2D (%PDF-)',
    footerHex: '25 25 45 4F 46 (%%EOF)',
    carvingMethod: 'Version header detection to %%EOF trailer termination',
    previewSupported: true,
  },
  {
    type: 'DOCX',
    label: 'Word Document (OOXML)',
    category: 'documents',
    extensions: ['.docx'],
    headerHex: '50 4B 03 04 (word/document.xml)',
    footerHex: '50 4B 05 06 (+ EOCD)',
    carvingMethod: 'ZIP container carving with OOXML word/ entry inspection',
    previewSupported: true,
  },
  {
    type: 'ZIP',
    label: 'ZIP Archive',
    category: 'archives',
    extensions: ['.zip'],
    headerHex: '50 4B 03 04 (PK)',
    footerHex: '50 4B 05 06 (+ EOCD)',
    carvingMethod: 'Local file header to End of Central Directory record',
    previewSupported: true,
  },
  {
    type: 'TXT',
    label: 'Plain Text',
    category: 'documents',
    extensions: ['.txt', '.log', '.csv'],
    headerHex: 'Printable UTF-8 / ASCII run',
    footerHex: 'Null sector / non-text boundary',
    carvingMethod: 'Sector-aligned contiguous printable character & entropy validation',
    previewSupported: true,
  },
];

export const DISK_IMAGE_EXTENSIONS = ['.img', '.dd', '.raw', '.iso', '.bin'];

export function isDiskImageFile(filename: string): boolean {
  const lower = filename.toLowerCase();
  return DISK_IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function formatBytes(bytes: number, decimals = 2): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const value = bytes / Math.pow(k, i);
  return `${value.toFixed(i === 0 ? 0 : dm)} ${sizes[i]}`;
}

export function formatHexOffset(offset: number): string {
  if (!Number.isFinite(offset) || offset < 0) return '0x00000000';
  return `0x${offset.toString(16).toUpperCase().padStart(8, '0')}`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))} ms`;
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}s`;
  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
}

export function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_');
}

export function getCategoryForType(type: RecoverableFileType): FileCategory {
  switch (type) {
    case 'JPG':
    case 'PNG':
      return 'images';
    case 'PDF':
    case 'DOCX':
    case 'TXT':
      return 'documents';
    case 'ZIP':
      return 'archives';
    default:
      return 'other';
  }
}
