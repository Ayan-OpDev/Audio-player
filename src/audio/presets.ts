import { AudioModPreset, AudioTrack, EqPreset, ModCategory, RetuneMode } from './types';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_LABELS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'] as const;

export const MOD_CATEGORIES: readonly ModCategory[] = [
  'All',
  'Speed & Pitch',
  'Lo-Fi & Retro',
  'Space & Mood',
  'Heavy & Chaos',
];

const DEFAULT_DSP = {
  playbackRate: 1.0,
  preservesPitch: false,
  driveGainDb: 0,
  bassDb: 0,
  midDb: 0,
  trebleDb: 0,
  lowpassHz: 20000,
  highpassHz: 20,
  lowpassQ: 0.7,
  reverbMix: 0,
  impulse: 'none' as const,
  distortionMode: 'none' as const,
  distortionAmount: 0,
  panRateHz: 0,
  panDepth: 0,
  flutterDepth: 0,
  rainMix: 0,
  crackleMix: 0,
  chopRateHz: 0,
  reverse: false,
};

export const NORMAL_MOD: AudioModPreset = {
  id: 'normal',
  index: 0,
  name: 'Normal / Original',
  shortDesc: 'Transparent flat playback with zero coloration or pitch shift.',
  category: 'Speed & Pitch',
  accent: '#22D3EE',
  params: { ...DEFAULT_DSP },
};

