export interface NativeFolderTrackRaw {
  id: string;
  name: string;
  subfolder?: string | null;
  mimeType: string;
  sizeBytes: number;
  lastModified: number;
  streamUrl: string;
}

export interface NativePickFolderResult {
  canceled?: boolean;
  exists?: boolean;
  needsPermission?: boolean;
  folderName?: string;
  treeUri?: string;
  totalBytes?: number;
  tracks?: NativeFolderTrackRaw[];
}

interface LocalFolderBridge {
  pickFolder(): Promise<NativePickFolderResult>;
  getSavedFolder(): Promise<NativePickFolderResult>;
  clearSavedFolder(): Promise<{ ok: boolean }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: { LocalFolder?: LocalFolderBridge };
  registerPlugin?: (name: string) => LocalFolderBridge;
}

let cachedBridge: LocalFolderBridge | null = null;

function getLocalFolderBridge(): LocalFolderBridge | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  if (!cap) return null;

  const isAndroidNative =
    (typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) &&
    (typeof cap.getPlatform !== 'function' || cap.getPlatform() === 'android');

  if (!isAndroidNative) {
    return null;
  }

  if (cachedBridge) return cachedBridge;

  if (cap.Plugins?.LocalFolder && typeof cap.Plugins.LocalFolder.pickFolder === 'function') {
    cachedBridge = cap.Plugins.LocalFolder;
    return cachedBridge;
  }

  if (typeof cap.registerPlugin === 'function') {
    cachedBridge = cap.registerPlugin('LocalFolder');
    return cachedBridge;
  }

  return null;
}

export function isNativeFolderAvailable(): boolean {
  return getLocalFolderBridge() !== null;
}

export async function pickNativeFolder(): Promise<NativePickFolderResult> {
  const bridge = getLocalFolderBridge();
  if (!bridge) throw new Error('Native folder picker unavailable');
  return bridge.pickFolder();
}

export async function loadSavedNativeFolder(): Promise<NativePickFolderResult> {
  const bridge = getLocalFolderBridge();
  if (!bridge) return { exists: false };
  return bridge.getSavedFolder();
}

export async function clearSavedNativeFolder(): Promise<void> {
  const bridge = getLocalFolderBridge();
  if (!bridge) return;
  await bridge.clearSavedFolder();
}
