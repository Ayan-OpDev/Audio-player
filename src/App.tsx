/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { AetherAudioEngine } from './audio/audioEngine';
import { synthesizeDemoTrackBlob } from './audio/demoSynth';
import {
  ALL_MODS_BY_ID,
  BUILTIN_DEMO_TRACKS,
  NORMAL_MOD,
  clampEqGain,
  computeModEffectiveRate,
  extractTrackMetadataFromFilename,
} from './audio/presets';
import {
  clearLocalTracks,
  deleteLocalTrack,
  loadLocalTracks,
  loadPreferences,
  loadTrackBlob,
  saveLocalTrack,
  savePreferences,
} from './audio/storage';
import {
  ActiveTab,
  AudioTrack,
  EngineTelemetry,
  EqPreset,
  RepeatMode,
  RetuneMode,
  VisualizerMode,
  VisualizerSettings,
} from './audio/types';
import { EqualizerView } from './components/EqualizerView';
import { LibraryView } from './components/LibraryView';
import { ModsView } from './components/ModsView';
import { PlayerBar } from './components/PlayerBar';
import { StageView } from './components/StageView';
import { useOnlineStatus } from './hooks/usePWAInstall';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'stage', label: 'Stage' },
  { id: 'mods', label: 'Audio Mods' },
  { id: 'eq', label: 'Equalizer' },
  { id: 'library', label: 'Library' },
];

const INITIAL_TELEMETRY: EngineTelemetry = {
  sampleRate: 44100,
  fftSize: 1024,
  bufferMode: 'Streamed',
  objectUrlsActive: 0,
  reversedBufferMB: 0,
  jsHeapMB: null,
};

