import assert from 'node:assert/strict';
import { computeCrc32 } from '../src/engine/fileValidator';
import { runDiskImageScan, ScanControl } from '../src/engine/scannerEngine';
import { DEFAULT_SCAN_SETTINGS } from '../src/services/storageService';
import { BinarySource, RecoveredFileEntry, ScanProgress } from '../src/types/recoveryTypes';

function makeBufferSource(name: string, data: Uint8Array): BinarySource {
  return {
    name,
    size: data.length,
    slice: async (start: number, end: number) => {
      const clampedStart = Math.max(0, start);
      const clampedEnd = Math.min(data.length, end);
      return data.slice(clampedStart, clampedEnd).buffer;
    },
  };
}

function buildValidPng(): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const makeChunk = (type: string, payload: Uint8Array) => {
    const out = new Uint8Array(12 + payload.length);
    const v = new DataView(out.buffer);
    v.setUint32(0, payload.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(payload, 8);
    const crc = computeCrc32(out, 4, 8 + payload.length);
    v.setUint32(8 + payload.length, crc, false);
    return out;
  };

  const ihdrData = new Uint8Array(13);
  const iv = new DataView(ihdrData.buffer);
  iv.setUint32(0, 1, false); // width 1
  iv.setUint32(4, 1, false); // height 1
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // RGB

  const ihdr = makeChunk('IHDR', ihdrData);
  const idat = makeChunk('IDAT', new Uint8Array([0x78, 0x9c, 0x63, 0x60, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]));
  const iend = makeChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
  let p = 0;
  for (const part of [sig, ihdr, idat, iend]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

function buildValidJpegWithStuffing(): Uint8Array {
  // SOI + APP0 (length 16) + SOS (length 6) + entropy data with FF 00 stuffing + EOI
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xda, 0x00, 0x06, 0x01, 0x01, 0x00, 0x3f, // SOS
    0x12, 0x34, 0xff, 0x00, 0x56, 0x78, // stuffed FF 00 inside entropy data
    0xff, 0xd9, // EOI
  ]);
}

function buildValidPdf(): Uint8Array {
  const txt =
    '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\nxref\n0 1\n0000000000 65535 f \ntrailer\n<< /Size 1 /Root 1 0 R >>\nstartxref\n45\n%%EOF\n';
  return new TextEncoder().encode(txt);
}

function buildValidZip(entryName: string, contentText: string): Uint8Array {
  const enc = new TextEncoder();
  const nameBytes = enc.encode(entryName);
  const content = enc.encode(contentText);
  const crc = computeCrc32(content);

  const local = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(8, 0, true);
  lv.setUint32(14, crc, true);
  lv.setUint32(18, content.length, true);
  lv.setUint32(22, content.length, true);
  lv.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);

  const cdOffset = local.length + content.length;
  const cd = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(cd.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint32(16, crc, true);
  cv.setUint32(20, content.length, true);
  cv.setUint32(24, content.length, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint32(42, 0, true);
  cd.set(nameBytes, 46);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, cd.length, true);
  ev.setUint32(16, cdOffset, true);

  const out = new Uint8Array(cdOffset + cd.length + eocd.length);
  out.set(local, 0);
  out.set(content, local.length);
  out.set(cd, cdOffset);
  out.set(eocd, cdOffset + cd.length);
  return out;
}

const noopControl: ScanControl = {
  isCancelled: () => false,
  waitIfPaused: async () => {},
};

