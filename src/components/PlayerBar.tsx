import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTime } from '../audio/presets';
import { AudioModPreset, AudioTrack, RepeatMode } from '../audio/types';

interface PlayerBarProps {
  currentTrack: AudioTrack | null;
  activeMod: AudioModPreset;
  effectiveRate: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onOpenMods: () => void;
}

export function PlayerBar({
  currentTrack,
  activeMod,
  effectiveRate,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  isShuffle,
  repeatMode,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onOpenMods,
}: PlayerBarProps) {
  const safeDuration = duration > 0 ? duration : 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <footer
      aria-label="Audio playback controls"
      className="shrink-0 bg-[#0B0E15] border-t border-white/8 px-3 sm:px-6 pt-2 pb-2.5 sm:py-3"
    >
      {/* Top hairline seek scrubber */}
      <div className="flex items-center gap-3 mb-2 sm:mb-2.5">
        <span className="font-mono-tabular text-[11px] text-slate-400 w-9 text-right shrink-0">
          {formatTime(currentTime)}
        </span>
        <div className="relative flex-1 flex items-center h-5 group">
          <div className="w-full h-[3px] bg-white/10 rounded-full overflow-hidden pointer-events-none">
            <div
              className="h-full transition-opacity"
              style={{
                width: `${progressPct}%`,
                backgroundColor: activeMod.accent || '#22D3EE',
              }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={safeDuration || 1}
            step={0.1}
            value={Math.min(currentTime, safeDuration || 1)}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            aria-label="Seek track position"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>
        <span className="font-mono-tabular text-[11px] text-slate-400 w-9 shrink-0">
          {formatTime(safeDuration)}
        </span>
      </div>

      {/* Main controls row */}
      <div className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
        {/* Track identity */}
        <div className="min-w-0 flex items-center gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-100 truncate">
              {currentTrack ? currentTrack.title : 'No track selected'}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
              <span className="truncate">{currentTrack ? currentTrack.artist : 'Import offline audio'}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <button
                type="button"
                onClick={onOpenMods}
                className="hidden sm:inline-flex items-center gap-1 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ color: activeMod.index > 0 ? activeMod.accent : undefined }}
                title="Change audio mod"
              >
                <span>{activeMod.index > 0 ? activeMod.name : 'Normal'}</span>
                {Math.abs(effectiveRate - 1) > 0.005 && (
                  <span className="font-mono-tabular">({effectiveRate.toFixed(2)}×)</span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Transport buttons */}
        <div className="flex items-center justify-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Toggle shuffle"
            aria-pressed={isShuffle}
            className={`hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-md transition-colors cursor-pointer ${
              isShuffle ? 'text-cyan-400 bg-cyan-400/10' : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous track"
            className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-md text-slate-200 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause playback' : 'Start playback'}
            className="inline-flex items-center justify-center w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-cyan-400 text-[#07090E] hover:bg-cyan-300 transition-colors cursor-pointer shrink-0"
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next track"
            className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-md text-slate-200 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label={`Repeat mode: ${repeatMode}`}
            className={`hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-md transition-colors cursor-pointer ${
              repeatMode !== 'off'
                ? 'text-cyan-400 bg-cyan-400/10'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
          </button>
        </div>

        {/* Volume control */}
        <div className="hidden sm:flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
            aria-label="Master volume"
            className="studio-slider w-24 md:w-28"
          />
          <span className="font-mono-tabular text-[11px] text-slate-400 w-8 text-right">
            {Math.round((isMuted ? 0 : volume) * 100)}%
          </span>
        </div>
      </div>
    </footer>
  );
}
