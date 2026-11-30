import { BoundaryDetectionResult } from '../types/recoveryTypes';
import {
  computeCrc32,
  validateJpgHeader,
  validatePdfHeader,
  validatePngHeader,
  validateTextCandidate,
  validateZipLocalHeader,
} from './fileValidator';
import {
  containsAsciiBytes,
  matchesSignature,
  PDF_EOF,
  PNG_IEND_FULL,
  ZIP_DATA_DESCRIPTOR,
  ZIP_EOCD,
} from './signatureDatabase';

export function detectPngBoundary(
  buf: Uint8Array,
  startOffset: number
): BoundaryDetectionResult {
  const headerCheck = validatePngHeader(buf, 0);
  if (!headerCheck.valid) {
    return {
      endOffset: null,
      sliceEndOffset: startOffset + Math.min(buf.length, 512),
      estimatedSize: null,
      isComplete: false,
      validationStatus: 'Invalid',
      confidence: 'Low',
      reason: headerCheck.reason || 'PNG header failed structural validation.',
    };
  }

  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = 8;
  let safety = 0;

  while (pos + 12 <= buf.length && safety < 20000) {
    safety++;
    const chunkLen = view.getUint32(pos, false);
    const t0 = buf[pos + 4];
    const t1 = buf[pos + 5];
    const t2 = buf[pos + 6];
    const t3 = buf[pos + 7];

    const isAsciiType =
      ((t0 >= 0x41 && t0 <= 0x5a) || (t0 >= 0x61 && t0 <= 0x7a)) &&
      ((t1 >= 0x41 && t1 <= 0x5a) || (t1 >= 0x61 && t1 <= 0x7a)) &&
      ((t2 >= 0x41 && t2 <= 0x5a) || (t2 >= 0x61 && t2 <= 0x7a)) &&
      ((t3 >= 0x41 && t3 <= 0x5a) || (t3 >= 0x61 && t3 <= 0x7a));

    if (!isAsciiType) break;

    const nextPos = pos + 12 + chunkLen;
    if (nextPos > buf.length) {
      return {
        endOffset: null,
        sliceEndOffset: startOffset + buf.length,
        estimatedSize: null,
        isComplete: false,
        validationStatus: 'Incomplete / Truncated',
        confidence: 'Low',
        reason: 'PNG chunk length extends beyond disk image EOF or max carve limit.',
      };
    }

    // IEND chunk: 49 45 4E 44
    if (t0 === 0x49 && t1 === 0x45 && t2 === 0x4e && t3 === 0x44) {
      const iendCrcExpected = view.getUint32(pos + 8 + chunkLen, false);
      const iendCrcActual = computeCrc32(buf, pos + 4, pos + 8 + chunkLen);
      if (chunkLen === 0 && iendCrcExpected === iendCrcActual) {
        return {
          endOffset: startOffset + nextPos,
          sliceEndOffset: startOffset + nextPos,
          estimatedSize: nextPos,
          isComplete: true,
          validationStatus: 'Valid Structure',
          confidence: 'High',
          reason: 'Verified IHDR CRC-32, deterministic chunk chain, and valid IEND CRC-32 trailer.',
        };
      }
      return {
        endOffset: startOffset + nextPos,
        sliceEndOffset: startOffset + nextPos,
        estimatedSize: nextPos,
        isComplete: true,
        validationStatus: 'Valid Structure',
        confidence: 'Medium',
        reason: 'PNG chunk chain reached IEND marker (non-standard IEND CRC or length).',
      };
    }

    pos = nextPos;
  }

  // Fallback scan for standard IEND + CRC bytes
  for (let i = 33; i <= buf.length - 8; i++) {
    if (matchesSignature(buf, i, PNG_IEND_FULL)) {
      const end = i + 8;
      return {
        endOffset: startOffset + end,
        sliceEndOffset: startOffset + end,
        estimatedSize: end,
        isComplete: true,
        validationStatus: 'Valid Structure',
        confidence: 'Medium',
        reason: 'Valid IHDR CRC-32 and IEND trailer found via fallback marker scan.',
      };
    }
  }

  return {
    endOffset: null,
    sliceEndOffset: startOffset + Math.min(buf.length, 4096),
    estimatedSize: null,
    isComplete: false,
    validationStatus: 'Incomplete / Truncated',
    confidence: 'Low',
    reason: 'Valid PNG IHDR found, but IEND trailer was not reached before EOF or max carve limit.',
  };
}

