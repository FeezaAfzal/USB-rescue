import { RotateCcw, Save } from 'lucide-react';
import { useState } from 'react';
import { FileTypeIcon } from '../components/FileTypeIcon';
import { RecoverableFileType, ScanSettings } from '../types/recovery';
import { SUPPORTED_SIGNATURES } from '../utils/formatters';

interface SettingsPageProps {
  settings: ScanSettings;
  onUpdateSettings: (next: ScanSettings) => void;
  onResetDefaults: () => void;
}

export function SettingsPage({
  settings,
  onUpdateSettings,
  onResetDefaults,
}: SettingsPageProps) {
  const [savedNotice, setSavedNotice] = useState(false);

  const applyChange = (next: ScanSettings) => {
    onUpdateSettings(next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const toggleType = (type: RecoverableFileType) => {
    applyChange({
      ...settings,
      enabledTypes: {
        ...settings.enabledTypes,
        [type]: !settings.enabledTypes[type],
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Settings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure signature carving rules, streaming memory limits, and export safety prompts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Saved locally
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              onResetDefaults();
              setSavedNotice(true);
              window.setTimeout(() => setSavedNotice(false), 1800);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0C1424] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Defaults
          </button>
        </div>
      </div>

      {/* Signature Filters */}
      <section className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-white">Enabled File Signatures</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Select which file signatures the Web Worker engine searches for during scans.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SUPPORTED_SIGNATURES.map((sig) => {
            const enabled = settings.enabledTypes[sig.type];
            return (
              <label
                key={sig.type}
                className={`flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-4 transition-colors ${
                  enabled
                    ? 'border-blue-500/40 bg-[#081224]'
                    : 'border-slate-800 bg-[#060B14] opacity-70'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <FileTypeIcon type={sig.type} className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-slate-100">{sig.label}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {sig.headerHex}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => toggleType(sig.type)}
                  className="mt-1 h-4 w-4 rounded border-slate-600 bg-[#060B14] text-blue-600 focus:ring-cyan-500"
                />
              </label>
            );
          })}
        </div>
      </section>

      {/* Engine Performance & Carving Parameters */}
      <section className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-white">Engine &amp; Carving Parameters</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Control memory footprint, sector alignment, and maximum forward boundary scan limits.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="chunk-size"
              className="block text-xs font-medium text-slate-200"
            >
              Streaming Chunk Read Size
            </label>
            <p className="mt-0.5 text-xs text-slate-400">
              Buffer size per Web Worker read iteration for large disk images.
            </p>
            <select
              id="chunk-size"
              value={settings.chunkSizeMB}
              onChange={(e) =>
                applyChange({
                  ...settings,
                  chunkSizeMB: Number(e.target.value) as 2 | 4 | 8,
                })
              }
              className="mt-2 w-full rounded-lg border border-slate-700 bg-[#060B14] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value={2}>2 MB (Lower memory)</option>
              <option value={4}>4 MB (Balanced default)</option>
              <option value={8}>8 MB (Faster sequential read)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="max-carve"
              className="block text-xs font-medium text-slate-200"
            >
              Maximum Carve Window Per File
            </label>
            <p className="mt-0.5 text-xs text-slate-400">
              Maximum forward distance searched for an end-of-file trailer when a header matches.
            </p>
            <select
              id="max-carve"
              value={settings.maxCarveSizeMB}
              onChange={(e) =>
                applyChange({
                  ...settings,
                  maxCarveSizeMB: Number(e.target.value) as 10 | 25 | 50,
                })
              }
              className="mt-2 w-full rounded-lg border border-slate-700 bg-[#060B14] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value={10}>10 MB</option>
              <option value={25}>25 MB (Recommended)</option>
              <option value={50}>50 MB (Large archives/PDFs)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="txt-min"
              className="block text-xs font-medium text-slate-200"
            >
              Minimum Plain-Text Run Length
            </label>
            <p className="mt-0.5 text-xs text-slate-400">
              Minimum contiguous printable UTF-8 bytes required to classify a sector run as TXT.
            </p>
            <select
              id="txt-min"
              value={settings.minTextLengthBytes}
              onChange={(e) =>
                applyChange({
                  ...settings,
                  minTextLengthBytes: Number(e.target.value) as 128 | 256 | 512,
                })
              }
              className="mt-2 w-full rounded-lg border border-slate-700 bg-[#060B14] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value={128}>128 bytes</option>
              <option value={256}>256 bytes</option>
              <option value={512}>512 bytes (Full sector)</option>
            </select>
          </div>

          <div className="space-y-4 pt-1">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={settings.sectorAlignedOnly}
                onChange={(e) =>
                  applyChange({ ...settings, sectorAlignedOnly: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#060B14] text-blue-600 focus:ring-cyan-500"
              />
              <div>
                <span className="block text-xs font-medium text-slate-200">
                  Strict 512-Byte Sector Alignment
                </span>
                <span className="mt-0.5 block text-xs text-slate-400">
                  Check file headers only on 512-byte sector boundaries for much faster scans on
                  large USB images.
                </span>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={settings.confirmBeforeRecovery}
                onChange={(e) =>
                  applyChange({ ...settings, confirmBeforeRecovery: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#060B14] text-blue-600 focus:ring-cyan-500"
              />
              <div>
                <span className="block text-xs font-medium text-slate-200">
                  Require Confirmation Before File Export
                </span>
                <span className="mt-0.5 block text-xs text-slate-400">
                  Display overwrite-prevention reminder and byte summary before downloading files.
                </span>
              </div>
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}
