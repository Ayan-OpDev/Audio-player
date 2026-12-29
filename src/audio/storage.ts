import { AudioTrack, EqPreset, RetuneMode, VisualizerSettings } from './types';

const DB_NAME = 'aether-audio-offline-db';
const DB_VERSION = 2;
const TRACK_STORE = 'tracks';
const BLOB_STORE = 'blobs';
const META_STORE = 'meta';
const FOLDER_HANDLE_KEY = 'linked-music-folder';

const STORAGE_KEYS = {
  customEq: 'aether.customEqPresets.v1',
  eqGains: 'aether.eqGains.v1',
  eqPresetId: 'aether.eqPresetId.v1',
  preampDb: 'aether.preampDb.v1',
  activeModId: 'aether.activeModId.v1',
  modIntensity: 'aether.modIntensity.v1',
  rainOverlay: 'aether.rainOverlay.v1',
  reverbOverlay: 'aether.reverbOverlay.v1',
  retuneMode: 'aether.retuneMode.v1',
  volume: 'aether.volume.v1',
  visualizer: 'aether.visualizer.v1',
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TRACK_STORE)) {
        db.createObjectStore(TRACK_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveLocalTrack(track: AudioTrack, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TRACK_STORE, BLOB_STORE], 'readwrite');
    tx.objectStore(TRACK_STORE).put(track);
    tx.objectStore(BLOB_STORE).put(blob, track.id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save track'));
    };
  });
}

export async function loadLocalTracks(): Promise<AudioTrack[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(TRACK_STORE, 'readonly');
      const req = tx.objectStore(TRACK_STORE).getAll();
      req.onsuccess = () => {
        db.close();
        const items = (req.result as AudioTrack[]) ?? [];
        items.sort((a, b) => a.addedAt - b.addedAt);
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to load tracks'));
      };
    });
  } catch {
    return [];
  }
}

export async function loadTrackBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(trackId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as Blob) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteLocalTrack(trackId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TRACK_STORE, BLOB_STORE], 'readwrite');
    tx.objectStore(TRACK_STORE).delete(trackId);
    tx.objectStore(BLOB_STORE).delete(trackId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete track'));
    };
  });
}

export async function clearLocalTracks(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TRACK_STORE, BLOB_STORE], 'readwrite');
    tx.objectStore(TRACK_STORE).clear();
    tx.objectStore(BLOB_STORE).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear tracks'));
    };
  });
}

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put(handle, FOLDER_HANDLE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save folder reference'));
    };
  });
}

export async function loadDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get(FOLDER_HANDLE_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as FileSystemDirectoryHandle) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

export async function clearDirectoryHandle(): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).delete(FOLDER_HANDLE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota failures
  }
}

export interface PersistedPreferences {
  customEqPresets: EqPreset[];
  eqGains: number[];
  eqPresetId: string;
  preampDb: number;
  activeModId: string;
  modIntensity: number;
  rainOverlay: number;
  reverbOverlay: number;
  retuneMode: RetuneMode;
  volume: number;
  visualizer: VisualizerSettings;
}

export const DEFAULT_VISUALIZER: VisualizerSettings = {
  mode: 'circular',
  sensitivity: 1.15,
  bassShake: true,
  shakeStrength: 0.65,
  ecoMode: false,
};

export function loadPreferences(): PersistedPreferences {
  return {
    customEqPresets: safeReadJson<EqPreset[]>(STORAGE_KEYS.customEq, []),
    eqGains: safeReadJson<number[]>(STORAGE_KEYS.eqGains, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    eqPresetId: safeReadJson<string>(STORAGE_KEYS.eqPresetId, 'flat'),
    preampDb: safeReadJson<number>(STORAGE_KEYS.preampDb, 0),
    activeModId: safeReadJson<string>(STORAGE_KEYS.activeModId, 'normal'),
    modIntensity: safeReadJson<number>(STORAGE_KEYS.modIntensity, 1.0),
    rainOverlay: safeReadJson<number>(STORAGE_KEYS.rainOverlay, 0),
    reverbOverlay: safeReadJson<number>(STORAGE_KEYS.reverbOverlay, 0),
    retuneMode: safeReadJson<RetuneMode>(STORAGE_KEYS.retuneMode, '432'),
    volume: safeReadJson<number>(STORAGE_KEYS.volume, 0.78),
    visualizer: {
      ...DEFAULT_VISUALIZER,
      ...safeReadJson<Partial<VisualizerSettings>>(STORAGE_KEYS.visualizer, {}),
    },
  };
}

export function savePreferences(prefs: Partial<PersistedPreferences>): void {
  if (prefs.customEqPresets !== undefined)
    safeWriteJson(STORAGE_KEYS.customEq, prefs.customEqPresets);
  if (prefs.eqGains !== undefined) safeWriteJson(STORAGE_KEYS.eqGains, prefs.eqGains);
  if (prefs.eqPresetId !== undefined) safeWriteJson(STORAGE_KEYS.eqPresetId, prefs.eqPresetId);
  if (prefs.preampDb !== undefined) safeWriteJson(STORAGE_KEYS.preampDb, prefs.preampDb);
  if (prefs.activeModId !== undefined) safeWriteJson(STORAGE_KEYS.activeModId, prefs.activeModId);
  if (prefs.modIntensity !== undefined) safeWriteJson(STORAGE_KEYS.modIntensity, prefs.modIntensity);
  if (prefs.rainOverlay !== undefined) safeWriteJson(STORAGE_KEYS.rainOverlay, prefs.rainOverlay);
  if (prefs.reverbOverlay !== undefined) safeWriteJson(STORAGE_KEYS.reverbOverlay, prefs.reverbOverlay);
  if (prefs.retuneMode !== undefined) safeWriteJson(STORAGE_KEYS.retuneMode, prefs.retuneMode);
  if (prefs.volume !== undefined) safeWriteJson(STORAGE_KEYS.volume, prefs.volume);
  if (prefs.visualizer !== undefined) safeWriteJson(STORAGE_KEYS.visualizer, prefs.visualizer);
}
