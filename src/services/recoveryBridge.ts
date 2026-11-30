export interface PhysicalDeviceDescriptor {
  deviceId: string;
  label: string;
  capacityBytes: number;
  busType: 'USB' | 'NVMe' | 'SATA' | 'Unknown';
  readOnlySupported: boolean;
}

export interface RecoveryEngineCapabilities {
  engineMode: 'browser-file-api' | 'native-desktop-bridge';
  rawPhysicalSectorAccess: boolean;
  supportsStreamingDiskImages: boolean;
  supportsAccessibleFolderScan: boolean;
  limitationNotice: string;
}

/**
 * Architectural bridge interface allowing a future native desktop runtime
 * (Electron, Tauri, or local privileged service over IPC/WebSocket)
 * to supply raw block-device sector streams while keeping the exact same
 * UI, carving pipeline, and preview components.
 */
export interface RecoveryEngineBridge {
  getCapabilities(): RecoveryEngineCapabilities;
  listPhysicalDevices(): Promise<PhysicalDeviceDescriptor[]>;
}

class BrowserSandboxBridge implements RecoveryEngineBridge {
  getCapabilities(): RecoveryEngineCapabilities {
    return {
      engineMode: 'browser-file-api',
      rawPhysicalSectorAccess: false,
      supportsStreamingDiskImages: true,
      supportsAccessibleFolderScan: true,
      limitationNotice:
        'Browser security sandboxes prevent direct raw block-device reads (such as \\\\.\\PhysicalDrive1 or /dev/sdb). Use a raw disk image (.img, .dd, .raw) for sector-level signature carving, or select accessible files from a mounted drive for header inspection.',
    };
  }

  async listPhysicalDevices(): Promise<PhysicalDeviceDescriptor[]> {
    // Browsers cannot enumerate raw physical USB block devices without a native helper daemon.
    return [];
  }
}

export const recoveryBridge: RecoveryEngineBridge = new BrowserSandboxBridge();
