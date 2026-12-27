import { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import {
  AUDIO_MODS,
  MOD_CATEGORIES,
  NORMAL_MOD,
  filterMods,
  getRetuneCents,
} from '../audio/presets';
import { AudioModPreset, ModCategory, RetuneMode } from '../audio/types';

interface ModsViewProps {
  activeMod: AudioModPreset;
  modIntensity: number;
  rateOverride: number | null;
  rainOverlay: number;
  reverbOverlay: number;
  retuneMode: RetuneMode;
  effectiveRate: number;
  onSelectMod: (modId: string) => void;
  onChangeIntensity: (val: number) => void;
  onChangeRateOverride: (val: number | null) => void;
  onChangeRainOverlay: (val: number) => void;
  onChangeReverbOverlay: (val: number) => void;
  onChangeRetuneMode: (mode: RetuneMode) => void;
  onResetMod: () => void;
}

export function ModsView({
  activeMod,
  modIntensity,
  rateOverride,
  rainOverlay,
  reverbOverlay,
  retuneMode,
  effectiveRate,
  onSelectMod,
  onChangeIntensity,
  onChangeRainOverlay,
  onChangeRateOverride,
  onChangeReverbOverlay,
  onChangeRetuneMode,
  onResetMod,
}: ModsViewProps) {
  const [category, setCategory] = useState<ModCategory>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => filterMods(AUDIO_MODS, category, query), [category, query]);

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-[1280px] mx-auto space-y-6 pb-8">
        {/* Header + active mod controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/8 pb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
              Audio Mod Overhauls
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              25 real-time Web Audio presets with smooth pop-free transitions and live DSP blending.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onResetMod}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-white/6 hover:bg-white/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Normal
            </button>
          </div>
        </div>

        {/* Active mod live parameter console (single flat hairline panel) */}
        <section
          aria-label="Active audio mod controls"
          className="bg-[#0E121A] border border-white/8 rounded-lg p-4 sm:p-5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/8">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Active Mod</span>
                <span aria-hidden="true">·</span>
                <span style={{ color: activeMod.accent }}>{activeMod.index === 0 ? 'Bypass' : activeMod.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-slate-200">{effectiveRate.toFixed(2)}× speed</span>
                {activeMod.params.reverse && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-400">Reversed PCM</span>
                  </>
                )}
              </div>
              <div className="font-display text-lg font-semibold text-slate-100 mt-0.5 truncate">
                {activeMod.index > 0 ? `${activeMod.index}. ${activeMod.name}` : NORMAL_MOD.name}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{activeMod.shortDesc}</p>
            </div>

            {activeMod.params.supportsRetune && (
              <div className="flex items-center gap-1 p-1 bg-[#07090E] rounded-md border border-white/8 shrink-0">
                {(['432', '528'] as RetuneMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeRetuneMode(mode)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      retuneMode === mode
                        ? 'bg-emerald-500 text-[#07090E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode} Hz ({getRetuneCents(mode) > 0 ? '+' : ''}
                    {getRetuneCents(mode).toFixed(1)}c)
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-4">
            <label className="block space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Mod Intensity</span>
                <span className="font-mono-tabular text-slate-400">{Math.round(modIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={modIntensity}
                onChange={(e) => onChangeIntensity(parseFloat(e.target.value))}
                className="studio-slider w-full"
              />
            </label>

            <label className="block space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Speed Override</span>
                <span className="font-mono-tabular text-slate-400">
                  {rateOverride !== null ? `${rateOverride.toFixed(2)}×` : 'Auto'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.01}
                  value={rateOverride ?? effectiveRate}
                  onChange={(e) => onChangeRateOverride(parseFloat(e.target.value))}
                  className="studio-slider w-full"
                />
                {rateOverride !== null && (
                  <button
                    type="button"
                    onClick={() => onChangeRateOverride(null)}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Auto
                  </button>
                )}
              </div>
            </label>

            <label className="block space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Extra Reverb Tail</span>
                <span className="font-mono-tabular text-slate-400">{Math.round(reverbOverlay * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.65}
                step={0.02}
                value={reverbOverlay}
                onChange={(e) => onChangeReverbOverlay(parseFloat(e.target.value))}
                className="studio-slider w-full"
              />
            </label>

            <label className="block space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">Rain Ambience Mix</span>
                <span className="font-mono-tabular text-slate-400">{Math.round(rainOverlay * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.75}
                step={0.02}
                value={rainOverlay}
                onChange={(e) => onChangeRainOverlay(parseFloat(e.target.value))}
                className="studio-slider w-full"
              />
            </label>
          </div>
        </section>

        {/* Filter bar + search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0E121A] border border-white/8 rounded-lg overflow-x-auto">
            {MOD_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === cat
                    ? 'bg-cyan-400 text-[#07090E]'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 25 mods..."
              aria-label="Search audio mods"
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#0E121A] border border-white/8 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
          </div>
        </div>

        {/* 25-mod precision grid */}
        {filtered.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-400">
            No audio mods match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div
            data-testid="mods-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          >
            {filtered.map((mod) => {
              const isSelected = activeMod.id === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onSelectMod(mod.id)}
                  aria-pressed={isSelected}
                  className={`text-left p-4 rounded-lg border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isSelected
                      ? 'bg-[#131A26] border-cyan-400/70'
                      : 'bg-[#0E121A] border-white/8 hover:bg-[#131823] hover:border-white/18'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-display text-sm sm:text-[15px] font-semibold text-slate-100 truncate">
                      <span className="font-mono-tabular text-xs text-slate-400 mr-2">
                        {String(mod.index).padStart(2, '0')}
                      </span>
                      {mod.name}
                    </div>
                    {isSelected && (
                      <span
                        className="text-[11px] font-medium whitespace-nowrap shrink-0"
                        style={{ color: mod.accent }}
                      >
                        Active
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed line-clamp-2">
                    {mod.shortDesc}
                  </p>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-3 font-mono-tabular">
                    <span>{mod.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{mod.params.reverse ? 'Reversed' : `${mod.params.playbackRate.toFixed(2)}×`}</span>
                    {mod.params.reverbMix > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Rev {Math.round(mod.params.reverbMix * 100)}%</span>
                      </>
                    )}
                    {mod.params.rainMix > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Rain</span>
                      </>
                    )}
                    {mod.params.panRateHz > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Orbit</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
