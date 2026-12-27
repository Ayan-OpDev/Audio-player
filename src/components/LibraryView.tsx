import { useMemo, useState } from 'react';
import { HardDrive, Music, Play, Search, Trash2, Upload } from 'lucide-react';
import { filterTracks, formatBytes, formatTime } from '../audio/presets';
import { AudioTrack, EngineTelemetry } from '../audio/types';
import { PWAInstallButton } from './PWAInstallButton';

interface LibraryViewProps {
  tracks: AudioTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  telemetry: EngineTelemetry;
  ecoMode: boolean;
  onSelectTrack: (trackId: string, autoPlay?: boolean) => void;
  onImportFiles: () => void;
  onRemoveTrack: (trackId: string) => void;
  onClearLocalTracks: () => void;
  onToggleEcoMode: () => void;
}

export function LibraryView({
  tracks,
  currentTrackId,
  isPlaying,
  telemetry,
  ecoMode,
  onSelectTrack,
  onImportFiles,
  onRemoveTrack,
  onClearLocalTracks,
  onToggleEcoMode,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => filterTracks(tracks, query), [tracks, query]);

  const localTracks = tracks.filter((t) => t.source === 'local');
  const totalLocalBytes = localTracks.reduce((acc, t) => acc + t.sizeBytes, 0);

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-[1160px] mx-auto space-y-6 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/8 pb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
              Offline Library
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Import MP3, WAV, FLAC, OGG, M4A, or AAC files. Stored locally in IndexedDB and streamed with minimal RAM.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <PWAInstallButton />
            {localTracks.length > 0 && (
              <button
                type="button"
                onClick={onClearLocalTracks}
                className="px-3 py-2 text-xs font-medium text-slate-300 hover:text-rose-400 bg-white/5 hover:bg-rose-500/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear Imported
              </button>
            )}
            <button
              type="button"
              onClick={onImportFiles}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-cyan-400 text-[#07090E] hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Audio Files
            </button>
          </div>
        </div>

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
              {formatBytes(totalLocalBytes)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {localTracks.length} imported · {tracks.length - localTracks.length} built-in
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

          <div className="bg-[#0E121A] border border-white/8 rounded-lg p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-slate-400">Process Mode</div>
              {telemetry.jsHeapMB !== null && (
                <span className="font-mono-tabular text-[11px] text-slate-500">
                  {telemetry.jsHeapMB} MB heap
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 mt-2">
              <span className="font-display text-lg font-semibold text-slate-100">
                {ecoMode ? 'Eco' : 'Standard'}
              </span>
              <button
                type="button"
                onClick={onToggleEcoMode}
                aria-pressed={ecoMode}
                className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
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
          onClick={onImportFiles}
          className="w-full py-7 px-4 rounded-lg border border-dashed border-white/16 hover:border-cyan-400/60 bg-[#0E121A]/60 hover:bg-[#0E121A] transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
        >
          <HardDrive className="w-5 h-5 text-cyan-400" />
          <div className="text-sm font-medium text-slate-200">
            Drop audio files anywhere or click to browse local storage
          </div>
          <div className="text-xs text-slate-500">
            Files stay 100% on your device — no cloud uploads, zero network required.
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
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-slate-500">
                              {track.formatLabel}
                            </span>
                            {track.source === 'local' && track.sizeBytes > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular text-slate-500">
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
                        {track.source === 'local' ? (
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
