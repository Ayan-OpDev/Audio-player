import { useMemo, useState } from 'react';
import {
  FolderOpen,
  HardDrive,
  Music,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Unlink,
} from 'lucide-react';
import { filterTracks, formatBytes, formatTime } from '../audio/presets';
import { AudioTrack, EngineTelemetry, LinkedFolderInfo } from '../audio/types';
import { PWAInstallButton } from './PWAInstallButton';

interface LibraryViewProps {
  tracks: AudioTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  telemetry: EngineTelemetry;
  ecoMode: boolean;
  linkedFolder: LinkedFolderInfo | null;
  isScanningFolder: boolean;
  onSelectTrack: (trackId: string, autoPlay?: boolean) => void;
  onSelectFolder: () => void;
  onRescanOrReconnectFolder: () => void;
  onDisconnectFolder: () => void;
  onRemoveTrack: (trackId: string) => void;
  onToggleEcoMode: () => void;
}

export function LibraryView({
  tracks,
  currentTrackId,
  isPlaying,
  telemetry,
  ecoMode,
  linkedFolder,
  isScanningFolder,
  onSelectTrack,
  onSelectFolder,
  onRescanOrReconnectFolder,
  onDisconnectFolder,
  onRemoveTrack,
  onToggleEcoMode,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => filterTracks(tracks, query), [tracks, query]);

  const folderTracks = tracks.filter((t) => t.source === 'folder');
  const legacyLocalTracks = tracks.filter((t) => t.source === 'local');
  const builtinCount = tracks.length - folderTracks.length - legacyLocalTracks.length;
  const legacyLocalBytes = legacyLocalTracks.reduce((acc, t) => acc + t.sizeBytes, 0);
  const folderBytes = folderTracks.reduce((acc, t) => acc + t.sizeBytes, 0);
  const storageDisplayBytes = linkedFolder ? folderBytes : legacyLocalBytes;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-[1160px] mx-auto space-y-6 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/8 pb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
              Offline Library
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Select a local music folder to stream MP3, WAV, FLAC, OGG, M4A, or AAC directly from disk with zero duplicate storage.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onSelectFolder}
              disabled={isScanningFolder}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-cyan-400 text-[#07090E] hover:bg-cyan-300 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              {isScanningFolder
                ? 'Scanning…'
                : linkedFolder
                  ? 'Change Folder'
                  : 'Select Music Folder'}
            </button>
          </div>
        </div>

        {/* Linked music folder control strip */}
        {linkedFolder && (
          <section
            aria-label="Linked music folder"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-4 py-3.5 rounded-lg bg-[#0E121A] border border-white/10"
          >
            <div className="flex items-start gap-3 min-w-0">
              <FolderOpen className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-display text-sm font-semibold text-slate-100 truncate">
                  {linkedFolder.name}
                </div>
                <div className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                  {linkedFolder.needsPermission
                    ? 'Access paused after reload — reconnect to resume disk streaming'
                    : `${linkedFolder.trackCount} ${linkedFolder.trackCount === 1 ? 'track' : 'tracks'} · ${formatBytes(linkedFolder.totalBytes)} · ${
                        linkedFolder.mode === 'persistent'
                          ? 'Zero-copy persistent link'
                          : 'Active session folder'
                      }`}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {linkedFolder.needsPermission ? (
                <button
                  type="button"
                  onClick={onRescanOrReconnectFolder}
                  disabled={isScanningFolder}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-cyan-400 text-[#07090E] hover:bg-cyan-300 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reconnect Folder
                </button>
              ) : (
                linkedFolder.mode === 'persistent' && (
                  <button
                    type="button"
                    onClick={onRescanOrReconnectFolder}
                    disabled={isScanningFolder}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/6 hover:bg-white/10 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Rescan
                  </button>
                )
              )}
              <button
                type="button"
                onClick={onDisconnectFolder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-rose-400 bg-white/5 hover:bg-rose-500/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </div>
          </section>
        )}

        {/* Genuine RAM & Process Efficiency summary strip */}
        <section
          aria-label="Audio engine efficiency metrics"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <div className="bg-[#0E121A] border border-white/8 rounded-lg p-4">
            <div className="text-xs text-slate-400">Playback Pipeline</div>
            <div className="font-display text-lg font-semibold text-slate-100 mt-1">
              {telemetry.bufferMode}
            </div>
            <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
              {telemetry.bufferMode === 'Streamed'
                ? 'Zero full-file decode'
                : `${telemetry.reversedBufferMB} MB PCM active`}
            </div>
          </div>

          <div className="bg-[#0E121A] border border-white/8 rounded-lg p-4">
            <div className="text-xs text-slate-400">Offline Storage</div>
            <div className="font-display text-lg font-semibold text-slate-100 mt-1 font-mono-tabular">
              {formatBytes(storageDisplayBytes)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {linkedFolder
                ? linkedFolder.needsPermission
                  ? 'Reconnect folder to scan'
                  : `Zero-copy · ${folderTracks.length} in folder`
                : `${legacyLocalTracks.length} saved · ${builtinCount} built-in`}
            </div>
          </div>

          <div className="bg-[#0E121A] border border-white/8 rounded-lg p-4">
            <div className="text-xs text-slate-400">Engine Resolution</div>
            <div className="font-display text-lg font-semibold text-slate-100 mt-1 font-mono-tabular">
              {telemetry.fftSize} FFT
            </div>
            <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
              {(telemetry.sampleRate / 1000).toFixed(1)} kHz · {telemetry.objectUrlsActive} active URL
            </div>
          </div>

          <div className="bg-[#0E121A] border border-white/8 rounded-lg p-4 flex flex-col justify-between min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <div className="text-xs text-slate-400 whitespace-nowrap">Process Mode</div>
              {telemetry.jsHeapMB !== null && (
                <span className="font-mono-tabular text-[11px] text-slate-500 whitespace-nowrap">
                  {telemetry.jsHeapMB} MB heap
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
              <span className="font-display text-lg font-semibold text-slate-100">
                {ecoMode ? 'Eco' : 'Standard'}
              </span>
              <button
                type="button"
                onClick={onToggleEcoMode}
                aria-pressed={ecoMode}
                className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  ecoMode
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                {ecoMode ? 'Eco On' : 'Enable Eco'}
              </button>
            </div>
          </div>
        </section>

        {/* Dropzone banner */}
        <button
          type="button"
          onClick={onSelectFolder}
          disabled={isScanningFolder}
          className="w-full py-7 px-4 rounded-lg border border-dashed border-white/16 hover:border-cyan-400/60 bg-[#0E121A]/60 hover:bg-[#0E121A] disabled:opacity-60 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
        >
          <HardDrive className="w-5 h-5 text-cyan-400" />
          <div className="text-sm font-medium text-slate-200">
            {isScanningFolder
              ? 'Scanning music folder…'
              : 'Click to select a music folder or drop files here'}
          </div>
          <div className="text-xs text-slate-500">
            Subfolders are scanned automatically. Tracks stream straight from disk — zero cloud uploads, zero copied blobs.
          </div>
        </button>

        {/* Search + Track table */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              All Tracks ({filtered.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter tracks..."
                aria-label="Filter library tracks"
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#0E121A] border border-white/8 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
              />
            </div>
          </div>

          <div className="border border-white/8 rounded-lg overflow-hidden bg-[#0E121A]">
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No tracks match &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="divide-y divide-white/6">
                {filtered.map((track, idx) => {
                  const isCurrent = track.id === currentTrackId;
                  const canRemove = track.source === 'folder' || track.source === 'local';
                  return (
                    <div
                      key={track.id}
                      className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                        isCurrent ? 'bg-[#131A26]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTrack(track.id, true)}
                        className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span className="font-mono-tabular text-xs text-slate-500 w-6 shrink-0 text-right">
                          {isCurrent && isPlaying ? (
                            <Play className="w-3.5 h-3.5 text-cyan-400 fill-current inline" />
                          ) : (
                            String(idx + 1).padStart(2, '0')
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-sm font-medium truncate ${
                              isCurrent ? 'text-cyan-300' : 'text-slate-100'
                            }`}
                          >
                            {track.title}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate mt-0.5">
                            <span className="truncate">{track.artist}</span>
                            {track.subfolder && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate text-slate-500">
                                  {track.subfolder}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-slate-500 shrink-0">
                              {track.formatLabel}
                            </span>
                            {canRemove && track.sizeBytes > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular text-slate-500 shrink-0">
                                  {formatBytes(track.sizeBytes)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-tabular text-xs text-slate-400">
                          {formatTime(track.duration)}
                        </span>
                        {canRemove ? (
                          <button
                            type="button"
                            onClick={() => onRemoveTrack(track.id)}
                            aria-label={`Remove '${track.title}'`}
                            className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <span
                            className="p-1.5 text-slate-600"
                            title="Built-in offline demo track"
                          >
                            <Music className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
