export interface ZipEntryInfo {
  filename: string;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
}

/**
 * Safely parses Local File Headers (PK\x03\x04) and Central Directory entries (PK\x01\x02)
 * inside a carved ZIP or DOCX ArrayBuffer without extracting or executing any payload.
 */
export function inspectZipBuffer(buffer: ArrayBuffer): {
  entries: ZipEntryInfo[];
  isDocx: boolean;
  hasValidEocd: boolean;
} {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const entries: ZipEntryInfo[] = [];
  let hasValidEocd = false;
  let isDocx = false;
  const decoder = new TextDecoder('utf-8', { fatal: false });

  // Locate End of Central Directory (50 4B 05 06) scanning backwards
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      hasValidEocd = true;
      break;
    }
  }

  if (eocdOffset !== -1 && eocdOffset + 20 <= bytes.length) {
    const cdSize = view.getUint32(eocdOffset + 12, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);

    if (cdOffset < bytes.length && cdOffset + cdSize <= bytes.length) {
      let cursor = cdOffset;
      while (cursor + 46 <= bytes.length && entries.length < 500) {
        if (
          bytes[cursor] !== 0x50 ||
          bytes[cursor + 1] !== 0x4b ||
          bytes[cursor + 2] !== 0x01 ||
          bytes[cursor + 3] !== 0x02
        ) {
          break;
        }
        const compressionMethod = view.getUint16(cursor + 10, true);
        const compressedSize = view.getUint32(cursor + 20, true);
        const uncompressedSize = view.getUint32(cursor + 24, true);
        const nameLen = view.getUint16(cursor + 28, true);
        const extraLen = view.getUint16(cursor + 30, true);
        const commentLen = view.getUint16(cursor + 32, true);

        const nameStart = cursor + 46;
        const nameEnd = Math.min(bytes.length, nameStart + nameLen);
        const filename = decoder.decode(bytes.subarray(nameStart, nameEnd));

        if (filename === 'word/document.xml' || filename.startsWith('word/')) {
          isDocx = true;
        }

        entries.push({
          filename,
          compressedSize,
          uncompressedSize,
          compressionMethod,
        });

        cursor = nameStart + nameLen + extraLen + commentLen;
      }
    }
  }

  // Fallback: scan local file headers if central directory was truncated
  if (entries.length === 0) {
    let cursor = 0;
    while (cursor + 30 < bytes.length && entries.length < 100) {
      if (
        bytes[cursor] === 0x50 &&
        bytes[cursor + 1] === 0x4b &&
        bytes[cursor + 2] === 0x03 &&
        bytes[cursor + 3] === 0x04
      ) {
        const compressionMethod = view.getUint16(cursor + 8, true);
        const compressedSize = view.getUint32(cursor + 18, true);
        const uncompressedSize = view.getUint32(cursor + 22, true);
        const nameLen = view.getUint16(cursor + 26, true);
        const extraLen = view.getUint16(cursor + 28, true);
        const nameStart = cursor + 30;
        const nameEnd = Math.min(bytes.length, nameStart + nameLen);
        const filename = decoder.decode(bytes.subarray(nameStart, nameEnd));

        if (filename === 'word/document.xml' || filename.startsWith('word/')) {
          isDocx = true;
        }

        entries.push({
          filename,
          compressedSize,
          uncompressedSize,
          compressionMethod,
        });

        const advance = 30 + nameLen + extraLen + (compressedSize > 0 ? compressedSize : 1);
        cursor += Math.max(advance, 4);
      } else {
        cursor++;
      }
    }
  }

  return { entries, isDocx, hasValidEocd };
}
