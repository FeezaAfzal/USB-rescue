import { AlertTriangle, Cpu, HardDrive, Lock, ShieldCheck } from 'lucide-react';
import { UsbRescueLogo } from '../components/Layout';
import { AppPage } from '../types/recovery';

interface AboutPageProps {
  onNavigate: (page: AppPage) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <UsbRescueLogo className="h-9 w-9 shrink-0" />
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">About USB Rescue AI</h1>
            <p className="text-xs text-slate-400">
              Local browser-based binary signature carving and safe recovery utility
            </p>
          </div>
        </div>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-300">
          USB Rescue AI is designed to help recover lost or deleted files from USB storage images
          using deterministic file-signature detection and boundary reconstruction directly inside
          your browser. Every byte read, carved, previewed, and exported remains strictly on your
          machine.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Lock className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            Privacy &amp; Read-Only Guarantee
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-400">
            <li>
              • All disk-image scanning executes inside an isolated client-side Web Worker using
              the Browser File API.
            </li>
            <li>
              • No disk images, carved files, filenames, or scan history records are ever uploaded
              to external servers.
            </li>
            <li>
              • Source disk images are opened strictly read-only via byte slicing and are never
              modified or overwritten.
            </li>
            <li>
              • Recovered files are never executed inside the application; previews use safe,
              read-only memory views.
            </li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Cpu className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            Browser Capabilities &amp; Native Upgrade Path
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            Standard web browsers enforce strict OS sandboxing and do not grant direct access to
            raw physical block devices (such as <span className="font-mono text-slate-300">\\.\PhysicalDrive1</span> or{' '}
            <span className="font-mono text-slate-300">/dev/sdb</span>). USB Rescue AI never
            falsely claims physical-sector access when running in the browser.
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            The scanning pipeline communicates through a dedicated device-bridge interface so a
            future native desktop companion (Electron, Tauri, or Rust daemon) can stream raw USB
            sectors directly into the exact same carving and inspection UI.
          </p>
        </section>
      </div>

      {/* Critical USB Recovery Instructions */}
      <section className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-amber-100">
          <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
          Why You Must Never Write Recovered Files Back to the Source USB Drive
        </div>
        <p className="text-xs leading-relaxed text-amber-200/90">
          When a file is deleted or a USB drive is quick-formatted, the operating system removes
          directory entries and marks those data clusters as available for reuse. Writing newly
          recovered files—or saving any new data—onto the same USB drive can immediately overwrite
          those unallocated clusters, permanently destroying other recoverable files. Always export
          recovered files to a separate internal drive or different storage medium.
        </p>
      </section>

      <section className="rounded-xl border border-slate-800 bg-[#0C1424] p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <HardDrive className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          Recommended Recovery Workflow
        </div>
        <ol className="space-y-2.5 text-xs leading-relaxed text-slate-300">
          <li>
            <span className="font-semibold text-white">1. Freeze the USB Drive:</span> Unmount or
            avoid writing anything further to the affected USB flash drive.
          </li>
          <li>
            <span className="font-semibold text-white">2. Acquire a Raw Image:</span> Create a
            sector-by-sector <span className="font-mono text-cyan-300">.img</span> or{' '}
            <span className="font-mono text-cyan-300">.dd</span> copy on your main computer using
            tools such as <span className="font-mono">ddrescue</span>,{' '}
            <span className="font-mono">FTK Imager</span>, or{' '}
            <span className="font-mono">Win32 Disk Imager</span>.
          </li>
          <li>
            <span className="font-semibold text-white">3. Carve &amp; Validate:</span> Open the
            raw image in <span className="text-cyan-300">Start Recovery</span>. Review whether each
            finding is marked <span className="text-emerald-400">Reconstructed</span> (intact
            boundary verified) or <span className="text-amber-400">Detected Only</span> (header
            found without complete trailer).
          </li>
          <li>
            <span className="font-semibold text-white">4. Preview &amp; Export Safely:</span>{' '}
            Inspect previews where supported and export verified files to a safe local folder.
          </li>
        </ol>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('start-recovery')}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Open Start Recovery
          </button>
        </div>
      </section>
    </div>
  );
}
