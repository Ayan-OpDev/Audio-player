import { NativeFolderTrackRaw } from './nativeFolder';
import { extractTrackMetadataFromFilename } from './presets';
import { AudioTrack } from './types';

export const AUDIO_EXT_REGEX = /\.(mp3|wav|flac|ogg|m4a|aac|opus|webm|wma)$/i;

export function isSupportedAudioFile(name: string, mimeType = ''): boolean {
  if (mimeType && mimeType.startsWith('audio/')) return true;
  return AUDIO_EXT_REGEX.test(name);
}

export function getParentSubfolder(relativePath: string): string | undefined {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const parts = normalized.split('/');
  if (parts.length <= 2) return undefined; // root folder + filename
  return parts.slice(1, -1).join(' / ');
}

export function hasDirectoryPickerSupport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export interface ScannedFolderEntry {
  track: AudioTrack;
  handle?: FileSystemFileHandle;
  file?: File;
  streamUrl?: string;
}

/**
 * Recursively scans a FileSystemDirectoryHandle for supported audio files
 * WITHOUT reading file bytes into RAM (zero-copy handle references only).
 */
export async function scanDirectoryHandle(
  rootHandle: FileSystemDirectoryHandle,
  maxDepth = 5
): Promise<{ entries: ScannedFolderEntry[]; totalBytes: number }> {
  const entries: ScannedFolderEntry[] = [];
  let totalBytes = 0;

  const walk = async (dir: FileSystemDirectoryHandle, prefix: string, depth: number) => {
    if (depth > maxDepth) return;
    // TypeScript DOM lib typing for directory async iterator
    const iter = (dir as unknown as { values: () => AsyncIterable<FileSystemHandle> }).values();
    for await (const entry of iter) {
      if (entry.kind === 'directory') {
        await walk(entry as FileSystemDirectoryHandle, `${prefix}/${entry.name}`, depth + 1);
      } else if (entry.kind === 'file') {
        const fileHandle = entry as FileSystemFileHandle;
        if (!isSupportedAudioFile(entry.name)) continue;
        try {
          const file = await fileHandle.getFile();
          const relPath = `${prefix}/${entry.name}`;
          const meta = extractTrackMetadataFromFilename(entry.name);
          const subfolder = getParentSubfolder(relPath);
          const id = `folder:${relPath}`;
          totalBytes += file.size;
          entries.push({
            handle: fileHandle,
            track: {
              id,
              title: meta.title,
              artist: meta.artist,
              duration: 0,
              sizeBytes: file.size,
              mimeType: file.type || 'audio/mpeg',
              source: 'folder',
              addedAt: file.lastModified || Date.now(),
              formatLabel: meta.formatLabel,
              subfolder,
            },
          });
        } catch {
          // Skip unreadable files without breaking the folder scan
        }
      }
    }
  };

  await walk(rootHandle, rootHandle.name, 0);
  entries.sort((a, b) => a.track.title.localeCompare(b.track.title));
  return { entries, totalBytes };
}

/**
 * Fallback scanner for browsers using <input webkitdirectory multiple />.
 * Keeps lightweight File references in memory without duplicating blobs into IndexedDB.
 */
export function scanFileListAsFolder(fileList: FileList | File[]): {
  folderName: string;
  entries: ScannedFolderEntry[];
  totalBytes: number;
} {
  const files = Array.from(fileList);
  const entries: ScannedFolderEntry[] = [];
  let totalBytes = 0;
  let folderName = 'Music Folder';

  for (const file of files) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (folderName === 'Music Folder' && rel.includes('/')) {
      folderName = rel.split('/')[0] || 'Music Folder';
    }
    if (!isSupportedAudioFile(file.name, file.type)) continue;
    const meta = extractTrackMetadataFromFilename(file.name);
    const subfolder = getParentSubfolder(rel);
    totalBytes += file.size;
    entries.push({
      file,
      track: {
        id: `folder:${rel}`,
        title: meta.title,
        artist: meta.artist,
        duration: 0,
        sizeBytes: file.size,
        mimeType: file.type || 'audio/mpeg',
        source: 'folder',
        addedAt: file.lastModified || Date.now(),
        formatLabel: meta.formatLabel,
        subfolder,
      },
    });
  }

  entries.sort((a, b) => a.track.title.localeCompare(b.track.title));
  return { folderName, entries, totalBytes };
}

/**
 * Converts native Android Storage Access Framework track records into ScannedFolderEntry items.
 * Zero-copy: keeps only lightweight metadata and same-origin streamUrl pointers.
 */
export function buildEntriesFromNativeTracks(rawTracks: NativeFolderTrackRaw[]): {
  entries: ScannedFolderEntry[];
  totalBytes: number;
} {
  const entries: ScannedFolderEntry[] = [];
  let totalBytes = 0;

  for (const item of rawTracks) {
    if (!item || !item.name || !item.streamUrl) continue;
    const meta = extractTrackMetadataFromFilename(item.name);
    const size = Number.isFinite(item.sizeBytes) && item.sizeBytes > 0 ? item.sizeBytes : 0;
    totalBytes += size;
    entries.push({
      streamUrl: item.streamUrl,
      track: {
        id: item.id,
        title: meta.title,
        artist: meta.artist,
        duration: 0,
        sizeBytes: size,
        mimeType: item.mimeType || 'audio/mpeg',
        source: 'folder',
        addedAt: item.lastModified || Date.now(),
        formatLabel: meta.formatLabel,
        subfolder: item.subfolder || undefined,
      },
    });
  }

  entries.sort((a, b) => a.track.title.localeCompare(b.track.title));
  return { entries, totalBytes };
}

