import { useMemo, useState } from 'react';
import { RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  EQ_LABELS,
  FACTORY_EQ_PRESETS,
  computeCompositeEqResponse,
} from '../audio/presets';
import { EqPreset } from '../audio/types';

interface EqualizerViewProps {
  eqGains: number[];
  preampDb: number;
  activePresetId: string;
  customPresets: EqPreset[];
  onChangeBand: (index: number, db: number) => void;
  onChangePreamp: (db: number) => void;
  onSelectPreset: (preset: EqPreset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onResetEq: () => void;
}

export function EqualizerView({
  eqGains,
  preampDb,
  activePresetId,
  customPresets,
  onChangeBand,
  onChangePreamp,
  onSelectPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onResetEq,
}: EqualizerViewProps) {
  const [presetName, setPresetName] = useState('');
  const [saveError, setSaveError] = useState('');

  const curvePoints = useMemo(() => computeCompositeEqResponse(eqGains, 72), [eqGains]);

  const svgWidth = 800;
  const svgHeight = 160;
  const midY = svgHeight / 2;

  const { linePath, areaPath } = useMemo(() => {
    const coords = curvePoints.map((pt) => {
      const x = pt.x * svgWidth;
      const y = midY - (pt.db / 15) * (midY - 14);
      return [x, y] as const;
    });
    const line = coords
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L ${svgWidth} ${midY} L 0 ${midY} Z`;
    return { linePath: line, areaPath: area };
  }, [curvePoints]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) {
      setSaveError('Enter a name for your custom preset.');
      return;
    }
    setSaveError('');
    onSaveCustomPreset(trimmed);
    setPresetName('');
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
      <div className="max-w-[1160px] mx-auto space-y-4 pb-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-white/8 pb-3.5">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">
              10-Band Equalizer
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Smooth-ramped parametric biquad filters with factory curves and persistent custom presets.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetEq}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-white/6 hover:bg-white/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Flatten EQ
          </button>
        </div>

        {/* Live frequency response curve + 10 vertical sliders */}
        <section className="bg-[#0E121A] border border-white/8 rounded-lg p-4 sm:p-5 space-y-4">
          {/* SVG composite curve */}
          <div className="w-full overflow-hidden rounded bg-[#07090E] border border-white/6 px-3 py-1.5 flex items-center gap-2">
            <div className="hidden sm:flex flex-col justify-between h-28 py-1 text-[10px] font-mono-tabular text-slate-500 shrink-0 w-10 text-right">
              <span>+12</span>
              <span>+6</span>
              <span className="text-slate-300">0</span>
              <span>-6</span>
              <span>-12</span>
            </div>
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="none"
              className="w-full h-28 block flex-1"
              role="img"
              aria-label="Equalizer composite frequency response curve"
            >
              <defs>
                <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* dB horizontal grid lines */}
              {[-12, -6, 0, 6, 12].map((db) => {
                const y = midY - (db / 15) * (midY - 14);
                return (
                  <line
                    key={db}
                    x1={0}
                    x2={svgWidth}
                    y1={y}
                    y2={y}
                    stroke={db === 0 ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.07)'}
                    strokeDasharray={db === 0 ? undefined : '4 6'}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}

              {/* Filled response curve */}
              <path d={areaPath} fill="url(#eqFill)" />
              <path
                d={linePath}
                fill="none"
                stroke="#22D3EE"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>

          {/* 10 vertical band sliders */}
          <div className="overflow-x-auto pb-1">
            <div className="grid grid-cols-10 gap-2 min-w-[520px] items-end pt-1">
              {EQ_LABELS.map((label, idx) => {
                const gain = eqGains[idx] ?? 0;
                return (
                  <div key={label} className="flex flex-col items-center gap-2">
                    <span
                      className={`font-mono-tabular text-[11px] font-medium ${
                        gain > 0
                          ? 'text-cyan-400'
                          : gain < 0
                          ? 'text-amber-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {gain > 0 ? `+${gain.toFixed(1)}` : gain.toFixed(1)}
                    </span>
                    <div className="h-28 flex items-center justify-center">
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={gain}
                        onChange={(e) => onChangeBand(idx, parseFloat(e.target.value))}
                        aria-label={`${label} Hz equalizer band`}
                        className="eq-slider h-28"
                      />
                    </div>
                    <span className="font-mono-tabular text-[11px] text-slate-400">{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Preamp gain strip */}
          <div className="pt-4 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 flex-1 max-w-md">
              <label htmlFor="eq-preamp" className="text-xs font-medium text-slate-300 whitespace-nowrap shrink-0">
                Preamp Gain
              </label>
              <input
                id="eq-preamp"
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={preampDb}
                onChange={(e) => onChangePreamp(parseFloat(e.target.value))}
                className="studio-slider flex-1"
              />
              <span className="font-mono-tabular text-xs text-slate-300 w-14 text-right">
                {preampDb > 0 ? `+${preampDb.toFixed(1)}` : preampDb.toFixed(1)} dB
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Safety limiter active before output to prevent harsh clipping.
            </p>
          </div>
        </section>

        {/* Factory presets */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Factory Presets
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {FACTORY_EQ_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  aria-pressed={active}
                  className={`px-3 py-2.5 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                    active
                      ? 'bg-[#131A26] border-cyan-400/70 text-cyan-300'
                      : 'bg-[#0E121A] border-white/8 text-slate-300 hover:text-white hover:border-white/20'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* Custom presets manager */}
        <section className="bg-[#0E121A] border border-white/8 rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Custom Presets
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Saved locally in your browser so your mixes stay ready offline.
              </p>
            </div>
            <form onSubmit={handleSave} className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                value={presetName}
                onChange={(e) => {
                  setPresetName(e.target.value);
                  if (saveError) setSaveError('');
                }}
                placeholder="Preset name..."
                aria-label="Custom preset name"
                className="flex-1 sm:w-52 px-3 py-2 text-xs bg-[#07090E] border border-white/10 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-cyan-400 text-[#07090E] hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Preset
              </button>
            </form>
          </div>
          {saveError && (
            <p role="alert" className="text-xs text-amber-400">
              {saveError}
            </p>
          )}

          {customPresets.length === 0 ? (
            <p className="text-xs text-slate-500 pt-1">
              No custom presets saved yet. Dial in the sliders above and save your first curve.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
              {customPresets.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md border transition-colors ${
                      active
                        ? 'bg-[#131A26] border-cyan-400/70'
                        : 'bg-[#07090E] border-white/8 hover:border-white/18'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPreset(preset)}
                      className="text-xs font-medium text-slate-200 hover:text-white truncate text-left flex-1 cursor-pointer"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomPreset(preset.id)}
                      aria-label={`Delete preset '${preset.name}'`}
                      className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