async function testCompleteFilesAndCrossChunkBoundaries() {
  const disk = new Uint8Array(12288); // 12 KB raw image
  const png = buildValidPng();
  const jpg = buildValidJpegWithStuffing();
  const pdf = buildValidPdf();
  const zip = buildValidZip('notes.txt', 'hello zip archive');
  const docx = buildValidZip('word/document.xml', '<w:document/>');
  const txt = new TextEncoder().encode(
    'Recovered text sector block with multiple words, spacing, punctuation, and enough entropy to pass conservative text-candidate detection cleanly without false positives.'
  );

  // Place files intentionally crossing 512-byte chunk boundaries!
  const pngOffset = 509; // crosses 512
  const jpgOffset = 1022; // crosses 1024
  const pdfOffset = 2046; // crosses 2048
  const zipOffset = 3070; // crosses 3072
  const docxOffset = 4094; // crosses 4096
  const txtOffset = 6144; // sector aligned (12 * 512)

  disk.set(png, pngOffset);
  disk.set(jpg, jpgOffset);
  disk.set(pdf, pdfOffset);
  disk.set(zip, zipOffset);
  disk.set(docx, docxOffset);
  disk.set(txt, txtOffset);

  const findings: RecoveredFileEntry[] = [];

  const finalProgress = await runDiskImageScan(
    makeBufferSource('cross_chunk_test.img', disk),
    DEFAULT_SCAN_SETTINGS,
    {
      onProgress: () => {},
      onFinding: (f) => findings.push(f),
      onDone: () => {},
    },
    noopControl,
    { chunkSizeBytesOverride: 512, progressIntervalMs: 0 }
  );

  assert.equal(finalProgress.status, 'completed');
  assert.equal(findings.length, 6, `Expected 6 findings, got ${findings.length}`);

  const [fPng, fJpg, fPdf, fZip, fDocx, fTxt] = findings;

  assert.equal(fPng.type, 'PNG');
  assert.equal(fPng.startOffset, pngOffset);
  assert.equal(fPng.endOffset, pngOffset + png.length);
  assert.equal(fPng.size, png.length);
  assert.equal(fPng.validationStatus, 'Valid Structure');
  assert.equal(fPng.confidence, 'High');

  assert.equal(fJpg.type, 'JPG');
  assert.equal(fJpg.startOffset, jpgOffset);
  assert.equal(fJpg.endOffset, jpgOffset + jpg.length);
  assert.equal(fJpg.size, jpg.length);
  assert.equal(fJpg.validationStatus, 'Valid Structure');

  assert.equal(fPdf.type, 'PDF');
  assert.equal(fPdf.startOffset, pdfOffset);
  assert.equal(fPdf.endOffset, pdfOffset + pdf.length);
  assert.equal(fPdf.size, pdf.length);
  assert.equal(fPdf.confidence, 'High');

  assert.equal(fZip.type, 'ZIP');
  assert.equal(fZip.startOffset, zipOffset);
  assert.equal(fZip.endOffset, zipOffset + zip.length);
  assert.equal(fZip.size, zip.length);

  assert.equal(fDocx.type, 'DOCX');
  assert.equal(fDocx.startOffset, docxOffset);
  assert.equal(fDocx.endOffset, docxOffset + docx.length);
  assert.equal(fDocx.size, docx.length);

  assert.equal(fTxt.type, 'TXT');
  assert.equal(fTxt.startOffset, txtOffset);
  assert.equal(fTxt.endOffset, null);
  assert.equal(fTxt.size, null);
  assert.equal(fTxt.validationStatus, 'Text Candidate');
  assert.equal(fTxt.confidence, 'Candidate');
  assert.equal(fTxt.sliceEndOffset, txtOffset + txt.length);

  console.log('✓ Complete files, cross-chunk boundaries, exact offsets, and duplicate prevention passed');
}

