import { RecoverableFileType } from '../types/recoveryTypes';

export interface BinarySignatureDefinition {
  type: RecoverableFileType;
  extension: string;
  mimeType: string;
  headerBytes: number[];
  headerHex: string;
  footerBytes?: number[];
  footerHex?: string;
}

export const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const PNG_IEND_FULL = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
export const PNG_IHDR_TYPE = [0x49, 0x48, 0x44, 0x52];
export const PNG_IEND_TYPE = [0x49, 0x45, 0x4e, 0x44];

export const JPG_HEADER = [0xff, 0xd8, 0xff];
export const JPG_EOI = [0xff, 0xd9];

export const PDF_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
export const PDF_EOF = [0x25, 0x25, 0x45, 0x4f, 0x46]; // %%EOF

export const ZIP_LOCAL_HEADER = [0x50, 0x4b, 0x03, 0x04];
export const ZIP_CENTRAL_DIR = [0x50, 0x4b, 0x01, 0x02];
export const ZIP_EOCD = [0x50, 0x4b, 0x05, 0x06];
export const ZIP_DATA_DESCRIPTOR = [0x50, 0x4b, 0x07, 0x08];

export const SIGNATURE_DATABASE: Record<RecoverableFileType, BinarySignatureDefinition> = {
  PNG: {
    type: 'PNG',
    extension: '.png',
    mimeType: 'image/png',
    headerBytes: PNG_HEADER,
    headerHex: '89 50 4E 47 0D 0A 1A 0A',
    footerBytes: PNG_IEND_FULL,
    footerHex: '49 45 4E 44 AE 42 60 82',
  },
  JPG: {
    type: 'JPG',
    extension: '.jpg',
    mimeType: 'image/jpeg',
    headerBytes: JPG_HEADER,
    headerHex: 'FF D8 FF',
    footerBytes: JPG_EOI,
    footerHex: 'FF D9',
  },
  PDF: {
    type: 'PDF',
    extension: '.pdf',
    mimeType: 'application/pdf',
    headerBytes: PDF_HEADER,
    headerHex: '25 50 44 46 2D',
    footerBytes: PDF_EOF,
    footerHex: '25 25 45 4F 46',
  },
  ZIP: {
    type: 'ZIP',
    extension: '.zip',
    mimeType: 'application/zip',
    headerBytes: ZIP_LOCAL_HEADER,
    headerHex: '50 4B 03 04',
    footerBytes: ZIP_EOCD,
    footerHex: '50 4B 05 06',
  },
  DOCX: {
    type: 'DOCX',
    extension: '.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    headerBytes: ZIP_LOCAL_HEADER,
    headerHex: '50 4B 03 04',
    footerBytes: ZIP_EOCD,
    footerHex: '50 4B 05 06',
  },
  TXT: {
    type: 'TXT',
    extension: '.txt',
    mimeType: 'text/plain',
    headerBytes: [],
    headerHex: 'UTF-8 / ASCII Candidate',
  },
};

export function matchesSignature(buf: Uint8Array, offset: number, sig: number[]): boolean {
  if (offset < 0 || offset + sig.length > buf.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (buf[offset + i] !== sig[i]) return false;
  }
  return true;
}

export function containsAsciiBytes(
  buf: Uint8Array,
  start: number,
  end: number,
  target: string
): boolean {
  const len = target.length;
  const clampedStart = Math.max(0, start);
  const clampedEnd = Math.min(buf.length, end);
  if (clampedEnd - clampedStart < len) return false;
  const limit = clampedEnd - len;
  for (let i = clampedStart; i <= limit; i++) {
    let ok = true;
    for (let j = 0; j < len; j++) {
      if (buf[i + j] !== target.charCodeAt(j)) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}
