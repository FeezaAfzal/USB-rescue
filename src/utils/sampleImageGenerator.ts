/**
 * Builds a real raw binary disk image (.img) containing genuine embedded files
 * separated by 512-byte sectors so users can test the Web Worker signature carver
 * even without a pre-captured USB image file on hand.
 */

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildUncompressedZip(entries: Array<{ name: string; content: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.content);
    const size = entry.content.length;

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // PK\x03\x04
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // Store (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, entry.content);

    // Central directory header (46 bytes + name)
    const cdHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // PK\x01\x02
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cdHeader.set(nameBytes, 46);

    centralParts.push(cdHeader);
    offset += localHeader.length + size;
  }

  const cdOffset = offset;
  const cdSize = centralParts.reduce((s, p) => s + p.length, 0);

  // End of Central Directory (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // PK\x05\x06
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + cdSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const p of localParts) {
    out.set(p, cursor);
    cursor += p.length;
  }
  for (const p of centralParts) {
    out.set(p, cursor);
    cursor += p.length;
  }
  out.set(eocd, cursor);
  return out;
}

async function renderSampleCanvasImage(mime: 'image/png' | 'image/jpeg', label: string, bg: string): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 480, 300);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 432, 252);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(44, 44, 392, 160);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(label, 64, 108);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px monospace';
    ctx.fillText('Carved from raw sector image (.img)', 64, 146);
    ctx.fillText('Integrity verified via header/footer', 64, 172);
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.92));
  if (!blob) return new Uint8Array();
  return new Uint8Array(await blob.arrayBuffer());
}

function buildValidSamplePdf(): Uint8Array {
  const encoder = new TextEncoder();
  const bodyObjects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    '4 0 obj\n<< /Length 138 >>\nstream\nBT\n/F1 18 Tf\n72 710 Td\n(USB Rescue AI - Recovered PDF Document) Tj\n0 -28 Td\n/F1 12 Tf\n(Reconstructed cleanly from raw sectors.) Tj\nET\nendstream\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of bodyObjects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${bodyObjects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${bodyObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return encoder.encode(pdf);
}

export async function createDiagnosticDiskImage(): Promise<File> {
  const encoder = new TextEncoder();

  const pngBytes = await renderSampleCanvasImage('image/png', 'IMG_RECOVERY_01.PNG', '#082f49');
  const jpgBytes = await renderSampleCanvasImage('image/jpeg', 'PHOTO_ARCHIVE_02.JPG', '#172554');
  const pdfBytes = buildValidSamplePdf();

  const txtBytes = encoder.encode(
    'USB Rescue AI Diagnostic Recovery Note\n' +
      '--------------------------------------\n' +
      'This plain-text sector block demonstrates contiguous UTF-8 text carving.\n' +
      'When filesystem allocation tables are damaged, unfragmented text clusters\n' +
      'can still be identified and exported safely without altering the source drive.\n'
  );

  const docxBytes = buildUncompressedZip([
    {
      name: '[Content_Types].xml',
      content: encoder.encode(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>'
      ),
    },
    {
      name: 'word/document.xml',
      content: encoder.encode(
        '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Recovered OOXML Document</w:t></w:r></w:p></w:body></w:document>'
      ),
    },
  ]);

  const zipBytes = buildUncompressedZip([
    {
      name: 'backup/manifest.txt',
      content: encoder.encode('Archived recovery bundle manifest\nCreated for signature test.\n'),
    },
    {
      name: 'backup/notes.csv',
      content: encoder.encode('sector,status\n512,ok\n4096,ok\n'),
    },
  ]);

  // Intentionally truncated JPG header without EOI to demonstrate honest detected_only reporting
  const truncatedJpg = new Uint8Array(1024);
  truncatedJpg.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01], 0);

  const payloads = [pngBytes, jpgBytes, pdfBytes, txtBytes, docxBytes, zipBytes, truncatedJpg];

  // Allocate a 512 KB raw disk image with sector-aligned gaps
  const totalImageSize = 512 * 1024;
  const imageBuffer = new Uint8Array(totalImageSize);

  // Write dummy MBR signature at sector 0
  imageBuffer[510] = 0x55;
  imageBuffer[511] = 0xaa;

  let sectorOffset = 4096; // Start at sector 8 (0x1000)
  for (const payload of payloads) {
    if (sectorOffset + payload.length + 2048 < totalImageSize) {
      imageBuffer.set(payload, sectorOffset);
      // Advance to next 4096-byte cluster boundary with gap
      sectorOffset += Math.ceil((payload.length + 2048) / 4096) * 4096;
    }
  }

  return new File([imageBuffer], 'usb_diagnostic_sample.img', {
    type: 'application/octet-stream',
  });
}
