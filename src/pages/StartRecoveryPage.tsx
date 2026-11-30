import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  FileCode2,
  FolderOpen,
  HardDrive,
  Info,
  Play,
  ShieldAlert,
  Upload,
  Usb,
} from 'lucide-react';
import { recoveryBridge } from '../services/recoveryBridge';
import { ScanMode, ScanSettings } from '../types/recovery';
import {
  DISK_IMAGE_EXTENSIONS,
  formatBytes,
  isDiskImageFile,
} from '../utils/formatters';
import { createDiagnosticDiskImage } from '../utils/sampleImageGenerator';

interface StartRecoveryPageProps {
  initialMode: ScanMode;
  settings: ScanSettings;
  onStartDiskImageScan: (file: File) => void;
  onStartAccessibleFilesScan: (files: File[]) => void;
  onOpenSettings: () => void;
}

export function StartRecoveryPage({
  initialMode,
  settings,
  onStartDiskImageScan,
  onStartAccessibleFilesScan,
  onOpenSettings,
}: StartRecoveryPageProps) {
  const [mode, setMode] = useState<ScanMode>(initialMode);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isBuildingSample, setIsBuildingSample] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const capabilities = recoveryBridge.getCapabilities();
  const enabledSignatureCount = Object.values(settings.enabledTypes).filter(Boolean).length;

  const validateAndSelectDiskImage = (file: File | undefined) => {
    setError(null);
    if (!file) return;

    if (file.size === 0) {
      setError(`The selected file "${file.name}" is empty (0 bytes) and cannot be scanned.`);
      setSelectedImage(null);
      return;
    }

    if (!isDiskImageFile(file.name)) {
      setError(
        `Unsupported disk image format for "${file.name}". Please select a raw image file (${DISK_IMAGE_EXTENSIONS.join(
          ', '
        )}), or switch to "USB Drive / Accessible Files" to inspect standard files.`
      );
      setSelectedImage(null);
      return;
    }

    setSelectedImage(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (mode !== 'disk-image') return;
    const file = e.dataTransfer.files?.[0];
    validateAndSelectDiskImage(file);
  };

  const handleAccessibleSelection = (fileList: FileList | null) => {
    setError(null);
    if (!fileList || fileList.length === 0) return;
    const list = Array.from(fileList).filter((f) => f.size > 0);
    if (list.length === 0) {
      setError('All selected files are 0 bytes or unreadable.');
      setSelectedFiles([]);
      return;
    }
    setSelectedFiles(list);
  };

  const handleCreateDiagnosticSample = async () => {
    setError(null);
    setIsBuildingSample(true);
    try {
      const sampleFile = await createDiagnosticDiskImage();
      setMode('disk-image');
      setSelectedImage(sampleFile);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate diagnostic sample disk image.'
      );
    } finally {
      setIsBuildingSample(false);
    }
  };

  const handleBeginScan = () => {
    setError(null);
    if (enabledSignatureCount === 0) {
      setError('All file signatures are currently disabled in Settings. Enable at least one format.');
      return;
    }
    if (mode === 'disk-image') {
      if (!selectedImage) {
        setError('Select a valid disk image (.img, .dd, .raw, .iso, .bin) before starting.');
        return;
      }
      onStartDiskImageScan(selectedImage);
    } else {
      if (selectedFiles.length === 0) {
        setError('Select one or more accessible files or a USB folder to inspect.');
        return;
      }
      onStartAccessibleFilesScan(selectedFiles);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Start Recovery</h1>
          <p className="mt-1 text-sm text-slate-400">
            Choose raw disk-image carving or accessible USB file header verification.
          </p>
        </div>

        {/* Mode Segmented Switch */}
        <div
          className="inline-flex rounded-lg border border-slate-800 bg-[#0C1424] p-1"
          role="tablist"
          aria-label="Recovery input mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'disk-image'}
            onClick={() => {
              setMode('disk-image');
              setError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'disk-image'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
            Disk Image (.img, .dd, .raw)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'accessible-files'}
            onClick={() => {
              setMode('accessible-files');
              setError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'accessible-files'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Usb className="h-3.5 w-3.5" aria-hidden="true" />
            USB Drive / Accessible Files
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <div>{error}</div>
        </div>
      )}

      {mode === 'disk-image' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Dropzone & Selection */}
          <div className="space-y-4 lg:col-span-8">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                isDragging
                  ? 'border-cyan-400 bg-cyan-500/10'
                  : 'border-slate-700/80 bg-[#0C1424] hover:border-slate-600'
              }`}
            >
              <Upload className="mx-auto h-10 w-10 text-cyan-400" aria-hidden="true" />
              <h2 className="mt-4 text-base font-semibold text-white">
                Select or Drop a Disk Image File
              </h2>
              <p className="mt-1.5 text-xs text-slate-400">
                Supported formats: <span className="font-mono text-slate-300">.img, .dd, .raw, .iso, .bin</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Streamed locally in {settings.chunkSizeMB} MB chunks via Web Worker — never uploaded.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  Browse Disk Image
                </button>
                <button
                  type="button"
                  onClick={handleCreateDiagnosticSample}
                  disabled={isBuildingSample}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#060B14] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white disabled:opacity-50"
                >
                  <FileCode2 className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  {isBuildingSample ? 'Building Sample .img...' : 'Load Diagnostic Test Image (.img)'}
                </button>
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept=".img,.dd,.raw,.iso,.bin"
                className="hidden"
                onChange={(e) => {
                  validateAndSelectDiskImage(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {selectedImage && (
              <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-cyan-400">Ready for Carving</div>
                    <div className="mt-1 truncate text-base font-semibold text-white">
                      {selectedImage.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 tabular-nums">
                      <span>Size: {formatBytes(selectedImage.size)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Exact bytes: {selectedImage.size.toLocaleString()}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Alignment:{' '}
                        {settings.sectorAlignedOnly ? '512-byte sectors' : 'Byte-by-byte deep scan'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleBeginScan}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Begin Signature Scan
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Active Profile Sidebar */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Active Engine Profile</h3>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                >
                  Adjust
                </button>
              </div>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-400">Enabled Signatures</dt>
                  <dd className="font-mono text-slate-200 tabular-nums">
                    {enabledSignatureCount} / 6 formats
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Streaming Chunk Size</dt>
                  <dd className="font-mono text-slate-200 tabular-nums">{settings.chunkSizeMB} MB</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Max Carve Window</dt>
                  <dd className="font-mono text-slate-200 tabular-nums">{settings.maxCarveSizeMB} MB</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Sector Alignment</dt>
                  <dd className="text-slate-200">
                    {settings.sectorAlignedOnly ? '512-byte strict' : 'Full byte scan'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#080F1D] p-5 text-xs leading-relaxed text-slate-400 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-slate-200">
                <Info className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                About Diagnostic Test Image
              </div>
              <p>
                Loading the diagnostic test image builds a genuine 512 KB raw binary{' '}
                <span className="font-mono text-slate-300">.img</span> locally in memory with real
                PNG, JPG, PDF, TXT, DOCX, and ZIP byte payloads plus a truncated JPG header, then
                executes the exact same Web Worker signature carver on it.
              </p>
            </div>
          </aside>
        </div>
      ) : (
        /* USB Drive / Accessible Files Mode */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
                <div className="space-y-1.5 text-xs leading-relaxed text-amber-100">
                  <h2 className="text-sm font-semibold text-amber-50">
                    Browser Sandbox Boundary: Logical Files vs. Raw Physical Sectors
                  </h2>
                  <p className="text-amber-200/90">{capabilities.limitationNotice}</p>
                  <p className="text-amber-200/90">
                    Using this mode inspects <strong>accessible files or folders</strong> from a
                    mounted USB drive to verify true magic-byte headers, detect truncated trailers,
                    and safely copy undamaged files off the drive. It does{' '}
                    <strong>not</strong> claim raw physical-sector access.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-8 text-center">
              <Usb className="mx-auto h-10 w-10 text-cyan-400" aria-hidden="true" />
              <h2 className="mt-4 text-base font-semibold text-white">
                Inspect Accessible Files or USB Folder
              </h2>
              <p className="mt-1.5 text-xs text-slate-400">
                Select files or an entire mounted USB directory to validate file signatures and
                extract intact copies.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => filesInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500"
                >
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  Select Accessible Files
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#060B14] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white"
                >
                  <Usb className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  Select USB Folder
                </button>
              </div>

              <input
                ref={filesInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleAccessibleSelection(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                // @ts-expect-error webkitdirectory is supported in Chromium/Firefox/Safari for folder selection
                webkitdirectory=""
                className="hidden"
                onChange={(e) => {
                  handleAccessibleSelection(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {selectedFiles.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-xs font-medium text-cyan-400">
                      Accessible Files Queued
                    </div>
                    <div className="mt-1 text-base font-semibold text-white tabular-nums">
                      {selectedFiles.length} file{selectedFiles.length === 1 ? '' : 's'} selected
                    </div>
                    <div className="mt-1 text-xs text-slate-400 tabular-nums">
                      Total size:{' '}
                      {formatBytes(selectedFiles.reduce((acc, f) => acc + f.size, 0))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleBeginScan}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-500 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Analyze Accessible Files
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Native Desktop Upgrade Path & USB Imaging Instructions */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-800 bg-[#0C1424] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Cpu className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                Native Engine Bridge
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Engine mode: <span className="font-mono text-slate-200">{capabilities.engineMode}</span>
              </p>
              <p className="text-xs leading-relaxed text-slate-400">
                USB Rescue AI is architected behind a device-bridge abstraction so a native
                desktop helper (Tauri / Electron / Rust) can attach raw block-device streams in a
                future desktop release.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#080F1D] p-5 space-y-2.5 text-xs text-slate-400">
              <h3 className="font-semibold text-slate-200">
                How to Image a USB Drive Safely
              </h3>
              <p>1. Stop writing any new files to the USB drive immediately.</p>
              <p>
                2. Capture a raw read-only image to your internal drive using{' '}
                <span className="font-mono text-slate-300">ddrescue</span>,{' '}
                <span className="font-mono text-slate-300">FTK Imager</span>, or{' '}
                <span className="font-mono text-slate-300">dd if=/dev/rdiskN of=usb.img</span>.
              </p>
              <p>3. Switch to the Disk Image tab above and scan that .img or .dd file.</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
