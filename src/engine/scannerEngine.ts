import {
  BinarySource,
  RecoverableFileType,
  RecoveredFileEntry,
  ScanMode,
  ScanProgress,
  ScanSettings,
} from '../types/recoveryTypes';
import { formatHexOffset, getCategoryForType, sanitizeFilename } from '../utils/formatters';
import {
  detectJpgBoundary,
  detectPdfBoundary,
  detectPngBoundary,
  detectTextCandidateBoundary,
  detectZipOrDocxBoundary,
} from './boundaryDetector';
import {
  isPrintableTextByte,
  validateJpgHeader,
  validatePdfHeader,
  validatePngHeader,
  validateZipLocalHeader,
} from './fileValidator';
import {
  containsAsciiBytes,
  JPG_HEADER,
  matchesSignature,
  PDF_EOF,
  PDF_HEADER,
  PNG_HEADER,
  PNG_IEND_FULL,
  SIGNATURE_DATABASE,
  ZIP_EOCD,
  ZIP_LOCAL_HEADER,
} from './signatureDatabase';

export interface ScanControl {
  isCancelled: () => boolean;
  waitIfPaused: (onPauseStateChange?: (paused: boolean) => void) => Promise<void>;
}

export interface ScanCallbacks {
  onProgress: (progress: ScanProgress) => void;
  onFinding: (entry: RecoveredFileEntry) => void;
  onDone: (progress: ScanProgress) => void;
}

export interface ScanEngineOptions {
  chunkSizeBytesOverride?: number;
  maxCarveBytesOverride?: number;
  progressIntervalMs?: number;
}

const OVERLAP_BYTES = 64;

function createEmptyCounts(): Record<RecoverableFileType, number> {
  return { JPG: 0, PNG: 0, PDF: 0, TXT: 0, ZIP: 0, DOCX: 0 };
}

function computeEtaMs(
  bytesScanned: number,
  totalSize: number,
  activeElapsedMs: number
): number | null {
  if (totalSize <= 0 || bytesScanned <= 0 || activeElapsedMs < 250) return null;
  if (bytesScanned >= totalSize) return 0;
  const percent = bytesScanned / totalSize;
  if (percent < 0.002) return null;
  const speedBytesPerMs = bytesScanned / activeElapsedMs;
  if (speedBytesPerMs <= 0) return null;
  const remainingBytes = totalSize - bytesScanned;
  return Math.round(remainingBytes / speedBytesPerMs);
}