export const AUDIO_MODS: AudioModPreset[] = [
  {
    id: 'slowed-reverb',
    index: 1,
    name: 'Slowed + Reverb',
    shortDesc: 'Classic nocturnal tempo slowdown draped in a wide lush hall tail.',
    category: 'Speed & Pitch',
    accent: '#22D3EE',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.84,
      preservesPitch: false,
      bassDb: 2.5,
      trebleDb: -1.5,
      lowpassHz: 11500,
      reverbMix: 0.42,
      impulse: 'hall',
    },
  },
  {
    id: 'sped-up',
    index: 2,
    name: 'Sped Up',
    shortDesc: 'Upbeat kinetic acceleration with crisp transient energy.',
    category: 'Speed & Pitch',
    accent: '#F59E0B',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 1.2,
      preservesPitch: false,
      trebleDb: 2.0,
      bassDb: 1.0,
    },
  },
  {
    id: 'nightcore',
    index: 3,
    name: 'Nightcore',
    shortDesc: 'High-velocity anime edit pitch lift with bright shimmering highs.',
    category: 'Speed & Pitch',
    accent: '#38BDF8',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 1.28,
      preservesPitch: false,
      bassDb: 2.5,
      trebleDb: 3.5,
      reverbMix: 0.08,
      impulse: 'room',
    },
  },
  {
    id: 'daycore',
    index: 4,
    name: 'Daycore (Anti-Nightcore)',
    shortDesc: 'Weighty pitched-down groove built for deep late-night headphone depth.',
    category: 'Speed & Pitch',
    accent: '#60A5FA',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.79,
      preservesPitch: false,
      bassDb: 3.5,
      lowpassHz: 9500,
      reverbMix: 0.24,
      impulse: 'hall',
    },
  },
  {
    id: 'slowed-pitched-down',
    index: 5,
    name: 'Slowed + Pitched Down',
    shortDesc: 'Heavy syrupy deceleration with minimal reverb for tight low end.',
    category: 'Speed & Pitch',
    accent: '#818CF8',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.76,
      preservesPitch: false,
      bassDb: 3.0,
      trebleDb: -2.0,
      lowpassHz: 10500,
      reverbMix: 0.1,
      impulse: 'room',
    },
  },
  {
    id: 'vhs-cassette',
    index: 6,
    name: 'VHS / Cassette',
    shortDesc: 'Magnetic tape saturation, gentle wow/flutter drift, and analog hiss.',
    category: 'Lo-Fi & Retro',
    accent: '#F59E0B',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.96,
      preservesPitch: false,
      highpassHz: 160,
      lowpassHz: 6200,
      midDb: 2.0,
      distortionMode: 'warm',
      distortionAmount: 0.28,
      flutterDepth: 0.65,
      crackleMix: 0.24,
      reverbMix: 0.12,
      impulse: 'room',
    },
  },
  {
    id: 'vaporwave',
    index: 7,
    name: 'Vaporwave',
    shortDesc: 'Hypnotic 1980s slowed-down shimmer echoing through pastel marble halls.',
    category: 'Space & Mood',
    accent: '#2DD4BF',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.78,
      preservesPitch: false,
      bassDb: 2.0,
      lowpassHz: 8500,
      reverbMix: 0.52,
      impulse: 'mall',
      flutterDepth: 0.35,
    },
  },
  {
    id: 'lofi',
    index: 8,
    name: 'Lo-Fi',
    shortDesc: 'Rolled-off cozy highs, warm rounded mids, and gentle vinyl dust.',
    category: 'Lo-Fi & Retro',
    accent: '#FBBF24',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.94,
      preservesPitch: false,
      highpassHz: 120,
      lowpassHz: 4200,
      bassDb: 2.0,
      midDb: 1.5,
      distortionMode: 'warm',
      distortionAmount: 0.18,
      crackleMix: 0.3,
      reverbMix: 0.16,
      impulse: 'room',
    },
  },
  {
    id: 'bitcrushed-8bit',
    index: 9,
    name: 'Bitcrushed / 8-Bit',
    shortDesc: 'Stepped quantization grit evoking vintage arcade PCM sound chips.',
    category: 'Lo-Fi & Retro',
    accent: '#34D399',
    params: {
      ...DEFAULT_DSP,
      highpassHz: 140,
      lowpassHz: 7500,
      midDb: 2.0,
      distortionMode: 'bitcrush',
      distortionAmount: 0.65,
    },
  },
  {
    id: 'gramophone-radio',
    index: 10,
    name: 'Gramophone / Vintage Radio',
    shortDesc: 'Horn-focused narrow midrange, nostalgic crackle, and tube warmth.',
    category: 'Lo-Fi & Retro',
    accent: '#D97706',
    params: {
      ...DEFAULT_DSP,
      highpassHz: 420,
      lowpassHz: 2900,
      lowpassQ: 1.8,
      midDb: 5.5,
      distortionMode: 'warm',
      distortionAmount: 0.42,
      crackleMix: 0.42,
      reverbMix: 0.12,
      impulse: 'room',
    },
  },
  {
    id: 'burnt-deep-fried',
    index: 11,
    name: 'Burnt / Deep-Fried',
    shortDesc: 'Scorched resonant midrange crunch and blown-out clipped dynamics.',
    category: 'Heavy & Chaos',
    accent: '#F97316',
    params: {
      ...DEFAULT_DSP,
      driveGainDb: 8,
      bassDb: 6.0,
      midDb: 7.0,
      trebleDb: 4.5,
      lowpassHz: 6800,
      lowpassQ: 2.4,
      distortionMode: 'fried',
      distortionAmount: 0.85,
    },
  },
  {
    id: 'bass-boosted',
    index: 12,
    name: 'Bass Boosted',
    shortDesc: 'Tight sub-bass authority tuned to shake headphones without mud.',
    category: 'Heavy & Chaos',
    accent: '#06B6D4',
    params: {
      ...DEFAULT_DSP,
      bassDb: 10.5,
      midDb: -1.5,
      trebleDb: 1.5,
      distortionMode: 'warm',
      distortionAmount: 0.12,
    },
  },
  {
    id: 'phonk-drift',
    index: 13,
    name: 'Phonk / Drift',
    shortDesc: 'Dark low-slung pitch, pounding saturated sub, and razor-crisp upper bite.',
    category: 'Heavy & Chaos',
    accent: '#EF4444',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.91,
      preservesPitch: false,
      bassDb: 9.0,
      midDb: -2.0,
      trebleDb: 3.5,
      distortionMode: 'warm',
      distortionAmount: 0.45,
      reverbMix: 0.18,
      impulse: 'room',
    },
  },
  {
    id: 'doomer-post-punk',
    index: 14,
    name: 'Doomer / Post-Punk',
    shortDesc: 'Cold concrete mid-scoop, gloomy pitch drop, and overcast hall depth.',
    category: 'Space & Mood',
    accent: '#94A3B8',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.88,
      preservesPitch: false,
      highpassHz: 65,
      lowpassHz: 7800,
      bassDb: 2.0,
      midDb: -3.5,
      trebleDb: 1.0,
      reverbMix: 0.46,
      impulse: 'hall',
      flutterDepth: 0.25,
    },
  },
  {
    id: 'muffled-next-room',
    index: 15,
    name: 'Muffled (Playing in Another Room)',
    shortDesc: 'Wall-filtered midnight party bleeding softly through drywall.',
    category: 'Space & Mood',
    accent: '#64748B',
    params: {
      ...DEFAULT_DSP,
      lowpassHz: 680,
      lowpassQ: 1.1,
      bassDb: 4.5,
      reverbMix: 0.48,
      impulse: 'room',
    },
  },
  {
    id: 'underwater',
    index: 16,
    name: 'Underwater',
    shortDesc: 'Submerged deep lowpass resonance floating inside liquid echo.',
    category: 'Space & Mood',
    accent: '#0EA5E9',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.9,
      preservesPitch: false,
      lowpassHz: 520,
      lowpassQ: 2.6,
      bassDb: 3.5,
      reverbMix: 0.65,
      impulse: 'underwater',
      flutterDepth: 0.55,
    },
  },
  {
    id: '8d-audio',
    index: 17,
    name: '8D Audio',
    shortDesc: 'Smooth binaural-style orbit panning continuously around your head.',
    category: 'Space & Mood',
    accent: '#22D3EE',
    params: {
      ...DEFAULT_DSP,
      panRateHz: 0.14,
      panDepth: 0.92,
      reverbMix: 0.34,
      impulse: 'hall',
    },
  },
  {
    id: 'live-concert-stadium',
    index: 18,
    name: 'Live Concert / Stadium',
    shortDesc: 'Massive arena reflections, crowd-scaled width, and punchy PA lows.',
    category: 'Space & Mood',
    accent: '#F59E0B',
    params: {
      ...DEFAULT_DSP,
      bassDb: 3.5,
      trebleDb: 1.5,
      lowpassHz: 14500,
      reverbMix: 0.58,
      impulse: 'stadium',
    },
  },
  {
    id: 'chopped-screwed',
    index: 19,
    name: 'Chopped and Screwed (Slushed)',
    shortDesc: 'Houston-style heavily slowed pitch paired with rhythmic chopped stutter.',
    category: 'Speed & Pitch',
    accent: '#A855F7',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.72,
      preservesPitch: false,
      bassDb: 6.5,
      lowpassHz: 8200,
      chopRateHz: 1.85,
      reverbMix: 0.25,
      impulse: 'hall',
    },
  },
  {
    id: 'retuned-432-528',
    index: 20,
    name: '432 Hz / 528 Hz Retuned',
    shortDesc: 'Precision reference-pitch retuning between warm 432 Hz and bright 528 Hz.',
    category: 'Speed & Pitch',
    accent: '#10B981',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 432 / 440,
      preservesPitch: false,
      reverbMix: 0.08,
      impulse: 'room',
      supportsRetune: true,
    },
  },
  {
    id: 'mallsoft',
    index: 21,
    name: 'Mallsoft',
    shortDesc: 'Distant ceiling-speaker ambience echoing across an empty atrium.',
    category: 'Space & Mood',
    accent: '#5EEAD4',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.89,
      preservesPitch: false,
      highpassHz: 240,
      lowpassHz: 4600,
      reverbMix: 0.72,
      impulse: 'mall',
      flutterDepth: 0.3,
    },
  },
  {
    id: 'hypnagogic-dreamcore',
    index: 22,
    name: 'Hypnagogic / Dreamcore',
    shortDesc: 'Liminal shimmer wash with slow hypnotic warble and soft edges.',
    category: 'Space & Mood',
    accent: '#38BDF8',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.85,
      preservesPitch: false,
      lowpassHz: 6200,
      reverbMix: 0.68,
      impulse: 'dream',
      flutterDepth: 0.72,
      panRateHz: 0.07,
      panDepth: 0.45,
    },
  },
  {
    id: 'ear-rape-overdriven',
    index: 23,
    name: 'Ear-Rape / Overdriven',
    shortDesc: 'Extreme clipped wall-of-sound saturation with safety ceiling limiting.',
    category: 'Heavy & Chaos',
    accent: '#DC2626',
    params: {
      ...DEFAULT_DSP,
      driveGainDb: 14,
      bassDb: 11.0,
      midDb: 6.0,
      trebleDb: 5.0,
      distortionMode: 'overdrive',
      distortionAmount: 0.96,
    },
  },
  {
    id: 'reverse-backwards',
    index: 24,
    name: 'Reverse / Backwards',
    shortDesc: 'True reversed PCM playback with ethereal swelling transients.',
    category: 'Heavy & Chaos',
    accent: '#F43F5E',
    params: {
      ...DEFAULT_DSP,
      reverse: true,
      reverbMix: 0.18,
      impulse: 'room',
    },
  },
  {
    id: 'rain-ambience',
    index: 25,
    name: 'Rain / Ambience Layered',
    shortDesc: 'Soft midnight rainfall soundscape blended smoothly behind warm audio.',
    category: 'Lo-Fi & Retro',
    accent: '#38BDF8',
    params: {
      ...DEFAULT_DSP,
      playbackRate: 0.93,
      preservesPitch: false,
      lowpassHz: 8800,
      bassDb: 1.5,
      rainMix: 0.42,
      reverbMix: 0.28,
      impulse: 'hall',
    },
  },
];