async function testInvalidSignaturesRejectedAndIncompleteHandled() {
  const disk = new Uint8Array(6144);

  // 1. Invalid PNG (magic bytes, but corrupted IHDR CRC)
  const badPng = buildValidPng();
  badPng[30] ^= 0xff; // corrupt CRC
  disk.set(badPng, 200);

  // 2. Invalid JPEG marker (FF D8 FF 99)
  disk.set([0xff, 0xd8, 0xff, 0x99, 0x00, 0x10], 400);

  // 3. Invalid PDF version (%PDF-9.9)
  disk.set(new TextEncoder().encode('%PDF-9.9\n'), 600);

  // 4. Invalid ZIP (zero filename length)
  disk.set([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00], 800);

  // 5. Incomplete / Truncated PNG (valid IHDR, no IEND)
  const validPng = buildValidPng();
  const truncatedPng = validPng.subarray(0, 45);
  disk.set(truncatedPng, 1500);

  // 6. Incomplete / Truncated JPEG (valid SOI+APP0+SOS, no FF D9)
  const validJpg = buildValidJpegWithStuffing();
  const truncatedJpg = validJpg.subarray(0, validJpg.length - 4);
  disk.set(truncatedJpg, 2500);

  // 7. Incomplete / Truncated PDF (valid header, no %%EOF)
  disk.set(new TextEncoder().encode('%PDF-1.5\n1 0 obj\n<< /Type /Catalog >>\n'), 3500);

  const findings: RecoveredFileEntry[] = [];
  await runDiskImageScan(
    makeBufferSource('invalid_and_incomplete.img', disk),
    DEFAULT_SCAN_SETTINGS,
    {
      onProgress: () => {},
      onFinding: (f) => findings.push(f),
      onDone: () => {},
    },
    noopControl,
    { chunkSizeBytesOverride: 512, progressIntervalMs: 0 }
  );

  // Invalid signatures (200, 400, 600, 800) must be rejected; only 3 incomplete files (1500, 2500, 3500) should remain
  assert.equal(findings.length, 3, `Expected 3 incomplete findings, got ${findings.length}`);
  for (const item of findings) {
    assert.equal(item.status, 'detected_only');
    assert.equal(item.validationStatus, 'Incomplete / Truncated');
    assert.equal(item.endOffset, null);
    assert.equal(item.size, null);
    assert.equal(item.confidence, 'Low');
  }
  assert.equal(findings[0].type, 'PNG');
  assert.equal(findings[0].startOffset, 1500);
  assert.equal(findings[1].type, 'JPG');
  assert.equal(findings[1].startOffset, 2500);
  assert.equal(findings[2].type, 'PDF');
  assert.equal(findings[2].startOffset, 3500);

  console.log('✓ Invalid signature rejection and incomplete file handling passed');
}

async function testPauseResumeAndCancel() {
  const disk = new Uint8Array(32768);
  disk.set(buildValidPng(), 200);

  let cancelled = false;
  let paused = false;
  let sawPaused = false;
  let sawResumed = false;

  const findings: RecoveredFileEntry[] = [];
  const control: ScanControl = {
    isCancelled: () => cancelled,
    waitIfPaused: async (onState) => {
      if (!paused) return;
      onState?.(true);
      sawPaused = true;
      await new Promise((r) => setTimeout(r, 25));
      paused = false;
      onState?.(false);
      sawResumed = true;
    },
  };

  let chunkCounter = 0;
  const result = await runDiskImageScan(
    makeBufferSource('pause_cancel.img', disk),
    DEFAULT_SCAN_SETTINGS,
    {
      onProgress: (p) => {
        chunkCounter++;
        if (chunkCounter === 2 && !sawPaused) {
          paused = true;
        }
        if (p.bytesScanned >= 4096 && sawResumed) {
          cancelled = true;
        }
      },
      onFinding: (f) => findings.push(f),
      onDone: () => {},
    },
    control,
    { chunkSizeBytesOverride: 512, progressIntervalMs: 0 }
  );

  assert.equal(sawPaused, true);
  assert.equal(sawResumed, true);
  assert.equal(result.status, 'cancelled');
  assert.equal(findings.length, 1);

  console.log('✓ Pause, resume, and scan cancellation passed');
}

async function main() {
  await testCompleteFilesAndCrossChunkBoundaries();
  await testInvalidSignaturesRejectedAndIncompleteHandled();
  await testPauseResumeAndCancel();
  console.log('ALL STAGE 3 SCANNER ENGINE TESTS PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