export async function runDiskImageScan(
  source: BinarySource,
  settings: ScanSettings,
  callbacks: ScanCallbacks,
  control: ScanControl,
  options: ScanEngineOptions = {}
): Promise<ScanProgress> {
  const totalSize = source.size;
  const chunkSize = Math.max(
    128,
    options.chunkSizeBytesOverride ?? settings.chunkSizeMB * 1024 * 1024
  );
  const maxCarveBytes =
    options.maxCarveBytesOverride ?? settings.maxCarveSizeMB * 1024 * 1024;
  const progressIntervalMs = options.progressIntervalMs ?? 120;

  const countsByType = createEmptyCounts();
  const seenOffsets = new Set<number>();

  let detectedCount = 0;
  let reconstructedCount = 0;
  let fileIndex = 0;
  let cursor = 0;

  let activeElapsedMs = 0;
  let segmentStart = performance.now();

  const snapshotElapsed = (isPausedNow: boolean): number => {
    if (isPausedNow) return activeElapsedMs;
    return activeElapsedMs + Math.max(0, performance.now() - segmentStart);
  };

  const buildProgress = (
    status: ScanProgress['status'],
    currentPos: number,
    errorMessage?: string
  ): ScanProgress => {
    const isPausedNow = status === 'paused';
    const elapsed = Math.max(1, snapshotElapsed(isPausedNow));
    const clampedPos = Math.min(totalSize, Math.max(0, currentPos));
    const speedBytesPerSec = (clampedPos / elapsed) * 1000;
    const etaMs =
      status === 'scanning' || status === 'paused'
        ? computeEtaMs(clampedPos, totalSize, elapsed)
        : status === 'completed'
        ? 0
        : null;

    return {
      status,
      mode: 'disk-image',
      sourceName: source.name,
      sourceSize: totalSize,
      bytesScanned: clampedPos,
      percent: totalSize > 0 ? Math.min(100, (clampedPos / totalSize) * 100) : 100,
      currentOffset: clampedPos,
      speedBytesPerSec,
      elapsedMs: elapsed,
      etaMs,
      detectedCount,
      reconstructedCount,
      countsByType: { ...countsByType },
      errorMessage,
    };
  };

  callbacks.onProgress(buildProgress('scanning', 0));

  try {
    let lastProgressReport = performance.now();
    let lastYieldTime = performance.now();

    while (cursor < totalSize) {
      await control.waitIfPaused((paused) => {
        if (paused) {
          activeElapsedMs += Math.max(0, performance.now() - segmentStart);
          callbacks.onProgress(buildProgress('paused', cursor));
        } else {
          segmentStart = performance.now();
          callbacks.onProgress(buildProgress('scanning', cursor));
        }
      });

      if (control.isCancelled()) {
        const done = buildProgress('cancelled', cursor);
        callbacks.onDone(done);
        return done;
      }

      const windowEnd = Math.min(totalSize, cursor + chunkSize);
      const overlap = Math.min(OVERLAP_BYTES, totalSize - windowEnd);
      const buffer = await source.slice(cursor, windowEnd + overlap);
      const buf = new Uint8Array(buffer);
      const scanLimit = windowEnd - cursor;

      let i = 0;
      const step = settings.sectorAlignedOnly ? 512 : 1;

      while (i < scanLimit) {
        await control.waitIfPaused((paused) => {
          const liveOffset = Math.min(totalSize, cursor + i);
          if (paused) {
            activeElapsedMs += Math.max(0, performance.now() - segmentStart);
            callbacks.onProgress(buildProgress('paused', liveOffset));
          } else {
            segmentStart = performance.now();
            callbacks.onProgress(buildProgress('scanning', liveOffset));
          }
        });

        if (control.isCancelled()) {
          const stoppedAt = Math.min(totalSize, cursor + i);
          const done = buildProgress('cancelled', stoppedAt);
          callbacks.onDone(done);
          return done;
        }

        const absOffset = cursor + i;
        let matched = false;

        // Helper to obtain carve window up to maxCarveBytes
        const getCarveBuffer = async (limitBytes = maxCarveBytes): Promise<Uint8Array> => {
          const carveEndLimit = Math.min(totalSize, absOffset + limitBytes);
          if (carveEndLimit <= cursor + buf.length) {
            return buf.subarray(i, carveEndLimit - cursor);
          }
          return new Uint8Array(await source.slice(absOffset, carveEndLimit));
        };

        // 1. JPG / JPEG (FF D8 FF)
        if (
          settings.enabledTypes.JPG &&
          buf[i] === 0xff &&
          matchesSignature(buf, i, JPG_HEADER) &&
          !seenOffsets.has(absOffset)
        ) {
          const carveBuf = await getCarveBuffer();
          if (validateJpgHeader(carveBuf, 0)) {
            seenOffsets.add(absOffset);
            const boundary = detectJpgBoundary(carveBuf, absOffset);

            fileIndex++;
            detectedCount++;
            if (boundary.isComplete) reconstructedCount++;
            countsByType.JPG++;

            const hexOff = formatHexOffset(absOffset);
            callbacks.onFinding({
              id: `carved-${fileIndex}-${absOffset}`,
              name: `recovered_${String(fileIndex).padStart(4, '0')}_${hexOff}.jpg`,
              type: 'JPG',
              category: 'images',
              mimeType: SIGNATURE_DATABASE.JPG.mimeType,
              extension: '.jpg',
              startOffset: absOffset,
              endOffset: boundary.endOffset,
              sliceEndOffset: boundary.sliceEndOffset,
              size: boundary.estimatedSize,
              estimatedSize: boundary.estimatedSize,
              signatureHex: SIGNATURE_DATABASE.JPG.headerHex,
              status: boundary.isComplete ? 'reconstructed' : 'detected_only',
              validationStatus: boundary.validationStatus,
              confidence: boundary.confidence,
              statusReason: boundary.reason,
              previewAvailable: boundary.isComplete,
              sourceFileIndex: 0,
              sourceFileName: source.name,
            });

            const advance = boundary.isComplete
              ? boundary.sliceEndOffset - absOffset
              : JPG_HEADER.length;
            i += settings.sectorAlignedOnly ? Math.ceil(advance / 512) * 512 : advance;
            matched = true;
          }
        }
        // 2. PNG (89 50 4E 47 0D 0A 1A 0A + valid IHDR CRC-32)
        else if (
          settings.enabledTypes.PNG &&
          buf[i] === 0x89 &&
          matchesSignature(buf, i, PNG_HEADER) &&
          !seenOffsets.has(absOffset)
        ) {
          const carveBuf = await getCarveBuffer();
          const pngHeaderCheck = validatePngHeader(carveBuf, 0);
          if (pngHeaderCheck.valid) {
            seenOffsets.add(absOffset);
            const boundary = detectPngBoundary(carveBuf, absOffset);

            fileIndex++;
            detectedCount++;
            if (boundary.isComplete) reconstructedCount++;
            countsByType.PNG++;

            const hexOff = formatHexOffset(absOffset);
            callbacks.onFinding({
              id: `carved-${fileIndex}-${absOffset}`,
              name: `recovered_${String(fileIndex).padStart(4, '0')}_${hexOff}.png`,
              type: 'PNG',
              category: 'images',
              mimeType: SIGNATURE_DATABASE.PNG.mimeType,
              extension: '.png',
              startOffset: absOffset,
              endOffset: boundary.endOffset,
              sliceEndOffset: boundary.sliceEndOffset,
              size: boundary.estimatedSize,
              estimatedSize: boundary.estimatedSize,
              signatureHex: SIGNATURE_DATABASE.PNG.headerHex,
              status: boundary.isComplete ? 'reconstructed' : 'detected_only',
              validationStatus: boundary.validationStatus,
              confidence: boundary.confidence,
              statusReason: boundary.reason,
              previewAvailable: boundary.isComplete,
              sourceFileIndex: 0,
              sourceFileName: source.name,
            });

            const advance = boundary.isComplete
              ? boundary.sliceEndOffset - absOffset
              : PNG_HEADER.length;
            i += settings.sectorAlignedOnly ? Math.ceil(advance / 512) * 512 : advance;
            matched = true;
          }
        }
        // 3. PDF (%PDF-1.x / %PDF-2.x)
        else if (
          settings.enabledTypes.PDF &&
          buf[i] === 0x25 &&
          matchesSignature(buf, i, PDF_HEADER) &&
          !seenOffsets.has(absOffset)
        ) {
          const carveBuf = await getCarveBuffer();
          if (validatePdfHeader(carveBuf, 0)) {
            seenOffsets.add(absOffset);
            const boundary = detectPdfBoundary(carveBuf, absOffset);

            fileIndex++;
            detectedCount++;
            if (boundary.isComplete) reconstructedCount++;
            countsByType.PDF++;

            const hexOff = formatHexOffset(absOffset);
            callbacks.onFinding({
              id: `carved-${fileIndex}-${absOffset}`,
              name: `recovered_${String(fileIndex).padStart(4, '0')}_${hexOff}.pdf`,
              type: 'PDF',
              category: 'documents',
              mimeType: SIGNATURE_DATABASE.PDF.mimeType,
              extension: '.pdf',
              startOffset: absOffset,
              endOffset: boundary.endOffset,
              sliceEndOffset: boundary.sliceEndOffset,
              size: boundary.estimatedSize,
              estimatedSize: boundary.estimatedSize,
              signatureHex: SIGNATURE_DATABASE.PDF.headerHex,
              status: boundary.isComplete ? 'reconstructed' : 'detected_only',
              validationStatus: boundary.validationStatus,
              confidence: boundary.confidence,
              statusReason: boundary.reason,
              previewAvailable: boundary.isComplete,
              sourceFileIndex: 0,
              sourceFileName: source.name,
            });

            const advance = boundary.isComplete
              ? boundary.sliceEndOffset - absOffset
              : PDF_HEADER.length;
            i += settings.sectorAlignedOnly ? Math.ceil(advance / 512) * 512 : advance;
            matched = true;
          }
        }
        // 4. ZIP / DOCX (PK\x03\x04)
        else if (
          (settings.enabledTypes.ZIP || settings.enabledTypes.DOCX) &&
          buf[i] === 0x50 &&
          matchesSignature(buf, i, ZIP_LOCAL_HEADER) &&
          !seenOffsets.has(absOffset)
        ) {
          const carveBuf = await getCarveBuffer();
          if (validateZipLocalHeader(carveBuf, 0)) {
            const boundary = detectZipOrDocxBoundary(carveBuf, absOffset);
            const detectedType = boundary.detectedSubtype === 'DOCX' ? 'DOCX' : 'ZIP';
            const wantType =
              (detectedType === 'DOCX' && settings.enabledTypes.DOCX) ||
              (detectedType === 'ZIP' && settings.enabledTypes.ZIP);

            if (wantType) {
              seenOffsets.add(absOffset);
              fileIndex++;
              detectedCount++;
              if (boundary.isComplete) reconstructedCount++;
              countsByType[detectedType]++;

              const hexOff = formatHexOffset(absOffset);
              const sigDef = SIGNATURE_DATABASE[detectedType];
              callbacks.onFinding({
                id: `carved-${fileIndex}-${absOffset}`,
                name: `recovered_${String(fileIndex).padStart(4, '0')}_${hexOff}${sigDef.extension}`,
                type: detectedType,
                category: getCategoryForType(detectedType),
                mimeType: sigDef.mimeType,
                extension: sigDef.extension,
                startOffset: absOffset,
                endOffset: boundary.endOffset,
                sliceEndOffset: boundary.sliceEndOffset,
                size: boundary.estimatedSize,
                estimatedSize: boundary.estimatedSize,
                signatureHex: sigDef.headerHex,
                status: boundary.isComplete ? 'reconstructed' : 'detected_only',
                validationStatus: boundary.validationStatus,
                confidence: boundary.confidence,
                statusReason: boundary.reason,
                previewAvailable: boundary.isComplete,
                sourceFileIndex: 0,
                sourceFileName: source.name,
                archiveEntriesCount: boundary.archiveEntriesCount,
              });

              const advance = boundary.isComplete
                ? boundary.sliceEndOffset - absOffset
                : ZIP_LOCAL_HEADER.length;
              i += settings.sectorAlignedOnly ? Math.ceil(advance / 512) * 512 : advance;
              matched = true;
            }
          }
        }
        // 5. TXT Candidate (conservative sector-aligned printable UTF-8 validation)
        else if (
          settings.enabledTypes.TXT &&
          absOffset % 512 === 0 &&
          isPrintableTextByte(buf[i]) &&
          buf[i] !== 0x00 &&
          !seenOffsets.has(absOffset)
        ) {
          const carveBuf = await getCarveBuffer(512 * 1024);
          const boundary = detectTextCandidateBoundary(
            carveBuf,
            absOffset,
            settings.minTextLengthBytes
          );

          if (boundary) {
            seenOffsets.add(absOffset);
            fileIndex++;
            detectedCount++;
            // Note: Text candidates lack structural footers, so we report them honestly as candidates
            countsByType.TXT++;

            const hexOff = formatHexOffset(absOffset);
            const candidateLen = boundary.sliceEndOffset - absOffset;
            callbacks.onFinding({
              id: `carved-${fileIndex}-${absOffset}`,
              name: `candidate_${String(fileIndex).padStart(4, '0')}_${hexOff}.txt`,
              type: 'TXT',
              category: 'documents',
              mimeType: SIGNATURE_DATABASE.TXT.mimeType,
              extension: '.txt',
              startOffset: absOffset,
              endOffset: null,
              sliceEndOffset: boundary.sliceEndOffset,
              size: null,
              estimatedSize: candidateLen,
              signatureHex: SIGNATURE_DATABASE.TXT.headerHex,
              status: 'detected_only',
              validationStatus: 'Text Candidate',
              confidence: 'Candidate',
              statusReason: boundary.reason,
              previewAvailable: true,
              sourceFileIndex: 0,
              sourceFileName: source.name,
              textSnippet: boundary.textSnippet,
            });

            i += Math.ceil(candidateLen / 512) * 512;
            matched = true;
          }
        }

        if (!matched) {
          i += step;
        }

        const now = performance.now();
        if (now - lastProgressReport >= progressIntervalMs) {
          lastProgressReport = now;
          callbacks.onProgress(buildProgress('scanning', cursor + i));
        }
        if (now - lastYieldTime >= 25) {
          lastYieldTime = now;
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }

      cursor += i;
      callbacks.onProgress(buildProgress('scanning', cursor));
    }

    cursor = totalSize;
    const done = buildProgress('completed', totalSize);
    callbacks.onDone(done);
    return done;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected error reading binary disk image.';
    const errored = buildProgress('error', cursor, message);
    callbacks.onDone(errored);
    return errored;
  }
}

export async function runAccessibleFilesScan(
  sources: BinarySource[],
  settings: ScanSettings,
  callbacks: ScanCallbacks,
  control: ScanControl
): Promise<ScanProgress> {
  const totalSize = sources.reduce((sum, s) => sum + s.size, 0);
  const countsByType = createEmptyCounts();
  const label = `${sources.length} accessible file(s)`;

  let bytesScanned = 0;
  let detectedCount = 0;
  let reconstructedCount = 0;
  let activeElapsedMs = 0;
  let segmentStart = performance.now();

  const buildProgress = (
    status: ScanProgress['status'],
    errorMessage?: string
  ): ScanProgress => {
    const elapsed = Math.max(
      1,
      status === 'paused'
        ? activeElapsedMs
        : activeElapsedMs + Math.max(0, performance.now() - segmentStart)
    );
    return {
      status,
      mode: 'accessible-files' as ScanMode,
      sourceName: label,
      sourceSize: totalSize,
      bytesScanned,
      percent: totalSize > 0 ? Math.min(100, (bytesScanned / totalSize) * 100) : 100,
      currentOffset: bytesScanned,
      speedBytesPerSec: (bytesScanned / elapsed) * 1000,
      elapsedMs: elapsed,
      etaMs:
        status === 'scanning' || status === 'paused'
          ? computeEtaMs(bytesScanned, totalSize, elapsed)
          : status === 'completed'
          ? 0
          : null,
      detectedCount,
      reconstructedCount,
      countsByType: { ...countsByType },
      errorMessage,
    };
  };

  callbacks.onProgress(buildProgress('scanning'));

  try {
    for (let idx = 0; idx < sources.length; idx++) {
      await control.waitIfPaused((paused) => {
        if (paused) {
          activeElapsedMs += Math.max(0, performance.now() - segmentStart);
          callbacks.onProgress(buildProgress('paused'));
        } else {
          segmentStart = performance.now();
          callbacks.onProgress(buildProgress('scanning'));
        }
      });

      if (control.isCancelled()) {
        const done = buildProgress('cancelled');
        callbacks.onDone(done);
        return done;
      }

      const src = sources[idx];
      if (src.size === 0) continue;

      const headLen = Math.min(src.size, 2 * 1024 * 1024);
      const headBuf = new Uint8Array(await src.slice(0, headLen));
      const tailBuf =
        src.size > headLen
          ? new Uint8Array(await src.slice(Math.max(0, src.size - 65536), src.size))
          : headBuf;

      let detectedType: RecoverableFileType | null = null;
      let isComplete = false;
      let reason = '';
      let textSnippet: string | undefined;

      if (validateJpgHeader(headBuf, 0)) {
        detectedType = 'JPG';
        isComplete = tailBuf.some(
          (b, k) => k < tailBuf.length - 1 && b === 0xff && tailBuf[k + 1] === 0xd9
        );
        reason = isComplete
          ? 'Valid JPEG SOI header and EOI trailer verified.'
          : 'JPEG header found, but EOI (FF D9) marker is missing.';
      } else if (validatePngHeader(headBuf, 0).valid) {
        detectedType = 'PNG';
        isComplete = tailBuf.some((_, k) => matchesSignature(tailBuf, k, PNG_IEND_FULL));
        reason = isComplete
          ? 'Valid PNG IHDR CRC-32 and IEND trailer verified.'
          : 'PNG IHDR verified, but IEND trailer is missing.';
      } else if (validatePdfHeader(headBuf, 0)) {
        detectedType = 'PDF';
        isComplete = tailBuf.some((_, k) => matchesSignature(tailBuf, k, PDF_EOF));
        reason = isComplete
          ? 'Valid %PDF header and %%EOF trailer verified.'
          : 'PDF header verified, but %%EOF terminator is missing.';
      } else if (validateZipLocalHeader(headBuf, 0)) {
        const isDocx =
          src.name.toLowerCase().endsWith('.docx') ||
          containsAsciiBytes(headBuf, 0, Math.min(headBuf.length, 65536), 'word/document.xml') ||
          containsAsciiBytes(tailBuf, 0, tailBuf.length, 'word/document.xml');
        detectedType = isDocx ? 'DOCX' : 'ZIP';
        isComplete = tailBuf.some((_, k) => matchesSignature(tailBuf, k, ZIP_EOCD));
        reason = isComplete
          ? `Valid ${detectedType} header and End of Central Directory verified.`
          : `${detectedType} header found, but EOCD trailer is missing.`;
      } else {
        const sampleLen = Math.min(headBuf.length, 4096);
        let printable = 0;
        for (let k = 0; k < sampleLen; k++) {
          if (isPrintableTextByte(headBuf[k]) || headBuf[k] >= 0x80) printable++;
        }
        if (sampleLen > 0 && printable / sampleLen >= 0.95) {
          detectedType = 'TXT';
          isComplete = true;
          reason = 'Accessible plain text file validated.';
          textSnippet = new TextDecoder('utf-8', { fatal: false })
            .decode(headBuf.subarray(0, Math.min(headBuf.length, 160)))
            .replace(/\s+/g, ' ')
            .trim();
        }
      }

      if (detectedType && settings.enabledTypes[detectedType]) {
        detectedCount++;
        if (isComplete) reconstructedCount++;
        countsByType[detectedType]++;

        const safeOrig = sanitizeFilename(src.name);
        const sigDef = SIGNATURE_DATABASE[detectedType];

        callbacks.onFinding({
          id: `accessible-${idx}-${safeOrig}`,
          name: safeOrig,
          originalName: src.name,
          type: detectedType,
          category: getCategoryForType(detectedType),
          mimeType: sigDef.mimeType,
          extension: sigDef.extension,
          startOffset: 0,
          endOffset: src.size,
          sliceEndOffset: src.size,
          size: src.size,
          estimatedSize: src.size,
          signatureHex: sigDef.headerHex,
          status: isComplete ? 'reconstructed' : 'detected_only',
          validationStatus: isComplete ? 'Valid Structure' : 'Incomplete / Truncated',
          confidence: isComplete ? 'High' : 'Low',
          statusReason: reason,
          previewAvailable: isComplete,
          sourceFileIndex: idx,
          sourceFileName: src.name,
          textSnippet,
        });
      }

      bytesScanned += src.size;
      callbacks.onProgress(buildProgress('scanning'));
    }

    const done = buildProgress('completed');
    callbacks.onDone(done);
    return done;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error inspecting accessible files.';
    const errored = buildProgress('error', message);
    callbacks.onDone(errored);
    return errored;
  }
}