export const ALL_MODS_BY_ID: Record<string, AudioModPreset> = {
  [NORMAL_MOD.id]: NORMAL_MOD,
  ...Object.fromEntries(AUDIO_MODS.map((m) => [m.id, m])),
};

export const FACTORY_EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: 'Flat Reference', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass-heavy', name: 'Bass Heavy', gains: [8, 7, 5, 2, 0, -1, 0, 1, 2, 2] },
  { id: 'electronic', name: 'Electronic', gains: [6, 5, 2, 0, -2, 0, 2, 4, 5, 4] },
  { id: 'vocal-clarity', name: 'Vocal Clarity', gains: [-3, -2, -1, 1, 3, 5, 4, 2, 1, 0] },
  { id: 'night-drive', name: 'Night Drive', gains: [5, 4, 3, 1, -1, -1, 0, 2, 3, 2] },
  { id: 'warm-vinyl', name: 'Warm Vinyl', gains: [3, 3, 2, 2, 1, 0, -1, -2, -4, -5] },
  { id: 'treble-air', name: 'Treble Air', gains: [-1, 0, 0, 0, 0, 1, 3, 5, 7, 8] },
  { id: 'deep-sub', name: 'Deep Sub', gains: [10, 8, 4, 1, -1, -2, -1, 0, 1, 1] },
  { id: 'acoustic', name: 'Acoustic', gains: [2, 2, 1, 1, 2, 1, 2, 3, 2, 1] },
  { id: 'club-punch', name: 'Club Punch', gains: [7, 6, 3, 0, -2, 1, 2, 3, 4, 3] },
];

