import {
  matchesSignature,
  PDF_HEADER,
  PNG_HEADER,
  PNG_IHDR_TYPE,
  ZIP_LOCAL_HEADER,
} from './signatureDatabase';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array, start = 0, end = bytes.length): number {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function isValidJpgMarkerByte(b: number): boolean {
  return (
    (b >= 0xe0 && b <= 0xef) || // APP0 - APP15
    b === 0xdb || // DQT
    b === 0xc0 || // SOF0
    b === 0xc1 || // SOF1
    b === 0xc2 || // SOF2
    b === 0xc4 || // DHT
    b === 0xfe // COM
  );
}

export function validateJpgHeader(buf: Uint8Array, offset = 0): boolean {
  if (offset + 6 > buf.length) return false;
  if (buf[offset] !== 0xff || buf[offset + 1] !== 0xd8 || buf[offset + 2] !== 0xff) {
    return false;
  }
  const marker = buf[offset + 3];
  if (!isValidJpgMarkerByte(marker)) return false;

  const segLen = (buf[offset + 4] << 8) | buf[offset + 5];
  // Standard JPEG segment length field includes the 2 length bytes and must be >= 2
  return segLen >= 2;
}

export function validatePngHeader(buf: Uint8Array, offset = 0): {
  valid: boolean;
  crcValid: boolean;
  reason?: string;
} {
  if (offset + 33 > buf.length) {
    return { valid: false, crcValid: false, reason: 'Buffer too short for PNG header + IHDR chunk.' };
  }
  if (!matchesSignature(buf, offset, PNG_HEADER)) {
    return { valid: false, crcValid: false, reason: 'PNG magic bytes mismatch.' };
  }
  const view = new DataView(buf.buffer, buf.byteOffset + offset, buf.length - offset);
  const ihdrLen = view.getUint32(8, false);
  if (ihdrLen !== 13 || !matchesSignature(buf, offset + 12, PNG_IHDR_TYPE)) {
    return { valid: false, crcValid: false, reason: 'Invalid or missing PNG IHDR chunk.' };
  }

  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width === 0 || height === 0 || width > 100000 || height > 100000) {
    return { valid: false, crcValid: false, reason: 'Implausible PNG image dimensions in IHDR.' };
  }

  const expectedCrc = view.getUint32(29, false);
  const actualCrc = computeCrc32(buf, offset + 12, offset + 29);
  if (expectedCrc !== actualCrc) {
    return {
      valid: false,
      crcValid: false,
      reason: 'PNG IHDR CRC-32 verification failed (corrupted or false-positive signature).',
    };
  }

  return { valid: true, crcValid: true };
}

export function validatePdfHeader(buf: Uint8Array, offset = 0): boolean {
  if (offset + 8 > buf.length) return false;
  if (!matchesSignature(buf, offset, PDF_HEADER)) return false;

  const major = buf[offset + 5];
  const dot = buf[offset + 6];
  const minor = buf[offset + 7];
  if ((major !== 0x31 && major !== 0x32) || dot !== 0x2e || minor < 0x30 || minor > 0x39) {
    return false;
  }

  // Next character after %PDF-X.Y is typically CR, LF, space, or %
  if (offset + 8 < buf.length) {
    const next = buf[offset + 8];
    if (
      next !== 0x0a &&
      next !== 0x0d &&
      next !== 0x20 &&
      next !== 0x25 &&
      next !== 0x09
    ) {
      return false;
    }
  }
  return true;
}

const VALID_ZIP_METHODS = new Set([0, 8, 9, 12, 14, 98, 99]);

export function validateZipLocalHeader(buf: Uint8Array, offset = 0): boolean {
  if (offset + 30 > buf.length) return false;
  if (!matchesSignature(buf, offset, ZIP_LOCAL_HEADER)) return false;

  const view = new DataView(buf.buffer, buf.byteOffset + offset, buf.length - offset);
  const versionNeeded = view.getUint16(4, true);
  const compressionMethod = view.getUint16(8, true);
  const nameLen = view.getUint16(26, true);

  if (versionNeeded === 0 || versionNeeded > 100) return false;
  if (!VALID_ZIP_METHODS.has(compressionMethod)) return false;
  if (nameLen === 0 || nameLen > 512 || offset + 30 + nameLen > buf.length) return false;

  // Check that filename bytes contain printable ASCII / valid UTF-8 and no control chars
  for (let i = 0; i < nameLen; i++) {
    const b = buf[offset + 30 + i];
    if (b < 0x20 || b === 0x7f) return false;
  }
  return true;
}

export function isPrintableTextByte(b: number): boolean {
  return b === 0x09 || b === 0x0a || b === 0x0d || (b >= 0x20 && b <= 0x7e);
}

export function validateTextCandidate(
  buf: Uint8Array,
  minLength: number
): { valid: boolean; endPos: number; snippet: string } {
  let len = 0;
  let nonSpaceChars = 0;
  let whitespaceCount = 0;
  const uniqueBytes = new Set<number>();

  while (len < buf.length && len < 512 * 1024) {
    const b = buf[len];
    if (isPrintableTextByte(b)) {
      if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) {
        whitespaceCount++;
      } else {
        nonSpaceChars++;
      }
      uniqueBytes.add(b);
      len++;
    } else if (b >= 0xc2 && b <= 0xf4 && len + 1 < buf.length) {
      const b1 = buf[len + 1];
      if ((b1 & 0xc0) === 0x80) {
        nonSpaceChars++;
        len += 2;
        if (b >= 0xe0 && len < buf.length && (buf[len] & 0xc0) === 0x80) len++;
        if (b >= 0xf0 && len < buf.length && (buf[len] & 0xc0) === 0x80) len++;
      } else {
        break;
      }
    } else {
      break;
    }
  }

  // Conservative checks: must satisfy length, have non-trivial diversity & spaces/structure
  if (
    len < minLength ||
    nonSpaceChars < Math.floor(minLength * 0.45) ||
    uniqueBytes.size < 10 ||
    whitespaceCount === 0
  ) {
    return { valid: false, endPos: 0, snippet: '' };
  }

  const snippet = new TextDecoder('utf-8', { fatal: false })
    .decode(buf.subarray(0, Math.min(len, 160)))
    .replace(/\s+/g, ' ')
    .trim();

  return { valid: true, endPos: len, snippet };
}