export default function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>('stage');
  const [tracks, setTracks] = useState<AudioTrack[]>(BUILTIN_DEMO_TRACKS);
  const [currentTrackId, setCurrentTrackId] = useState<string>(BUILTIN_DEMO_TRACKS[0].id);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(BUILTIN_DEMO_TRACKS[0].duration);

  const [volume, setVolume] = useState(initialPrefs.volume);
  const [isMuted, setIsMuted] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');

  const [activeModId, setActiveModId] = useState(initialPrefs.activeModId);
  const [modIntensity, setModIntensity] = useState(initialPrefs.modIntensity);
  const [rateOverride, setRateOverride] = useState<number | null>(null);
  const [rainOverlay, setRainOverlay] = useState(initialPrefs.rainOverlay);
  const [reverbOverlay, setReverbOverlay] = useState(initialPrefs.reverbOverlay);
  const [retuneMode, setRetuneMode] = useState<RetuneMode>(initialPrefs.retuneMode);

  const [eqGains, setEqGains] = useState<number[]>(initialPrefs.eqGains);
  const [preampDb, setPreampDb] = useState(initialPrefs.preampDb);
  const [eqPresetId, setEqPresetId] = useState(initialPrefs.eqPresetId);
  const [customEqPresets, setCustomEqPresets] = useState<EqPreset[]>(
    initialPrefs.customEqPresets
  );

  const [visualizer, setVisualizer] = useState<VisualizerSettings>(initialPrefs.visualizer);
  const [telemetry, setTelemetry] = useState<EngineTelemetry>(INITIAL_TELEMETRY);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const isOnline = useOnlineStatus();

  const engineRef = useRef<AetherAudioEngine | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  // Refs to read latest playlist state inside engine callbacks without recreating engine
  const tracksRef = useRef(tracks);
  const currentTrackIdRef = useRef(currentTrackId);
  const isShuffleRef = useRef(isShuffle);
  const repeatModeRef = useRef(repeatMode);

  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  useEffect(() => {
    currentTrackIdRef.current = currentTrackId;
  }, [currentTrackId]);
  useEffect(() => {
    isShuffleRef.current = isShuffle;
  }, [isShuffle]);
  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3200);
  }, []);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? tracks[0] ?? null,
    [tracks, currentTrackId]
  );

  const activeMod = useMemo(
    () => ALL_MODS_BY_ID[activeModId] ?? NORMAL_MOD,
    [activeModId]
  );

  const effectiveRate = useMemo(
    () => computeModEffectiveRate(activeMod, modIntensity, rateOverride, retuneMode),
    [activeMod, modIntensity, rateOverride, retuneMode]
  );

  // Resolve blob for a track (lazy client-side synth for built-ins, IndexedDB for local imports)
  const resolveTrackBlob = useCallback(async (track: AudioTrack): Promise<Blob | null> => {
    if (track.source === 'builtin' && track.builtinKey) {
      return synthesizeDemoTrackBlob(track.builtinKey);
    }
    return loadTrackBlob(track.id);
  }, []);

  const loadAndOptionallyPlay = useCallback(
    async (trackId: string, autoPlay: boolean) => {
      const engine = engineRef.current;
      const track = tracksRef.current.find((t) => t.id === trackId);
      if (!engine || !track) return;

      setCurrentTrackId(track.id);
      setCurrentTime(0);
      setDuration(track.duration);

      const blob = await resolveTrackBlob(track);
      if (!blob) {
        showNotice(`Audio data unavailable for "${track.title}".`);
        return;
      }

      loadedTrackIdRef.current = track.id;
      const realDuration = await engine.loadTrackBlob(blob, autoPlay);
      if (realDuration > 0) {
        setDuration(realDuration);
        if (Math.abs(track.duration - realDuration) > 1) {
          setTracks((prev) =>
            prev.map((t) => (t.id === track.id ? { ...t, duration: realDuration } : t))
          );
        }
      }
    },
    [resolveTrackBlob, showNotice]
  );

  const handleNextTrack = useCallback(() => {
    const list = tracksRef.current;
    if (list.length === 0) return;
    const idx = list.findIndex((t) => t.id === currentTrackIdRef.current);
    let nextIdx: number;
    if (isShuffleRef.current && list.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * list.length);
      } while (nextIdx === idx);
    } else {
      nextIdx = (idx + 1) % list.length;
    }
    void loadAndOptionallyPlay(list[nextIdx].id, true);
  }, [loadAndOptionallyPlay]);

  const handlePrevTrack = useCallback(() => {
    const list = tracksRef.current;
    if (list.length === 0) return;
    if (currentTime > 3.5 && engineRef.current) {
      engineRef.current.seek(0);
      return;
    }
    const idx = list.findIndex((t) => t.id === currentTrackIdRef.current);
    const prevIdx = (idx - 1 + list.length) % list.length;
    void loadAndOptionallyPlay(list[prevIdx].id, true);
  }, [currentTime, loadAndOptionallyPlay]);

  // Initialize singleton Web Audio engine once
  useEffect(() => {
    const engine = new AetherAudioEngine({
      onTimeUpdate: (time, dur) => {
        setCurrentTime(time);
        if (dur > 0) setDuration(dur);
      },
      onEnded: () => {
        const mode = repeatModeRef.current;
        if (mode === 'one') {
          engine.seek(0);
          void engine.play();
          return;
        }
        const list = tracksRef.current;
        const idx = list.findIndex((t) => t.id === currentTrackIdRef.current);
        if (mode === 'off' && idx >= list.length - 1) {
          setIsPlaying(false);
          return;
        }
        handleNextTrack();
      },
      onError: (msg) => showNotice(msg),
      onPlayingChange: (playing) => setIsPlaying(playing),
      onTelemetryChange: (info) => setTelemetry(info),
    });

    engine.setVolume(initialPrefs.volume);
    engine.setEqGains(initialPrefs.eqGains);
    engine.setPreamp(initialPrefs.preampDb);
    engine.setEcoMode(initialPrefs.visualizer.ecoMode);
    engineRef.current = engine;

    // Load previously imported offline tracks from IndexedDB
    void loadLocalTracks().then((saved) => {
      if (saved.length > 0) {
        setTracks([...BUILTIN_DEMO_TRACKS, ...saved]);
      }
    });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync audio mod parameters to engine smoothly
  useEffect(() => {
    engineRef.current?.applyMod({
      modId: activeModId,
      intensity: modIntensity,
      rateOverride,
      rainOverlay,
      reverbOverlay,
      retuneMode,
    });
    savePreferences({
      activeModId,
      modIntensity,
      rainOverlay,
      reverbOverlay,
      retuneMode,
    });
  }, [activeModId, modIntensity, rateOverride, rainOverlay, reverbOverlay, retuneMode]);

  // Sync EQ & preamp
  useEffect(() => {
    engineRef.current?.setEqGains(eqGains);
    engineRef.current?.setPreamp(preampDb);
    savePreferences({ eqGains, preampDb, eqPresetId });
  }, [eqGains, preampDb, eqPresetId]);

  useEffect(() => {
    savePreferences({ customEqPresets });
  }, [customEqPresets]);

  useEffect(() => {
    engineRef.current?.setVolume(volume);
    savePreferences({ volume });
  }, [volume]);

  useEffect(() => {
    engineRef.current?.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    engineRef.current?.setEcoMode(visualizer.ecoMode);
    savePreferences({ visualizer });
  }, [visualizer]);

  const handleTogglePlay = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || !currentTrack) return;

    if (loadedTrackIdRef.current !== currentTrack.id) {
      await loadAndOptionallyPlay(currentTrack.id, true);
      return;
    }

    if (isPlaying) {
      engine.pause();
    } else {
      await engine.play();
    }
  }, [currentTrack, isPlaying, loadAndOptionallyPlay]);

  const handleSelectTrack = useCallback(
    (trackId: string, autoPlay = true) => {
      if (loadedTrackIdRef.current === trackId && engineRef.current) {
        if (autoPlay && !isPlaying) void engineRef.current.play();
        return;
      }
      void loadAndOptionallyPlay(trackId, autoPlay);
    },
    [isPlaying, loadAndOptionallyPlay]
  );

  // Import local offline audio files into IndexedDB
  const handleFilesSelected = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const files = Array.from(fileList).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|wav|flac|ogg|m4a|aac|webm|opus)$/i.test(f.name)
      );
      if (files.length === 0) {
        showNotice('Please choose supported audio files (MP3, WAV, FLAC, OGG, M4A, AAC).');
        return;
      }

      const added: AudioTrack[] = [];
      for (const file of files) {
        const meta = extractTrackMetadataFromFilename(file.name);
        const track: AudioTrack = {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          title: meta.title,
          artist: meta.artist,
          duration: 0,
          sizeBytes: file.size,
          mimeType: file.type || 'audio/mpeg',
          source: 'local',
          addedAt: Date.now(),
          formatLabel: meta.formatLabel,
        };
        try {
          await saveLocalTrack(track, file);
          added.push(track);
        } catch {
          showNotice(`Could not save "${file.name}" to offline storage.`);
        }
      }

      if (added.length > 0) {
        setTracks((prev) => [...prev, ...added]);
        showNotice(
          `Imported ${added.length} ${added.length === 1 ? 'track' : 'tracks'} for offline playback.`
        );
        // Immediately load & play the first newly imported track
        const firstNew = added[0];
        setTimeout(() => {
          void loadAndOptionallyPlay(firstNew.id, true);
        }, 40);
      }
    },
    [loadAndOptionallyPlay, showNotice]
  );

  const handleRemoveTrack = useCallback(
    async (trackId: string) => {
      await deleteLocalTrack(trackId);
      setTracks((prev) => {
        const next = prev.filter((t) => t.id !== trackId);
        if (currentTrackIdRef.current === trackId && next.length > 0) {
          void loadAndOptionallyPlay(next[0].id, false);
        }
        return next;
      });
      showNotice('Removed track from offline library.');
    },
    [loadAndOptionallyPlay, showNotice]
  );

  const handleClearLocalTracks = useCallback(async () => {
    await clearLocalTracks();
    setTracks(BUILTIN_DEMO_TRACKS);
    if (!currentTrackIdRef.current.startsWith('builtin-')) {
      void loadAndOptionallyPlay(BUILTIN_DEMO_TRACKS[0].id, false);
    }
    showNotice('Cleared imported offline tracks.');
  }, [loadAndOptionallyPlay, showNotice]);

  // Global keyboard shortcuts (ignored when typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        engineRef.current?.seek(currentTime + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        engineRef.current?.seek(Math.max(0, currentTime - 5));
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setVolume((v) => Math.min(1, Math.round((v + 0.05) * 100) / 100));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
      } else if (e.key === 'm' || e.key === 'M') {
        setIsMuted((m) => !m);
      } else if (e.key === 'v' || e.key === 'V') {
        const order: VisualizerMode[] = ['circular', 'bass-shake', 'particles'];
        setVisualizer((prev) => {
          const next = order[(order.indexOf(prev.mode) + 1) % order.length];
          return { ...prev, mode: next };
        });
      } else if (e.key === 'e' || e.key === 'E') {
        setVisualizer((prev) => ({ ...prev, ecoMode: !prev.ecoMode }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, handleTogglePlay]);

  // Drag-and-drop file handlers across window
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDraggingFiles) setIsDraggingFiles(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setIsDraggingFiles(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    void handleFilesSelected(e.dataTransfer.files);
  };

  return (
    <div
      className="h-screen w-screen flex flex-col bg-[#07090E] text-slate-100 overflow-hidden"
      data-state={isPlaying ? 'playing' : 'paused'}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden native multi-file audio picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.opus,.webm"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Bar — clean 3-zone contract */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 border-b border-white/8 bg-[#07090E]">
        <button
          type="button"
          onClick={() => setActiveTab('stage')}
          className="font-display text-lg font-bold tracking-wide text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Aether Audio
        </button>

        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-cyan-400" />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold bg-cyan-400 text-[#07090E] hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Import Audio
        </button>
      </header>

      {/* Mobile tab strip */}
      <nav
        aria-label="Mobile sections"
        className="flex md:hidden items-center gap-1 px-3 py-1.5 border-b border-white/8 bg-[#0B0E15] overflow-x-auto shrink-0"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-cyan-400 text-[#07090E]' : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Active Workspace View */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {activeTab === 'stage' && (
          <StageView
            engine={engineRef.current}
            tracks={tracks}
            currentTrack={currentTrack}
            activeMod={activeMod}
            effectiveRate={effectiveRate}
            isPlaying={isPlaying}
            visualizer={visualizer}
            onUpdateVisualizer={(patch) => setVisualizer((prev) => ({ ...prev, ...patch }))}
            onSelectTrack={handleSelectTrack}
            onSelectMod={(id) => {
              setActiveModId(id);
              setRateOverride(null);
            }}
            onTogglePlay={() => void handleTogglePlay()}
            onOpenMods={() => setActiveTab('mods')}
            onOpenEq={() => setActiveTab('eq')}
            onImportFiles={() => fileInputRef.current?.click()}
          />
        )}

        {activeTab === 'mods' && (
          <ModsView
            activeMod={activeMod}
            modIntensity={modIntensity}
            rateOverride={rateOverride}
            rainOverlay={rainOverlay}
            reverbOverlay={reverbOverlay}
            retuneMode={retuneMode}
            effectiveRate={effectiveRate}
            onSelectMod={(id) => {
              setActiveModId(id);
              setRateOverride(null);
              const chosen = ALL_MODS_BY_ID[id];
              if (chosen && chosen.index > 0) {
                showNotice(`Applied ${chosen.index}. ${chosen.name}`);
              }
            }}
            onChangeIntensity={setModIntensity}
            onChangeRateOverride={setRateOverride}
            onChangeRainOverlay={setRainOverlay}
            onChangeReverbOverlay={setReverbOverlay}
            onChangeRetuneMode={setRetuneMode}
            onResetMod={() => {
              setActiveModId('normal');
              setModIntensity(1.0);
              setRateOverride(null);
              setRainOverlay(0);
              setReverbOverlay(0);
              showNotice('Audio mod reset to Normal.');
            }}
          />
        )}

        {activeTab === 'eq' && (
          <EqualizerView
            eqGains={eqGains}
            preampDb={preampDb}
            activePresetId={eqPresetId}
            customPresets={customEqPresets}
            onChangeBand={(idx, db) => {
              setEqPresetId('custom');
              setEqGains((prev) => {
                const next = [...prev];
                next[idx] = clampEqGain(db);
                return next;
              });
            }}
            onChangePreamp={(db) => setPreampDb(clampEqGain(db))}
            onSelectPreset={(preset) => {
              setEqPresetId(preset.id);
              setEqGains([...preset.gains]);
              showNotice(`Equalizer set to ${preset.name}.`);
            }}
            onSaveCustomPreset={(name) => {
              const newPreset: EqPreset = {
                id: `custom-${Date.now()}`,
                name,
                gains: [...eqGains],
                isCustom: true,
              };
              setCustomEqPresets((prev) => [newPreset, ...prev]);
              setEqPresetId(newPreset.id);
              showNotice(`Saved custom EQ preset "${name}".`);
            }}
            onDeleteCustomPreset={(id) => {
              setCustomEqPresets((prev) => prev.filter((p) => p.id !== id));
              if (eqPresetId === id) setEqPresetId('custom');
              showNotice('Deleted custom preset.');
            }}
            onResetEq={() => {
              setEqPresetId('flat');
              setEqGains(Array(10).fill(0));
              setPreampDb(0);
              showNotice('Equalizer flattened.');
            }}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            tracks={tracks}
            currentTrackId={currentTrack?.id ?? null}
            isPlaying={isPlaying}
            telemetry={telemetry}
            ecoMode={visualizer.ecoMode}
            onSelectTrack={handleSelectTrack}
            onImportFiles={() => fileInputRef.current?.click()}
            onRemoveTrack={(id) => void handleRemoveTrack(id)}
            onClearLocalTracks={() => void handleClearLocalTracks()}
            onToggleEcoMode={() =>
              setVisualizer((prev) => ({ ...prev, ecoMode: !prev.ecoMode }))
            }
          />
        )}

        {/* Quiet auto-dismissing feedback toast */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-30 px-4 py-2 text-xs font-medium bg-[#131A26]/95 border border-cyan-400/50 text-slate-100 rounded-md shadow-xl whitespace-nowrap"
          >
            {notice}
          </div>
        )}

        {/* Quiet offline indicator shown only when disconnected */}
        {!isOnline && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-24 right-4 z-30 px-3 py-1.5 text-xs font-medium bg-[#1A160B]/95 border border-amber-400/50 text-amber-200 rounded-md whitespace-nowrap"
          >
            Offline mode — cached app &amp; local audio ready
          </div>
        )}

        {/* Drag-and-drop overlay */}
        {isDraggingFiles && (
          <div className="absolute inset-0 z-40 bg-[#07090E]/90 border-2 border-dashed border-cyan-400 flex flex-col items-center justify-center gap-3 pointer-events-none">
            <Upload className="w-8 h-8 text-cyan-400" />
            <div className="font-display text-xl font-semibold text-slate-100">
              Drop audio files to add offline
            </div>
          </div>
        )}
      </main>

      {/* Persistent Transport Deck */}
      <PlayerBar
        currentTrack={currentTrack}
        activeMod={activeMod}
        effectiveRate={effectiveRate}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        isShuffle={isShuffle}
        repeatMode={repeatMode}
        onTogglePlay={() => void handleTogglePlay()}
        onPrev={handlePrevTrack}
        onNext={handleNextTrack}
        onSeek={(time) => engineRef.current?.seek(time)}
        onVolumeChange={(v) => {
          setVolume(v);
          if (v > 0 && isMuted) setIsMuted(false);
        }}
        onToggleMute={() => setIsMuted((m) => !m)}
        onToggleShuffle={() => setIsShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onOpenMods={() => setActiveTab('mods')}
      />
    </div>
  );
}