export const BUILTIN_DEMO_TRACKS: AudioTrack[] = [
  {
    id: 'builtin-midnight',
    title: 'Midnight Autobahn',
    artist: 'Aether Built-In Synth',
    duration: 48,
    sizeBytes: 0,
    mimeType: 'audio/wav',
    source: 'builtin',
    addedAt: 1,
    builtinKey: 'midnight',
    formatLabel: 'SYNTH',
  },
  {
    id: 'builtin-velvet',
    title: 'Velvet Sub-Bass',
    artist: 'Aether Built-In Synth',
    duration: 44,
    sizeBytes: 0,
    mimeType: 'audio/wav',
    source: 'builtin',
    addedAt: 2,
    builtinKey: 'velvet',
    formatLabel: 'SYNTH',
  },
  {
    id: 'builtin-horizon',
    title: 'Glass Horizon',
    artist: 'Aether Built-In Synth',
    duration: 52,
    sizeBytes: 0,
    mimeType: 'audio/wav',
    source: 'builtin',
    addedAt: 3,
    builtinKey: 'horizon',
    formatLabel: 'SYNTH',
  },
];

export function getRetuneRatio(retuneMode: RetuneMode): number {
  return retuneMode === '432' ? 432 / 440 : 528 / 440;
}

export function getRetuneCents(retuneMode: RetuneMode): number {
  const ratio = getRetuneRatio(retuneMode);
  return Math.round(1200 * Math.log2(ratio) * 100) / 100;
}

