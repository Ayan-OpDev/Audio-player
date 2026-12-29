import { FolderOpen, Play, RefreshCw, Sliders, Sparkles, Zap } from 'lucide-react';
import { AetherAudioEngine } from '../audio/audioEngine';
import { AUDIO_MODS, formatTime } from '../audio/presets';
import {
  AudioModPreset,
  AudioTrack,
  LinkedFolderInfo,
  VisualizerMode,
  VisualizerSettings,
} from '../audio/types';
import { VisualizerCanvas } from './VisualizerCanvas';

interface StageViewProps {
  engine: AetherAudioEngine | null;
  tracks: AudioTrack[];
  currentTrack: AudioTrack | null;
  activeMod: AudioModPreset;
  effectiveRate: number;
  isPlaying: boolean;
  visualizer: VisualizerSettings;
  onUpdateVisualizer: (patch: Partial<VisualizerSettings>) => void;
  onSelectTrack: (trackId: string, autoPlay?: boolean) => void;
  onSelectMod: (modId: string) => void;
  onTogglePlay: () => void;
  onOpenMods: () => void;
  onOpenEq: () => void;
  onSelectFolder: () => void;
  linkedFolder: LinkedFolderInfo | null;
  onReconnectFolder: () => void;
}

const VIS_MODES: Array<{ id: VisualizerMode; label: string }> = [
  { id: 'circular', label: 'Circular Spectrum' },
  { id: 'bass-shake', label: 'Bass Shake' },
  { id: 'particles', label: 'Particle System' },
];

// Curated featured quick-switch mods shown on the stage for instant gratification
const FEATURED_MOD_IDS = [
  'normal',
  'slowed-reverb',
  'nightcore',
  'vhs-cassette',
  'phonk-drift',
  '8d-audio',
  'underwater',
  'rain-ambience',
];