export function detectJpgBoundary(
  buf: Uint8Array,
  startOffset: number
): BoundaryDetectionResult {
  if (!validateJpgHeader(buf, 0)) {
    return {
      endOffset: null,
      sliceEndOffset: startOffset + Math.min(buf.length, 512),
      estimatedSize: null,
      isComplete: false,
      validationStatus: 'Invalid',
      confidence: 'Low',
      reason: 'SOI header bytes found without a valid JPEG marker segment.',
    };
  }

  let pos = 2;
  let parsedMarkers = 0;

  while (pos + 2 <= buf.length) {
    if (buf[pos] !== 0xff) break;
    while (pos < buf.length && buf[pos] === 0xff) pos++;
    if (pos >= buf.length) break;

    const marker = buf[pos];
    pos++;
    parsedMarkers++;

    if (marker === 0xd9) {
      return {
        endOffset: startOffset + pos,
        sliceEndOffset: startOffset + pos,
        estimatedSize: pos,
        isComplete: true,
        validationStatus: 'Valid Structure',
        confidence: 'High',
        reason: 'Valid JPEG SOI header, segment table, and EOI (FF D9) boundary verified.',
      };
    }

    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x00) {
      continue;
    }

    // Start of Scan (FF DA): scan entropy-coded data respecting FF 00 stuffing
    if (marker === 0xda) {
      if (pos + 2 > buf.length) break;
      const sosLen = (buf[pos] << 8) | buf[pos + 1];
      if (sosLen < 2) break;
      pos += sosLen;

      for (let i = pos; i < buf.length - 1; i++) {
        if (buf[i] === 0xff) {
          const next = buf[i + 1];
          if (next === 0xd9) {
            const end = i + 2;
            return {
              endOffset: startOffset + end,
              sliceEndOffset: startOffset + end,
              estimatedSize: end,
              isComplete: true,
              validationStatus: 'Valid Structure',
              confidence: 'High',
              reason:
                'Valid JPEG marker segments and entropy-coded scan stream reconstructed to EOI (FF D9).',
            };
          }
          if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
            i++;
          }
        }
      }
      break;
    }

    if (pos + 2 > buf.length) break;
    const segLen = (buf[pos] << 8) | buf[pos + 1];
    if (segLen < 2 || pos + segLen > buf.length) break;
    pos += segLen;
  }

  return {
    endOffset: null,
    sliceEndOffset: startOffset + Math.min(buf.length, 4096),
    estimatedSize: null,
    isComplete: false,
    validationStatus: 'Incomplete / Truncated',
    confidence: parsedMarkers > 1 ? 'Low' : 'Low',
    reason:
      'JPEG SOI header detected, but EOI (FF D9) marker was not reached (truncated or fragmented file).',
  };
}

export function detectPdfBoundary(
  buf: Uint8Array,
  startOffset: number
): BoundaryDetectionResult {
  if (!validatePdfHeader(buf, 0)) {
    return {
      endOffset: null,
      sliceEndOffset: startOffset + Math.min(buf.length, 512),
      estimatedSize: null,
      isComplete: false,
      validationStatus: 'Invalid',
      confidence: 'Low',
      reason: 'Prefix %PDF- lacked a valid PDF version header.',
    };
  }

  let lastEofEnd = -1;
  for (let i = 8; i <= buf.length - 5; i++) {
    if (matchesSignature(buf, i, PDF_EOF)) {
      let end = i + 5;
      if (end < buf.length && buf[end] === 0x0d) end++;
      if (end < buf.length && buf[end] === 0x0a) end++;
      lastEofEnd = end;

      // Check lookahead (up to 4 KB) for incremental update %%EOF before null sector run
      let hasIncrementalUpdate = false;
      let nullRun = 0;
      const lookaheadLimit = Math.min(buf.length, end + 4096);
      for (let j = end; j < lookaheadLimit - 5; j++) {
        if (buf[j] === 0x00) {
          nullRun++;
          if (nullRun >= 16) break;
        } else {
          nullRun = 0;
        }
        if (matchesSignature(buf, j, PDF_EOF)) {
          hasIncrementalUpdate = true;
          break;
        }
      }

      if (!hasIncrementalUpdate) {
        break;
      }
    }
  }

  if (lastEofEnd !== -1) {
    const hasTrailerOrXref =
      containsAsciiBytes(buf, 0, lastEofEnd, 'startxref') ||
      containsAsciiBytes(buf, 0, lastEofEnd, 'trailer');
    return {
      endOffset: startOffset + lastEofEnd,
      sliceEndOffset: startOffset + lastEofEnd,
      estimatedSize: lastEofEnd,
      isComplete: true,
      validationStatus: 'Valid Structure',
      confidence: hasTrailerOrXref ? 'High' : 'Medium',
      reason: hasTrailerOrXref
        ? 'Valid %PDF header, cross-reference/trailer structure, and %%EOF terminator verified.'
        : 'Valid %PDF header and %%EOF marker recovered cleanly.',
    };
  }

  return {
    endOffset: null,
    sliceEndOffset: startOffset + Math.min(buf.length, 8192),
    estimatedSize: null,
    isComplete: false,
    validationStatus: 'Incomplete / Truncated',
    confidence: 'Low',
    reason:
      'PDF header verified, but %%EOF terminator was not found before EOF or max carve limit.',
  };
}

