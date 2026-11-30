import { runAccessibleFilesScan, runDiskImageScan, ScanControl } from '../engine/scannerEngine';
import { BinarySource, ScanSettings } from '../types/recoveryTypes';

interface StartDiskImageMessage {
  action: 'scan-disk-image';
  file: File;
  settings: ScanSettings;
}

interface StartAccessibleFilesMessage {
  action: 'scan-accessible-files';
  files: File[];
  settings: ScanSettings;
}

interface PauseMessage {
  action: 'pause';
}

interface ResumeMessage {
  action: 'resume';
}

interface CancelMessage {
  action: 'cancel';
}

type WorkerInMessage =
  | StartDiskImageMessage
  | StartAccessibleFilesMessage
  | PauseMessage
  | ResumeMessage
  | CancelMessage;

let cancelled = false;
let paused = false;
let resumeResolvers: Array<() => void> = [];

function toBinarySource(file: File): BinarySource {
  return {
    name: file.name,
    size: file.size,
    slice: (start: number, end: number) => file.slice(start, end).arrayBuffer(),
  };
}

const control: ScanControl = {
  isCancelled: () => cancelled,
  waitIfPaused: async (onPauseStateChange) => {
    if (!paused || cancelled) return;
    onPauseStateChange?.(true);
    while (paused && !cancelled) {
      await new Promise<void>((resolve) => {
        resumeResolvers.push(resolve);
      });
    }
    onPauseStateChange?.(false);
  },
};

self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;

  if (msg.action === 'cancel') {
    cancelled = true;
    paused = false;
    const resolvers = resumeResolvers;
    resumeResolvers = [];
    resolvers.forEach((r) => r());
    return;
  }

  if (msg.action === 'pause') {
    paused = true;
    return;
  }

  if (msg.action === 'resume') {
    paused = false;
    const resolvers = resumeResolvers;
    resumeResolvers = [];
    resolvers.forEach((r) => r());
    return;
  }

  cancelled = false;
  paused = false;
  resumeResolvers = [];

  const callbacks = {
    onProgress: (progress: unknown) => self.postMessage({ type: 'progress', progress }),
    onFinding: (entry: unknown) => self.postMessage({ type: 'finding', entry }),
    onDone: (progress: unknown) => self.postMessage({ type: 'done', progress }),
  };

  if (msg.action === 'scan-disk-image') {
    await runDiskImageScan(toBinarySource(msg.file), msg.settings, callbacks, control);
  } else if (msg.action === 'scan-accessible-files') {
    await runAccessibleFilesScan(
      msg.files.map(toBinarySource),
      msg.settings,
      callbacks,
      control
    );
  }
};