export function StageView({
  engine,
  tracks,
  currentTrack,
  activeMod,
  effectiveRate,
  isPlaying,
  visualizer,
  onUpdateVisualizer,
  onSelectTrack,
  onSelectMod,
  onTogglePlay,
  onOpenMods,
  onOpenEq,
  onSelectFolder,
  linkedFolder,
  onReconnectFolder,
}: StageViewProps) {
  const featuredMods = FEATURED_MOD_IDS.map((id) =>
    id === 'normal'
      ? { id: 'normal', label: 'Normal', accent: '#22D3EE' }
      : {
          id,
          label: AUDIO_MODS.find((m) => m.id === id)?.name.split(' (')[0] ?? id,
          accent: AUDIO_MODS.find((m) => m.id === id)?.accent ?? '#22D3EE',
        }
  );

  return (
    <div className="h-full flex flex-col lg:grid lg:grid-cols-[1fr_320px] min-h-0 overflow-y-auto lg:overflow-hidden">
      {/* Main Visualizer Stage */}
      <section className="flex flex-col shrink-0 lg:shrink lg:min-h-0 lg:h-full relative">
        {/* Top stage toolbar: Visualizer selector + Eco toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-white/8 bg-[#07090E]/80 z-10 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#0E121A] border border-white/8 rounded-md overflow-x-auto max-w-full">
            {VIS_MODES.map((m) => {
              const active = visualizer.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateVisualizer({ mode: m.id })}
                  aria-pressed={active}
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-cyan-400 text-[#07090E]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onUpdateVisualizer({ bassShake: !visualizer.bassShake })}
              aria-pressed={visualizer.bassShake}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                visualizer.bassShake
                  ? 'bg-[#131A26] border-amber-400/50 text-amber-300'
                  : 'bg-[#0E121A] border-white/8 text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle reactive bass shake"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Shake
            </button>

            <button
              type="button"
              onClick={() => onUpdateVisualizer({ ecoMode: !visualizer.ecoMode })}
              aria-pressed={visualizer.ecoMode}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                visualizer.ecoMode
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : 'bg-[#0E121A] border-white/8 text-slate-400 hover:text-slate-200'
              }`}
              title="Eco Mode: caps visualizer to 30fps, DPR 1, lower FFT size"
            >
              <Zap className="w-3.5 h-3.5" />
              Eco Mode
            </button>
          </div>
        </div>

        {/* Canvas viewport */}
        <div className="h-[270px] sm:h-auto sm:flex-1 relative min-h-[260px] bg-[radial-gradient(ellipse_at_center,rgba(34,211,238,0.06)_0%,rgba(7,9,14,1)_68%)]">
          <VisualizerCanvas
            engine={engine}
            settings={visualizer}
            accentColor={activeMod.accent}
            isPlaying={isPlaying}
            trackTitle={currentTrack?.title ?? ''}
            modName={activeMod.name}
          />

          {/* Track headline overlay positioned cleanly in bottom-left on desktop */}
          <div className="hidden sm:flex pointer-events-none absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-[#07090E]/90 via-[#07090E]/35 to-transparent items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                <span>{currentTrack?.formatLabel ?? 'OFFLINE'}</span>
                <span aria-hidden="true">·</span>
                <span style={{ color: activeMod.accent }}>
                  {activeMod.index > 0 ? `${activeMod.index}. ${activeMod.name}` : 'Flat Playback'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{effectiveRate.toFixed(2)}×</span>
              </div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-100 truncate mt-0.5">
                {currentTrack?.title ?? 'Select a Track'}
              </h1>
              <p className="text-sm text-slate-400 truncate">
                {currentTrack?.artist ?? 'Built-in offline audio ready'}
              </p>
            </div>

            {!isPlaying && (
              <div className="pointer-events-auto flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-cyan-400 text-[#07090E] hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Play Track
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile track headline placed cleanly below the visualizer */}
        <div className="sm:hidden px-4 py-3 border-t border-white/6 bg-[#07090E] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono-tabular truncate">
              <span>{currentTrack?.formatLabel ?? 'OFFLINE'}</span>
              <span aria-hidden="true">·</span>
              <span style={{ color: activeMod.accent }}>
                {activeMod.index > 0 ? activeMod.name : 'Flat'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{effectiveRate.toFixed(2)}×</span>
            </div>
            <h1 className="font-display text-lg font-semibold text-slate-100 truncate">
              {currentTrack?.title ?? 'Select a Track'}
            </h1>
          </div>
          {!isPlaying && (
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-cyan-400 text-[#07090E] rounded-md shrink-0 cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              Play
            </button>
          )}
        </div>

        {/* Bottom quick-switch Audio Mod strip */}
        <div className="border-t border-white/8 bg-[#0B0E15] px-4 sm:px-6 py-3 shrink-0">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-xs font-medium text-slate-400">Quick Audio Mods</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={onOpenEq}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sliders className="w-3 h-3" />
                Equalizer
              </button>
              <button
                type="button"
                onClick={onOpenMods}
                className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                All 25 Mods →
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {featuredMods.map((fm) => {
              const selected = activeMod.id === fm.id;
              return (
                <button
                  key={fm.id}
                  type="button"
                  onClick={() => onSelectMod(fm.id)}
                  aria-pressed={selected}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-[#131A26] text-slate-100'
                      : 'bg-[#0E121A] border-white/8 text-slate-400 hover:text-slate-100 hover:border-white/20'
                  }`}
                  style={selected ? { borderColor: fm.accent, color: fm.accent } : undefined}
                >
                  {fm.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right Queue Sidebar */}
      <aside
        aria-label="Playback queue"
        className="shrink-0 lg:shrink border-t lg:border-t-0 lg:border-l border-white/8 bg-[#0B0E15] flex flex-col min-h-0 lg:h-full"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/8 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-slate-100">Queue</h2>
            <p className="text-[11px] text-slate-500 font-mono-tabular truncate">
              {linkedFolder
                ? linkedFolder.needsPermission
                  ? `${linkedFolder.name} · Reconnect needed`
                  : `${linkedFolder.name} · ${tracks.length} tracks`
                : `${tracks.length} offline tracks`}
            </p>
          </div>
          {linkedFolder?.needsPermission ? (
            <button
              type="button"
              onClick={onReconnectFolder}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#07090E] bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reconnect
            </button>
          ) : (
            <button
              type="button"
              onClick={onSelectFolder}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-white/6 hover:bg-white/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Select Folder
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/6">
          {tracks.map((track, idx) => {
            const isCurrent = track.id === currentTrack?.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => onSelectTrack(track.id, true)}
                className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                  isCurrent ? 'bg-[#131A26]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <span className="font-mono-tabular text-[11px] text-slate-500 w-5 shrink-0 text-right">
                  {isCurrent && isPlaying ? (
                    <Play className="w-3 h-3 text-cyan-400 fill-current inline" />
                  ) : (
                    String(idx + 1).padStart(2, '0')
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs font-medium truncate ${
                      isCurrent ? 'text-cyan-300' : 'text-slate-100'
                    }`}
                  >
                    {track.title}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {track.artist}
                    {track.subfolder ? ` · ${track.subfolder}` : ''}
                    {` · ${track.formatLabel}`}
                  </div>
                </div>
                <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                  {formatTime(track.duration)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Visualizer fine tuning footer inside queue sidebar */}
        <div className="p-4 border-t border-white/8 space-y-3 shrink-0 bg-[#0E121A]/50">
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Visualizer Reactivity</span>
              <span className="font-mono-tabular text-slate-300">
                {Math.round(visualizer.sensitivity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={visualizer.sensitivity}
              onChange={(e) => onUpdateVisualizer({ sensitivity: parseFloat(e.target.value) })}
              className="studio-slider w-full"
            />
          </label>
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Bass Shake Strength</span>
              <span className="font-mono-tabular text-slate-300">
                {Math.round(visualizer.shakeStrength * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={visualizer.shakeStrength}
              onChange={(e) => onUpdateVisualizer({ shakeStrength: parseFloat(e.target.value) })}
              className="studio-slider w-full"
            />
          </label>
        </div>
      </aside>
    </div>
  );
}