export function detectZipOrDocxBoundary(
  buf: Uint8Array,
  startOffset: number
): BoundaryDetectionResult {
  if (!validateZipLocalHeader(buf, 0)) {
    return {
      endOffset: null,
      sliceEndOffset: startOffset + Math.min(buf.length, 512),
      estimatedSize: null,
      isComplete: false,
      validationStatus: 'Invalid',
      confidence: 'Low',
      reason: 'PK signature lacked valid ZIP local file header fields.',
      detectedSubtype: 'ZIP',
    };
  }

  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let hasDataDescriptor = false;

  // Locate End of Central Directory (50 4B 05 06) first so subtype checks stay strictly inside this archive
  for (let i = 30; i <= buf.length - 22; i++) {
    if (!hasDataDescriptor && matchesSignature(buf, i, ZIP_DATA_DESCRIPTOR)) {
      hasDataDescriptor = true;
    }

    if (matchesSignature(buf, i, ZIP_EOCD)) {
      const totalEntries = view.getUint16(i + 10, true);
      const cdSize = view.getUint32(i + 12, true);
      const cdOffset = view.getUint32(i + 16, true);
      const commentLen = view.getUint16(i + 20, true);
      const eocdEnd = i + 22 + commentLen;

      if (
        eocdEnd <= buf.length &&
        totalEntries > 0 &&
        cdOffset < i &&
        cdOffset + cdSize <= i + 4
      ) {
        const isDocx =
          containsAsciiBytes(buf, cdOffset, i, 'word/document.xml') ||
          (containsAsciiBytes(buf, 0, i, '[Content_Types].xml') &&
            containsAsciiBytes(buf, cdOffset, i, 'word/'));
        const subtype = isDocx ? 'DOCX' : 'ZIP';
        return {
          endOffset: startOffset + eocdEnd,
          sliceEndOffset: startOffset + eocdEnd,
          estimatedSize: eocdEnd,
          isComplete: true,
          validationStatus: 'Valid Structure',
          confidence: 'High',
          detectedSubtype: subtype,
          archiveEntriesCount: totalEntries,
          reason: isDocx
            ? `OOXML DOCX archive (${totalEntries} entries) and Central Directory / EOCD verified.`
            : `ZIP archive (${totalEntries} entries${
                hasDataDescriptor ? ', with PK\\x07\\x08 data descriptors' : ''
              }) and End of Central Directory verified.`,
        };
      }
    }
  }

  // Truncated archive (no EOCD): inspect only the initial local header filename
  const firstNameLen = view.getUint16(26, true);
  const firstExtraLen = view.getUint16(28, true);
  const firstEntryEnd = Math.min(buf.length, 30 + firstNameLen + firstExtraLen);
  const truncatedIsDocx =
    containsAsciiBytes(buf, 30, firstEntryEnd, 'word/document.xml') ||
    containsAsciiBytes(buf, 30, firstEntryEnd, '[Content_Types].xml');

  const subtype = truncatedIsDocx ? 'DOCX' : 'ZIP';
  return {
    endOffset: null,
    sliceEndOffset: startOffset + Math.min(buf.length, 8192),
    estimatedSize: null,
    isComplete: false,
    validationStatus: 'Incomplete / Truncated',
    confidence: 'Low',
    detectedSubtype: subtype,
    reason: `${subtype} local header verified, but End of Central Directory (PK\\x05\\x06) was not reached.`,
  };
}

export function detectTextCandidateBoundary(
  buf: Uint8Array,
  startOffset: number,
  minLength: number
): BoundaryDetectionResult | null {
  const txt = validateTextCandidate(buf, minLength);
  if (!txt.valid) return null;

  return {
    endOffset: null, // Plain text has no magic footer boundary
    sliceEndOffset: startOffset + txt.endPos,
    estimatedSize: null, // Do not invent exact original file size without a boundary marker
    isComplete: false,
    validationStatus: 'Text Candidate',
    confidence: 'Candidate',
    textSnippet: txt.snippet,
    reason: `Contiguous printable UTF-8 text region (${txt.endPos} bytes inspected). No structural EOF marker exists for plain text; treated as a text candidate rather than a guaranteed complete TXT file.`,
  };
}