export function computeModEffectiveRate(
  mod: AudioModPreset,
  intensity: number,
  rateOverride: number | null,
  retuneMode: RetuneMode
): number {
  if (rateOverride !== null && Number.isFinite(rateOverride)) {
    return Math.min(2.0, Math.max(0.5, rateOverride));
  }
  const baseRate = mod.params.supportsRetune
    ? getRetuneRatio(retuneMode)
    : mod.params.playbackRate;
  const clampedIntensity = Math.min(1.5, Math.max(0, intensity));
  const scaled = 1 + (baseRate - 1) * clampedIntensity;
  return Math.min(2.0, Math.max(0.45, scaled));
}

export function filterMods(
  mods: AudioModPreset[],
  category: ModCategory,
  query: string
): AudioModPreset[] {
  const q = query.trim().toLowerCase();
  return mods.filter((mod) => {
    if (category !== 'All' && mod.category !== category) return false;
    if (!q) return true;
    return (
      mod.name.toLowerCase().includes(q) ||
      mod.shortDesc.toLowerCase().includes(q) ||
      String(mod.index).includes(q) ||
      mod.category.toLowerCase().includes(q)
    );
  });
}

export function filterTracks(tracks: AudioTrack[], query: string): AudioTrack[] {
  const q = query.trim().toLowerCase();
  if (!q) return tracks;
  return tracks.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.formatLabel.toLowerCase().includes(q)
  );
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function clampEqGain(gain: number): number {
  if (!Number.isFinite(gain)) return 0;
  return Math.max(-12, Math.min(12, Math.round(gain * 2) / 2));
}

/**
 * Computes an approximate smooth composite frequency response curve (in dB)
 * across log-spaced frequencies for the 10-band graphic EQ SVG preview.
 */
export function computeCompositeEqResponse(
  gains: number[],
  points = 64
): Array<{ freq: number; db: number; x: number }> {
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  const result: Array<{ freq: number; db: number; x: number }> = [];

  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    const logF = minLog + t * (maxLog - minLog);
    const freq = Math.pow(10, logF);
    let totalDb = 0;

    for (let b = 0; b < EQ_FREQUENCIES.length; b++) {
      const bandLog = Math.log10(EQ_FREQUENCIES[b]);
      const dist = Math.abs(logF - bandLog);
      // Gaussian bell influence matching ~1.4 Q peaking filter width
      const weight = Math.exp(-(dist * dist) / (2 * 0.19 * 0.19));
      totalDb += (gains[b] ?? 0) * weight;
    }

    // Clamp display cleanly to ±15 dB
    result.push({
      freq,
      db: Math.max(-15, Math.min(15, totalDb)),
      x: t,
    });
  }
  return result;
}

export function createDistortionCurve(
  mode: 'warm' | 'bitcrush' | 'fried' | 'overdrive',
  amount: number
): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const amt = Math.max(0.05, Math.min(1, amount));

  if (mode === 'bitcrush') {
    const levels = Math.max(4, Math.round(28 - amt * 22));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.round(x * levels) / levels;
    }
    return curve;
  }

  if (mode === 'warm') {
    const k = 2 + amt * 8;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * (1 + k * 0.25)) / Math.tanh(1 + k * 0.25);
    }
    return curve;
  }

  if (mode === 'fried') {
    const k = 18 + amt * 45;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      const clipped = Math.tanh(x * k * 0.25) * 0.85;
      curve[i] = Math.max(-0.92, Math.min(0.92, clipped + Math.sin(x * 12) * 0.06 * amt));
    }
    return curve;
  }

  // overdrive
  const drive = 12 + amt * 58;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.max(-0.88, Math.min(0.88, Math.tanh(x * drive * 0.32) * 0.92));
  }
  return curve;
}

export function extractTrackMetadataFromFilename(fileName: string): {
  title: string;
  artist: string;
  formatLabel: string;
} {
  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx > 0 ? fileName.slice(dotIdx + 1).toUpperCase() : 'AUDIO';
  const base = (dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName).replace(/_/g, ' ').trim();

  if (base.includes(' - ')) {
    const [artistPart, ...rest] = base.split(' - ');
    return {
      artist: artistPart.trim() || 'Local Artist',
      title: rest.join(' - ').trim() || base,
      formatLabel: ext.slice(0, 5),
    };
  }

  return {
    title: base || 'Untitled Track',
    artist: 'Offline Library',
    formatLabel: ext.slice(0, 5),
  };
}
